alter table public.portal_courses
  add column if not exists meeting_url text;

create table if not exists public.course_waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.portal_users(id) on delete cascade,
  course_id uuid not null references public.portal_courses(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'promoted', 'cancelled')),
  created_at timestamptz not null default timezone('utc', now()),
  promoted_at timestamptz,
  cancelled_at timestamptz
);

create unique index if not exists course_waitlist_one_waiting_idx
  on public.course_waitlist (user_id, course_id)
  where status = 'waiting';

create index if not exists course_waitlist_queue_idx
  on public.course_waitlist (course_id, created_at asc)
  where status = 'waiting';

alter table public.course_waitlist enable row level security;
revoke all on public.course_waitlist from anon, authenticated;
grant select, insert, update, delete on public.course_waitlist to service_role;

drop policy if exists course_waitlist_no_direct_access on public.course_waitlist;
create policy course_waitlist_no_direct_access
on public.course_waitlist
as restrictive
for all
to anon, authenticated
using (false)
with check (false);

create or replace function public.portal_promote_next_waitlist(p_course_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.portal_courses%rowtype;
  v_count integer;
  v_wait record;
  v_enrollment_id uuid;
  v_promoted integer := 0;
  v_course_date text;
  v_course_label text;
begin
  select * into v_course from public.portal_courses where id = p_course_id for update;
  if not found or v_course.archived_at is not null or v_course.publication_status <> 'published' then
    return 0;
  end if;

  if v_course.starts_at <= now() then
    return 0;
  end if;

  loop
    select count(*)::integer into v_count
    from public.course_enrollments
    where course_id = p_course_id::text and status = 'active';

    exit when v_course.capacity_limit is not null and v_count >= v_course.capacity_limit;

    select w.id as waitlist_id, w.user_id, u.email, u.nome_completo
    into v_wait
    from public.course_waitlist w
    join public.portal_users u on u.id = w.user_id
    where w.course_id = p_course_id
      and w.status = 'waiting'
      and coalesce(u.account_status, 'active') = 'active'
      and not exists (
        select 1 from public.course_enrollments e
        where e.user_id = w.user_id and e.course_id = p_course_id::text and e.status = 'active'
      )
    order by w.created_at asc
    limit 1
    for update of w skip locked;

    exit when not found;

    v_course_date := coalesce(
      (select string_agg(to_char(starts_at at time zone 'America/Recife', 'DD/MM/YYYY HH24:MI'), ' · ' order by sort_order, starts_at)
       from public.portal_course_sessions where course_id = p_course_id),
      to_char(v_course.starts_at at time zone 'America/Recife', 'DD/MM/YYYY HH24:MI')
    );
    v_course_label := to_char(v_course.starts_at at time zone 'America/Recife', 'TMMonth YYYY');

    insert into public.course_enrollments (
      user_id, course_id, course_title, course_mode, course_date, course_label,
      course_status, course_location, course_instructor, status, origin
    )
    values (
      v_wait.user_id, p_course_id::text, v_course.title, v_course.modality, v_course_date, v_course_label,
      'aberto', v_course.location, v_course.instructor_name, 'active', 'waitlist_promoted'
    )
    returning id into v_enrollment_id;

    update public.course_waitlist
    set status = 'promoted', promoted_at = now()
    where id = v_wait.waitlist_id;

    insert into public.portal_notification_outbox (
      idempotency_key, event_type, recipient_email, recipient_name, payload
    )
    values (
      'waitlist-promoted:' || v_enrollment_id::text,
      'waitlist_promoted',
      v_wait.email,
      v_wait.nome_completo,
      jsonb_build_object(
        'courseId', p_course_id,
        'courseTitle', v_course.title,
        'courseDate', v_course_date,
        'location', v_course.location,
        'meetingUrl', v_course.meeting_url
      )
    )
    on conflict (idempotency_key) do nothing;

    insert into public.portal_audit_logs (
      actor_user_id, actor_role, action, entity_type, entity_id, request_id, after_data, outcome
    )
    values (
      v_wait.user_id, 'system', 'waitlist_auto_promoted', 'course_enrollment',
      v_enrollment_id::text, 'waitlist:' || v_wait.waitlist_id::text,
      jsonb_build_object('course_id', p_course_id, 'waitlist_id', v_wait.waitlist_id),
      'success'
    );

    v_promoted := v_promoted + 1;
  end loop;

  select count(*)::integer into v_count
  from public.course_enrollments
  where course_id = p_course_id::text and status = 'active';

  if v_course.capacity_limit is not null and v_count >= v_course.capacity_limit then
    update public.portal_courses set status = 'encerrado' where id = p_course_id;
  elsif v_course.starts_at > now() then
    update public.portal_courses set status = 'aberto' where id = p_course_id;
  end if;

  return v_promoted;
end;
$$;

revoke all on function public.portal_promote_next_waitlist(uuid) from public, anon, authenticated;
grant execute on function public.portal_promote_next_waitlist(uuid) to service_role;

create or replace function public.portal_join_course_waitlist(p_user_id uuid, p_course_id uuid)
returns table(waitlist_id uuid, queue_position integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.portal_courses%rowtype;
  v_count integer;
  v_id uuid;
  v_pos integer;
begin
  select * into v_course from public.portal_courses where id = p_course_id for update;
  if not found or v_course.archived_at is not null or v_course.publication_status <> 'published' then
    raise exception 'Curso indisponível.';
  end if;

  if v_course.starts_at <= now() then
    raise exception 'Este curso já foi iniciado.';
  end if;

  if not exists (select 1 from public.portal_users where id = p_user_id and coalesce(account_status, 'active') = 'active') then
    raise exception 'Conta indisponível.';
  end if;

  if exists (select 1 from public.course_enrollments where user_id = p_user_id and course_id = p_course_id::text and status = 'active') then
    raise exception 'Você já está inscrito neste curso.';
  end if;

  select count(*)::integer into v_count
  from public.course_enrollments
  where course_id = p_course_id::text and status = 'active';

  if v_course.status = 'aberto' and (v_course.capacity_limit is null or v_count < v_course.capacity_limit) then
    raise exception 'Este curso ainda possui vagas abertas. Faça sua inscrição normalmente.';
  end if;

  select id into v_id
  from public.course_waitlist
  where user_id = p_user_id and course_id = p_course_id and status = 'waiting';

  if v_id is null then
    insert into public.course_waitlist (user_id, course_id, status)
    values (p_user_id, p_course_id, 'waiting')
    returning id into v_id;
  end if;

  select count(*)::integer into v_pos
  from public.course_waitlist w
  where w.course_id = p_course_id
    and w.status = 'waiting'
    and w.created_at <= (select created_at from public.course_waitlist where id = v_id);

  return query select v_id, v_pos;
end;
$$;

revoke all on function public.portal_join_course_waitlist(uuid, uuid) from public, anon, authenticated;
grant execute on function public.portal_join_course_waitlist(uuid, uuid) to service_role;

create or replace function public.portal_leave_course_waitlist(p_user_id uuid, p_course_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.course_waitlist
  set status = 'cancelled', cancelled_at = now()
  where user_id = p_user_id and course_id = p_course_id and status = 'waiting';
  return found;
end;
$$;

revoke all on function public.portal_leave_course_waitlist(uuid, uuid) from public, anon, authenticated;
grant execute on function public.portal_leave_course_waitlist(uuid, uuid) to service_role;

create or replace function public.portal_user_cancel_enrollment(p_user_id uuid, p_course_id uuid, p_request_id text)
returns table(cancelled boolean, promoted_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.portal_courses%rowtype;
  v_enrollment_id uuid;
  v_promoted integer := 0;
begin
  select * into v_course from public.portal_courses where id = p_course_id for update;
  if not found then
    raise exception 'Curso não encontrado.';
  end if;

  if v_course.starts_at <= now() then
    raise exception 'Não é possível cancelar a inscrição após o início do curso.';
  end if;

  update public.course_enrollments
  set status = 'cancelled_by_user',
      cancelled_at = now(),
      cancellation_reason = 'Cancelado pelo próprio servidor no dashboard.'
  where user_id = p_user_id
    and course_id = p_course_id::text
    and status = 'active'
  returning id into v_enrollment_id;

  if v_enrollment_id is null then
    raise exception 'Inscrição ativa não encontrada para este curso.';
  end if;

  insert into public.portal_audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id, request_id, after_data, outcome
  )
  values (
    p_user_id, 'student', 'enrollment_cancelled_by_user', 'course_enrollment',
    v_enrollment_id::text, p_request_id,
    jsonb_build_object('course_id', p_course_id, 'status', 'cancelled_by_user'),
    'success'
  );

  v_promoted := public.portal_promote_next_waitlist(p_course_id);
  return query select true, v_promoted;
end;
$$;

revoke all on function public.portal_user_cancel_enrollment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.portal_user_cancel_enrollment(uuid, uuid, text) to service_role;

create or replace function public.portal_enqueue_upcoming_reminders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enqueued integer := 0;
begin
  with inserted as (
    insert into public.portal_notification_outbox (
      idempotency_key,
      event_type,
      recipient_email,
      recipient_name,
      payload
    )
    select
      'reminder24h:' || e.id::text,
      'course_reminder_24h',
      u.email,
      u.nome_completo,
      jsonb_build_object(
        'courseId', c.id,
        'courseTitle', c.title,
        'courseDate', to_char(c.starts_at at time zone 'America/Recife', 'DD/MM/YYYY HH24:MI'),
        'location', c.location,
        'meetingUrl', c.meeting_url,
        'calendarUrl', e.google_calendar_url
      )
    from public.course_enrollments e
    join public.portal_users u on u.id = e.user_id
    join public.portal_courses c on c.id::text = e.course_id
    where e.status = 'active'
      and coalesce(u.account_status, 'active') = 'active'
      and c.publication_status = 'published'
      and c.archived_at is null
      and c.starts_at >= now() + interval '23 hours'
      and c.starts_at < now() + interval '25 hours'
    on conflict (idempotency_key) do nothing
    returning 1
  )
  select count(*)::integer into v_enqueued from inserted;

  return coalesce(v_enqueued, 0);
end;
$$;

revoke all on function public.portal_enqueue_upcoming_reminders() from public, anon, authenticated;
grant execute on function public.portal_enqueue_upcoming_reminders() to service_role;
