-- Hardening de seguranca, RBAC persistido, estado de conta, auditoria e rate limiting.

-- 1. Revogar EXECUTE publico de funcao SECURITY DEFINER existente
revoke all on function public.portal_attempt_course_enrollment(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text
) from public, anon, authenticated;

grant execute on function public.portal_attempt_course_enrollment(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text
) to service_role;

-- 2. Completar politicas restritivas e grants em tabelas preexistentes
grant select, insert, update, delete on public.portal_password_reset_tokens to service_role;

drop policy if exists portal_courses_no_direct_access on public.portal_courses;
create policy portal_courses_no_direct_access
on public.portal_courses
as restrictive
for all
to anon, authenticated
using (false)
with check (false);

drop policy if exists portal_password_reset_tokens_no_direct_access on public.portal_password_reset_tokens;
create policy portal_password_reset_tokens_no_direct_access
on public.portal_password_reset_tokens
as restrictive
for all
to anon, authenticated
using (false)
with check (false);

-- 3. Estado explicito da conta em portal_users
alter table public.portal_users
  add column if not exists account_status text not null default 'active';

alter table public.portal_users
  drop constraint if exists portal_users_account_status_check;

alter table public.portal_users
  add constraint portal_users_account_status_check
  check (account_status in ('active', 'suspended', 'anonymized'));

create index if not exists portal_users_account_status_idx
  on public.portal_users (account_status);

-- 4. Tabela de papeis RBAC (Fase 1: student, admin)
create table if not exists public.portal_user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.portal_users(id) on delete cascade,
  role_key text not null check (role_key in ('student', 'admin')),
  granted_by uuid references public.portal_users(id) on delete set null,
  granted_at timestamptz not null default timezone('utc', now()),
  revoked_at timestamptz,
  reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists portal_user_roles_user_id_idx
  on public.portal_user_roles (user_id);

create unique index if not exists portal_user_roles_active_unique
  on public.portal_user_roles (user_id, role_key)
  where revoked_at is null;

drop trigger if exists set_portal_user_roles_timestamp on public.portal_user_roles;
create trigger set_portal_user_roles_timestamp
before update on public.portal_user_roles
for each row
execute function public.set_current_timestamp();

alter table public.portal_user_roles enable row level security;
revoke all on public.portal_user_roles from anon, authenticated;
grant select, insert, update, delete on public.portal_user_roles to service_role;

drop policy if exists portal_user_roles_no_direct_access on public.portal_user_roles;
create policy portal_user_roles_no_direct_access
on public.portal_user_roles
as restrictive
for all
to anon, authenticated
using (false)
with check (false);

-- 5. Trilha de auditoria append-only
create table if not exists public.portal_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.portal_users(id) on delete set null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  request_id text not null,
  reason text,
  before_data jsonb,
  after_data jsonb,
  outcome text not null default 'success' check (outcome in ('success', 'denied', 'error')),
  occurred_at timestamptz not null default timezone('utc', now())
);

create index if not exists portal_audit_logs_occurred_at_idx
  on public.portal_audit_logs (occurred_at desc);

create index if not exists portal_audit_logs_actor_idx
  on public.portal_audit_logs (actor_user_id, occurred_at desc);

create index if not exists portal_audit_logs_entity_idx
  on public.portal_audit_logs (entity_type, entity_id);

create index if not exists portal_audit_logs_action_idx
  on public.portal_audit_logs (action);

alter table public.portal_audit_logs enable row level security;
revoke all on public.portal_audit_logs from anon, authenticated;
grant select, insert on public.portal_audit_logs to service_role;

drop policy if exists portal_audit_logs_no_direct_access on public.portal_audit_logs;
create policy portal_audit_logs_no_direct_access
on public.portal_audit_logs
as restrictive
for all
to anon, authenticated
using (false)
with check (false);

-- 6. Controle de rate limiting server-side
create table if not exists public.portal_rate_limits (
  bucket_key text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default timezone('utc', now()),
  blocked_until timestamptz,
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists portal_rate_limits_blocked_until_idx
  on public.portal_rate_limits (blocked_until)
  where blocked_until is not null;

alter table public.portal_rate_limits enable row level security;
revoke all on public.portal_rate_limits from anon, authenticated;
grant select, insert, update, delete on public.portal_rate_limits to service_role;

drop policy if exists portal_rate_limits_no_direct_access on public.portal_rate_limits;
create policy portal_rate_limits_no_direct_access
on public.portal_rate_limits
as restrictive
for all
to anon, authenticated
using (false)
with check (false);

create or replace function public.portal_check_rate_limit(
  p_bucket_key text,
  p_window_seconds integer,
  p_max_attempts integer,
  p_block_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_row public.portal_rate_limits%rowtype;
  v_window_end timestamptz;
  v_next_attempts integer;
begin
  if p_bucket_key is null or length(trim(p_bucket_key)) = 0 then
    raise exception 'bucket_key obrigatorio';
  end if;

  insert into public.portal_rate_limits (bucket_key, attempts, window_started_at, updated_at)
  values (p_bucket_key, 0, v_now, v_now)
  on conflict (bucket_key) do nothing;

  select *
  into v_row
  from public.portal_rate_limits
  where bucket_key = p_bucket_key
  for update;

  if v_row.blocked_until is not null and v_row.blocked_until > v_now then
    return query
    select
      false,
      0,
      greatest(1, ceil(extract(epoch from (v_row.blocked_until - v_now)))::integer);
    return;
  end if;

  v_window_end := v_row.window_started_at + make_interval(secs => greatest(1, p_window_seconds));

  if v_now >= v_window_end or (v_row.blocked_until is not null and v_row.blocked_until <= v_now) then
    v_next_attempts := 1;
    update public.portal_rate_limits
    set
      attempts = v_next_attempts,
      window_started_at = v_now,
      blocked_until = null,
      updated_at = v_now
    where bucket_key = p_bucket_key;

    return query
    select true, greatest(0, p_max_attempts - v_next_attempts), 0;
    return;
  end if;

  v_next_attempts := v_row.attempts + 1;

  if v_next_attempts > p_max_attempts then
    update public.portal_rate_limits
    set
      attempts = v_next_attempts,
      blocked_until = v_now + make_interval(secs => greatest(1, p_block_seconds)),
      updated_at = v_now
    where bucket_key = p_bucket_key;

    return query
    select false, 0, greatest(1, p_block_seconds);
    return;
  end if;

  update public.portal_rate_limits
  set
    attempts = v_next_attempts,
    updated_at = v_now
  where bucket_key = p_bucket_key;

  return query
  select true, greatest(0, p_max_attempts - v_next_attempts), 0;
end;
$$;

revoke all on function public.portal_check_rate_limit(
  text,
  integer,
  integer,
  integer
) from public, anon, authenticated;

grant execute on function public.portal_check_rate_limit(
  text,
  integer,
  integer,
  integer
) to service_role;
