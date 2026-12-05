-- Onda 2-5: evolução aditiva mantendo IDs e snapshots históricos.

-- Magic link usa a mesma tabela de tokens, com finalidade separada.
alter table public.portal_password_reset_tokens
  add column if not exists purpose text not null default 'password_reset';
alter table public.portal_password_reset_tokens
  drop constraint if exists portal_password_reset_tokens_purpose_check;
alter table public.portal_password_reset_tokens
  add constraint portal_password_reset_tokens_purpose_check
  check (purpose in ('password_reset', 'login'));
create index if not exists portal_password_reset_tokens_login_idx
  on public.portal_password_reset_tokens (expires_at)
  where purpose = 'login' and used_at is null;

create or replace function public.portal_reset_password(p_token_hash text,p_password_hash text)
returns boolean language plpgsql security definer set search_path=public
as $$
declare v_user_id uuid; v_now timestamptz:=now();
begin
 update public.portal_password_reset_tokens set used_at=v_now
 where token_hash=p_token_hash and purpose='password_reset' and used_at is null and expires_at>v_now
 returning user_id into v_user_id;
 if v_user_id is null then return false; end if;
 update public.portal_users set password_hash=p_password_hash,metodo_login='senha',ultimo_login_em=v_now
 where id=v_user_id and account_status='active';
 if not found then raise exception 'Conta indisponível para redefinição.'; end if;
 update public.portal_password_reset_tokens set used_at=v_now
 where user_id=v_user_id and purpose='password_reset' and used_at is null;
 delete from public.portal_sessions where user_id=v_user_id;
 return true;
end $$;
revoke all on function public.portal_reset_password(text,text) from public,anon,authenticated;
grant execute on function public.portal_reset_password(text,text) to service_role;

