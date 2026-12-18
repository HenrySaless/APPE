create or replace function public.portal_auto_close_started_courses()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_closed_count integer := 0;
begin
  with closed as (
    update public.portal_courses
    set status = 'encerrado'
    where publication_status = 'published'
      and archived_at is null
      and status = 'aberto'
      and starts_at <= now()
    returning id, title
  ),
  audited as (
    insert into public.portal_audit_logs (
      actor_user_id,
      actor_role,
      action,
      entity_type,
      entity_id,
      request_id,
      reason,
      after_data,
      outcome
    )
    select
      null,
      'system',
      'course_auto_closed_started',
      'portal_course',
      id::text,
      'cron:' || extract(epoch from now())::bigint::text,
      'Encerramento automático por horário de início do curso.',
      jsonb_build_object('status', 'encerrado', 'title', title),
      'success'
    from closed
    returning 1
  )
  select count(*)::integer into v_closed_count from closed;

  return coalesce(v_closed_count, 0);
end;
$$;

revoke all on function public.portal_auto_close_started_courses() from public, anon, authenticated;
grant execute on function public.portal_auto_close_started_courses() to service_role;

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

do $$
begin
  if exists (select 1 from cron.job where jobname = 'appe-auto-close-started-courses') then
    perform cron.unschedule('appe-auto-close-started-courses');
  end if;
  perform cron.schedule(
    'appe-auto-close-started-courses',
    '*/10 * * * *',
    'select public.portal_auto_close_started_courses();'
  );

  if exists (select 1 from cron.job where jobname = 'appe-enqueue-course-reminders') then
    perform cron.unschedule('appe-enqueue-course-reminders');
  end if;
  perform cron.schedule(
    'appe-enqueue-course-reminders',
    '0 * * * *',
    'select public.portal_enqueue_upcoming_reminders();'
  );
end;
$$;