create or replace function public.portal_consume_magic_link(p_token_hash text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_user_id uuid;
begin
  update public.portal_password_reset_tokens
  set used_at = now()
  where token_hash = p_token_hash and purpose = 'login'
    and used_at is null and expires_at > now()
  returning user_id into v_user_id;
  if v_user_id is null or not exists (
    select 1 from public.portal_users where id = v_user_id and coalesce(account_status,'active') = 'active'
  ) then return null; end if;
  return v_user_id;
end $$;
revoke all on function public.portal_consume_magic_link(text) from public, anon, authenticated;
grant execute on function public.portal_consume_magic_link(text) to service_role;

-- Cursos publicados legados mantêm sua publicação; ausências pedagógicas são explícitas.
alter table public.portal_courses
  add column if not exists summary text,
  add column if not exists objective_general text,
  add column if not exists program_content text,
  add column if not exists target_audience text,
  add column if not exists prerequisites text,
  add column if not exists instructors text,
  add column if not exists workload_hours integer,
  add column if not exists slug text,
  add column if not exists publication_status text not null default 'published',
  add column if not exists syllabus_pending boolean not null default false,
  add column if not exists archived_at timestamptz;
update public.portal_courses set summary = description where summary is null;
update public.portal_courses c
set capacity_limit = coalesce(capacity_limit, e.enrolled_count + 1),
    syllabus_pending = (objective_general is null or program_content is null or workload_hours is null)
from (
  select pc.id, count(ce.id)::integer as enrolled_count
  from public.portal_courses pc left join public.course_enrollments ce on ce.course_id = pc.id::text
  group by pc.id
) e
where c.id = e.id;
alter table public.portal_courses alter column summary set default '';
alter table public.portal_courses alter column summary set not null;
alter table public.portal_courses drop constraint if exists portal_courses_capacity_limit_positive;
alter table public.portal_courses add constraint portal_courses_capacity_limit_positive check (capacity_limit > 0);
alter table public.portal_courses drop constraint if exists portal_courses_workload_positive;
alter table public.portal_courses add constraint portal_courses_workload_positive check (workload_hours is null or workload_hours > 0);
alter table public.portal_courses drop constraint if exists portal_courses_publication_status_check;
alter table public.portal_courses add constraint portal_courses_publication_status_check
  check (publication_status in ('draft','published','archived'));
create unique index if not exists portal_courses_slug_unique on public.portal_courses(slug) where slug is not null;
update public.portal_courses
set slug = regexp_replace(trim(both '-' from regexp_replace(lower(title),'[^a-z0-9]+','-','g')),'-+','-','g')
    || '-' || substring(id::text,1,8)
where slug is null;
create table if not exists public.portal_course_slug_aliases (
  slug text primary key,
  course_id uuid not null references public.portal_courses(id) on delete cascade,
  created_at timestamptz not null default now()
);
create or replace function public.portal_set_course_slug()
returns trigger language plpgsql set search_path=public
as $$
declare v_base text;
begin
  v_base:=trim(both '-' from regexp_replace(lower(new.title),'[^a-z0-9]+','-','g'));
  if tg_op='UPDATE' and old.title is distinct from new.title and old.slug is not null then
    insert into public.portal_course_slug_aliases(slug,course_id) values(old.slug,old.id) on conflict(slug) do nothing;
  end if;
  if tg_op='INSERT' or old.title is distinct from new.title or new.slug is null then
    new.slug:=v_base||'-'||substring(new.id::text,1,8);
  end if;
  return new;
end $$;
drop trigger if exists portal_courses_slug_trigger on public.portal_courses;
create trigger portal_courses_slug_trigger before insert or update on public.portal_courses
for each row execute function public.portal_set_course_slug();
create table if not exists public.portal_course_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.portal_courses(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text,
  private_meeting_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists portal_course_sessions_course_order_idx on public.portal_course_sessions(course_id, sort_order, starts_at);
alter table public.portal_course_slug_aliases enable row level security;
alter table public.portal_course_sessions enable row level security;
revoke all on public.portal_course_slug_aliases, public.portal_course_sessions from anon, authenticated;
grant select, insert, update, delete on public.portal_course_slug_aliases, public.portal_course_sessions to service_role;

-- Histórico de inscrições; somente ativas participam da unicidade/vagas.
alter table public.course_enrollments
  add column if not exists status text not null default 'active',
  add column if not exists origin text not null default 'self_service',
  add column if not exists enrolled_by uuid references public.portal_users(id) on delete set null,
  add column if not exists cancellation_reason text,
  add column if not exists cancelled_at timestamptz;
alter table public.course_enrollments drop constraint if exists course_enrollments_user_id_course_id_key;
alter table public.course_enrollments drop constraint if exists course_enrollments_status_check;
alter table public.course_enrollments add constraint course_enrollments_status_check
  check (status in ('active','cancelled_by_user','cancelled_by_admin','revoked_due_to_capacity_change'));
create unique index if not exists course_enrollments_one_active_idx
  on public.course_enrollments(user_id, course_id) where status = 'active';
create index if not exists course_enrollments_course_status_idx on public.course_enrollments(course_id,status);

create table if not exists public.portal_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  event_type text not null,
  recipient_email text not null,
  recipient_name text not null default '',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','sent','retry','failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  last_error text,
  provider_message_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists portal_notification_outbox_pending_idx
  on public.portal_notification_outbox(next_attempt_at,created_at) where status in ('pending','retry');
create or replace function public.portal_claim_notification_batch(p_limit integer default 25)
returns setof public.portal_notification_outbox
language plpgsql security definer set search_path=public
as $$
begin
  update public.portal_notification_outbox set status=case when attempts>=5 then 'failed' else 'retry' end,
    next_attempt_at=now(),claimed_at=null
  where status='processing' and claimed_at<now()-interval '15 minutes';
  return query
  with claimed as (
    select id from public.portal_notification_outbox
    where status in ('pending','retry') and next_attempt_at<=now()
    order by created_at for update skip locked limit least(50,greatest(1,coalesce(p_limit,25)))
  )
  update public.portal_notification_outbox o
  set status='processing',attempts=o.attempts+1,claimed_at=now()
  from claimed where o.id=claimed.id returning o.*;
end $$;
revoke all on function public.portal_claim_notification_batch(integer) from public,anon,authenticated;
grant execute on function public.portal_claim_notification_batch(integer) to service_role;
alter table public.portal_notification_outbox enable row level security;
revoke all on public.portal_notification_outbox from anon, authenticated;
grant select,insert,update,delete on public.portal_notification_outbox to service_role;

-- Atualiza a RPC de inscrição para contar ativos e registrar confirmação na mesma transação.
create or replace function public.portal_attempt_course_enrollment(
  p_user_id uuid,p_course_id uuid,p_course_title text,p_course_mode text,p_course_date text,
  p_course_label text,p_course_status text,p_course_location text,p_course_instructor text,p_google_calendar_url text
)
returns table(enrollment_id uuid,enrolled_count integer,capacity_limit integer,course_status text,outcome text)
language plpgsql security definer set search_path = public
as $$
declare v_course public.portal_courses%rowtype; v_id uuid; v_count integer; v_user public.portal_users%rowtype;
begin
  select * into v_course from public.portal_courses where id=p_course_id for update;
  if not found or v_course.publication_status <> 'published' or v_course.archived_at is not null then
    raise exception 'Curso indisponível.';
  end if;
  select * into v_user from public.portal_users where id=p_user_id and coalesce(account_status,'active')='active';
  if not found then raise exception 'Conta indisponível.'; end if;
  select count(*)::integer into v_count from public.course_enrollments where course_id=p_course_id::text and status='active';
  if exists(select 1 from public.course_enrollments where user_id=p_user_id and course_id=p_course_id::text and status='active') then
    return query select null::uuid,v_count,v_course.capacity_limit,v_course.status,'duplicate'::text; return;
  end if;
  if v_course.status <> 'aberto' or v_count >= v_course.capacity_limit then
    return query select null::uuid,v_count,v_course.capacity_limit,'encerrado'::text,'closed'::text; return;
  end if;
  insert into public.course_enrollments(user_id,course_id,course_title,course_mode,course_date,course_label,course_status,course_location,course_instructor,google_calendar_url,status)
  values(p_user_id,p_course_id::text,v_course.title,v_course.modality,
    coalesce((select string_agg(to_char(starts_at at time zone 'America/Recife','DD/MM/YYYY HH24:MI'),' · ' order by sort_order,starts_at) from public.portal_course_sessions where course_id=p_course_id),p_course_date),
    p_course_label,v_course.status,v_course.location,v_course.instructor_name,p_google_calendar_url,'active') returning id into v_id;
  v_count:=v_count+1;
  if v_count>=v_course.capacity_limit then update public.portal_courses set status='encerrado' where id=p_course_id; v_course.status:='encerrado'; end if;
  insert into public.portal_notification_outbox(idempotency_key,event_type,recipient_email,recipient_name,payload)
  values('enrollment:'||v_id::text,'enrollment_confirmation',v_user.email,v_user.nome_completo,
    jsonb_build_object('courseId',p_course_id,'courseTitle',v_course.title,'courseDate',p_course_date,'calendarUrl',p_google_calendar_url))
  on conflict(idempotency_key) do nothing;
  return query select v_id,v_count,v_course.capacity_limit,v_course.status,'enrolled'::text;
end $$;
revoke all on function public.portal_attempt_course_enrollment(uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.portal_attempt_course_enrollment(uuid,uuid,text,text,text,text,text,text,text,text) to service_role;

create or replace function public.portal_admin_add_enrollment(p_course_id uuid,p_user_id uuid,p_actor_user_id uuid,p_request_id text)
returns uuid language plpgsql security definer set search_path=public
as $$
declare v_course public.portal_courses%rowtype; v_user public.portal_users%rowtype; v_result record;
begin
 select * into v_course from public.portal_courses where id=p_course_id for update;
 select * into v_user from public.portal_users where id=p_user_id and account_status='active';
 if not found or v_user.id is null then raise exception 'Conta ativa não encontrada.'; end if;
 select * into v_result from public.portal_attempt_course_enrollment(
   p_user_id,p_course_id,v_course.title,v_course.modality,
   to_char(v_course.starts_at at time zone 'America/Recife','DD/MM/YYYY HH24:MI'),
   to_char(v_course.starts_at at time zone 'America/Recife','TMMonth YYYY'),v_course.status,v_course.location,v_course.instructor_name,null
 );
 if v_result.outcome='duplicate' then raise exception 'Inscrição ativa já existe.'; end if;
 if v_result.outcome<>'enrolled' then raise exception 'Vagas encerradas.'; end if;
 update public.course_enrollments set origin='admin_manual',enrolled_by=p_actor_user_id where id=v_result.enrollment_id;
 update public.portal_notification_outbox set event_type='admin_enrollment_added'
 where idempotency_key='enrollment:'||v_result.enrollment_id::text;
 insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,outcome)
 values(p_actor_user_id,'admin','enrollment_added_by_admin','course_enrollment',v_result.enrollment_id::text,p_request_id,'success');
 return v_result.enrollment_id;
end $$;
revoke all on function public.portal_admin_add_enrollment(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.portal_admin_add_enrollment(uuid,uuid,uuid,text) to service_role;

create or replace function public.portal_admin_remove_enrollment(p_enrollment_id uuid,p_actor_user_id uuid,p_reason text,p_request_id text)
returns boolean language plpgsql security definer set search_path=public
as $$
declare v_enrollment public.course_enrollments%rowtype; v_user public.portal_users%rowtype; v_course public.portal_courses%rowtype; v_count integer;
begin
 select * into v_enrollment from public.course_enrollments where id=p_enrollment_id;
 if not found then return true; end if;
 select * into v_course from public.portal_courses where id=v_enrollment.course_id::uuid for update;
 update public.course_enrollments set status='cancelled_by_admin',cancelled_at=now(),cancellation_reason=left(trim(p_reason),500)
 where id=p_enrollment_id and status='active';
 if not found then return true; end if;
 select * into v_user from public.portal_users where id=v_enrollment.user_id;
 select count(*)::integer into v_count from public.course_enrollments where course_id=v_enrollment.course_id and status='active';
 if v_course.archived_at is null and v_count<v_course.capacity_limit then
   update public.portal_courses set status='aberto' where id=v_course.id;
 end if;
 insert into public.portal_notification_outbox(idempotency_key,event_type,recipient_email,recipient_name,payload)
 values('admin-removed:'||p_enrollment_id::text,'admin_enrollment_removed',v_user.email,v_user.nome_completo,
   jsonb_build_object('courseTitle',v_course.title,'reason','Sua inscrição foi cancelada pela administração.'))
 on conflict(idempotency_key) do nothing;
 insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,reason,after_data,outcome)
 values(p_actor_user_id,'admin','enrollment_removed_by_admin','course_enrollment',p_enrollment_id::text,p_request_id,left(trim(p_reason),500),jsonb_build_object('status','cancelled_by_admin'),'success');
 return true;
end $$;
revoke all on function public.portal_admin_remove_enrollment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.portal_admin_remove_enrollment(uuid,uuid,text,text) to service_role;

create or replace function public.portal_admin_reduce_capacity(p_course_id uuid,p_new_capacity integer,p_actor_user_id uuid,p_reason text,p_request_id text)
returns integer language plpgsql security definer set search_path=public
as $$
declare v_course public.portal_courses%rowtype; v_count integer; v_revoked integer;
begin
  if p_new_capacity<=0 or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Limite/motivo inválido.'; end if;
  select * into v_course from public.portal_courses where id=p_course_id for update;
  if not found then raise exception 'Curso inexistente.'; end if;
  select count(*)::integer into v_count from public.course_enrollments where course_id=p_course_id::text and status='active';
  if p_new_capacity>=v_count then
    update public.portal_courses set capacity_limit=p_new_capacity,status=case when p_new_capacity>v_count then 'aberto' else 'encerrado' end where id=p_course_id;
    insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,reason,before_data,after_data,outcome)
    values(p_actor_user_id,'admin','course_capacity_updated','portal_course',p_course_id::text,p_request_id,left(p_reason,500),
      jsonb_build_object('capacity',v_course.capacity_limit),jsonb_build_object('capacity',p_new_capacity,'active',v_count),'success');
    return 0;
  end if;
  update public.course_enrollments set status='revoked_due_to_capacity_change',cancelled_at=now(),cancellation_reason=left(p_reason,500)
  where course_id=p_course_id::text and status='active';
  get diagnostics v_revoked=row_count;
  update public.portal_courses set capacity_limit=p_new_capacity,status='aberto' where id=p_course_id;
  insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,reason,before_data,after_data,outcome)
  values(p_actor_user_id,'admin','capacity_reduced','portal_course',p_course_id::text,p_request_id,left(p_reason,500),jsonb_build_object('capacity',v_course.capacity_limit,'active',v_count),jsonb_build_object('capacity',p_new_capacity,'revoked',v_revoked),'success');
  insert into public.portal_notification_outbox(idempotency_key,event_type,recipient_email,recipient_name,payload)
  select 'capacity-revoked:'||id::text,'enrollment_revoked',u.email,u.nome_completo,
    jsonb_build_object('courseTitle',v_course.title,'reason','A inscrição foi cancelada devido à alteração de vagas.')
  from public.course_enrollments e join public.portal_users u on u.id=e.user_id
  where e.course_id=p_course_id::text and e.status='revoked_due_to_capacity_change' and e.cancelled_at>=now()-interval '1 minute'
  on conflict(idempotency_key) do nothing;
  return v_revoked;
end $$;
revoke all on function public.portal_admin_reduce_capacity(uuid,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function public.portal_admin_reduce_capacity(uuid,integer,uuid,text,text) to service_role;

create or replace function public.portal_admin_archive_course(p_course_id uuid,p_actor_user_id uuid,p_request_id text)
returns boolean language plpgsql security definer set search_path=public
as $$
begin
 update public.portal_courses set publication_status='archived',archived_at=coalesce(archived_at,now()),status='encerrado' where id=p_course_id;
 if found then
   insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,after_data,outcome)
   values(p_actor_user_id,'admin','course_archived','portal_course',p_course_id::text,p_request_id,jsonb_build_object('publication_status','archived'),'success');
 end if;
 return found;
end $$;
revoke all on function public.portal_admin_archive_course(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.portal_admin_archive_course(uuid,uuid,text) to service_role;

create or replace function public.portal_admin_create_course(
 p_title text,p_summary text,p_objective text,p_program text,p_instructors text,
 p_workload integer,p_modality text,p_location text,p_capacity integer,p_sessions jsonb,p_actor uuid,p_request_id text
)
returns uuid language plpgsql security definer set search_path=public
as $$
declare v_course_id uuid; v_session jsonb; v_first timestamptz;
begin
 if length(trim(coalesce(p_title,'')))<3 or length(trim(coalesce(p_summary,'')))<3
   or length(trim(coalesce(p_objective,'')))<3 or length(trim(coalesce(p_program,'')))<3
   or p_workload<=0 or p_capacity<=0 or p_modality not in ('online','presencial','ambos')
   or jsonb_typeof(p_sessions)<>'array' or jsonb_array_length(p_sessions)<1 then
   raise exception 'Dados obrigatórios do curso/ementa inválidos.';
 end if;
 v_first:=(p_sessions->0->>'startsAt')::timestamptz;
 insert into public.portal_courses(title,description,summary,objective_general,program_content,instructors,
   workload_hours,instructor_name,starts_at,modality,location,status,capacity_limit,publication_status,
   syllabus_pending,created_by)
 values(trim(p_title),trim(p_summary),trim(p_summary),trim(p_objective),trim(p_program),trim(p_instructors),
   p_workload,trim(p_instructors),v_first,p_modality,nullif(trim(coalesce(p_location,'')),''),'aberto',p_capacity,'published',false,p_actor)
 returning id into v_course_id;
 for v_session in select value from jsonb_array_elements(p_sessions) loop
   if (v_session->>'endsAt')::timestamptz <= (v_session->>'startsAt')::timestamptz then
     raise exception 'O término do encontro deve ocorrer após o início.';
   end if;
   insert into public.portal_course_sessions(course_id,starts_at,ends_at,location,sort_order)
   values(v_course_id,(v_session->>'startsAt')::timestamptz,(v_session->>'endsAt')::timestamptz,
     nullif(trim(coalesce(v_session->>'location',p_location,'')),''),(v_session->>'sortOrder')::integer);
 end loop;
 insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,outcome)
 values(p_actor,'admin','course_created','portal_course',v_course_id::text,p_request_id,'success');
 return v_course_id;
end $$;
revoke all on function public.portal_admin_create_course(text,text,text,text,text,integer,text,text,integer,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.portal_admin_create_course(text,text,text,text,text,integer,text,text,integer,jsonb,uuid,text) to service_role;

create or replace function public.portal_admin_update_course(
 p_course_id uuid,p_title text,p_summary text,p_objective text,p_program text,p_instructors text,
 p_workload integer,p_sessions jsonb,p_notify_enrolled boolean,p_actor uuid,p_request_id text
)
returns boolean language plpgsql security definer set search_path=public
as $$
declare v_course public.portal_courses%rowtype; v_count integer; v_session jsonb; v_order integer:=0;
begin
 select * into v_course from public.portal_courses where id=p_course_id for update;
 if not found or v_course.archived_at is not null then raise exception 'Curso inexistente ou arquivado.'; end if;
 if length(trim(coalesce(p_title,'')))<3 or length(trim(coalesce(p_summary,'')))<3
   or length(trim(coalesce(p_objective,'')))<3 or length(trim(coalesce(p_program,'')))<3
   or p_workload<=0 or length(trim(coalesce(p_instructors,'')))<2
   or jsonb_typeof(p_sessions)<>'array' or jsonb_array_length(p_sessions)<1 then
   raise exception 'Complete os campos obrigatórios da ementa.';
 end if;
 update public.portal_courses set title=trim(p_title),description=trim(p_summary),summary=trim(p_summary),
   objective_general=trim(p_objective),program_content=trim(p_program),instructors=trim(p_instructors),
   instructor_name=trim(p_instructors),workload_hours=p_workload,syllabus_pending=false
 where id=p_course_id;
 delete from public.portal_course_sessions where course_id=p_course_id;
 for v_session in select value from jsonb_array_elements(p_sessions) loop
   if (v_session->>'endsAt')::timestamptz <= (v_session->>'startsAt')::timestamptz then
     raise exception 'O término do encontro deve ocorrer após o início.';
   end if;
   insert into public.portal_course_sessions(course_id,starts_at,ends_at,location,sort_order)
   values(p_course_id,(v_session->>'startsAt')::timestamptz,(v_session->>'endsAt')::timestamptz,
     nullif(trim(coalesce(v_session->>'location','')),''),coalesce((v_session->>'sortOrder')::integer,v_order));
   v_order:=v_order+1;
 end loop;
 if p_notify_enrolled then
   select count(*)::integer into v_count from public.course_enrollments where course_id=p_course_id::text and status='active';
   insert into public.portal_notification_outbox(idempotency_key,event_type,recipient_email,recipient_name,payload)
   select 'course-update:'||p_request_id||':'||e.id::text,
     'course_updated',u.email,u.nome_completo,jsonb_build_object('courseTitle',trim(p_title),'reason','Os dados do curso foram atualizados.')
   from public.course_enrollments e join public.portal_users u on u.id=e.user_id
   where e.course_id=p_course_id::text and e.status='active'
   on conflict(idempotency_key) do nothing;
 end if;
 insert into public.portal_audit_logs(actor_user_id,actor_role,action,entity_type,entity_id,request_id,after_data,outcome)
 values(p_actor,'admin','course_updated','portal_course',p_course_id::text,p_request_id,
   jsonb_build_object('notifyEnrolled',p_notify_enrolled,'activeCount',case when p_notify_enrolled then v_count else null end),'success');
 return true;
end $$;
revoke all on function public.portal_admin_update_course(uuid,text,text,text,text,text,integer,jsonb,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.portal_admin_update_course(uuid,text,text,text,text,text,integer,jsonb,boolean,uuid,text) to service_role;

-- Agenda o worker quando as credenciais já estiverem guardadas no Vault.
-- Nenhum segredo é incorporado ao texto persistido do job.
do $$
declare
  v_url text;
  v_secret text;
  v_job_id bigint;
  v_command text := $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='appe_project_url') || '/functions/v1/portal-notifications',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'apikey',(select decrypted_secret from vault.decrypted_secrets where name='appe_service_role_key'),
        'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='appe_service_role_key')
      ),
      body := '{}'::jsonb
    );
  $job$;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regclass('net.http_request_queue') is null
    or to_regclass('cron.job') is null then return; end if;
  execute 'select max(decrypted_secret) filter (where name = ''appe_project_url''), max(decrypted_secret) filter (where name = ''appe_service_role_key'') from vault.decrypted_secrets'
    into v_url, v_secret;
  if v_url is null or v_secret is null then return; end if;
  select jobid into v_job_id from cron.job where jobname='appe-process-notification-outbox';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;
  execute 'select cron.schedule($1,$2,$3)' using 'appe-process-notification-outbox','*/5 * * * *',v_command;
end $$;
