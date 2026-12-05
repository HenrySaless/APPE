create extension if not exists pg_cron with schema pg_catalog;

alter table public.portal_sessions
  add column if not exists purge_after timestamptz;

alter table public.portal_password_reset_tokens
  add column if not exists purge_after timestamptz;

create index if not exists portal_sessions_purge_after_idx
  on public.portal_sessions (purge_after)
  where purge_after is not null;

create index if not exists portal_password_reset_tokens_purge_after_idx
  on public.portal_password_reset_tokens (purge_after)
  where purge_after is not null;

create or replace function public.portal_admin_search_users(
  p_query text,
  p_offset integer default 0,
  p_limit integer default 25
)
returns table (
  id uuid,
  nome_completo text,
  email text,
  numero text,
  matricula text,
  account_status text,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_query text := lower(trim(coalesce(p_query, '')));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_limit integer := least(50, greatest(1, coalesce(p_limit, 25)));
begin
  if length(v_query) < 2 or length(v_query) > 100 then
    raise exception 'Consulta deve ter entre 2 e 100 caracteres.';
  end if;

  return query
  with matched as (
    select u.id, u.nome_completo, u.email, u.numero, u.matricula,
      u.account_status, u.created_at
    from public.portal_users u
    where position(v_query in lower(u.nome_completo)) > 0
      or position(v_query in lower(u.email)) > 0
      or position(v_query in lower(u.matricula)) > 0
    order by u.nome_completo, u.id
  )
  select matched.*, count(*) over ()
  from matched
  offset v_offset
  limit v_limit;
end;
$$;

revoke all on function public.portal_admin_search_users(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.portal_admin_search_users(text, integer, integer)
  to service_role;

create or replace function public.portal_anonymize_user(
  p_actor_user_id uuid,
  p_target_user_id uuid,
  p_reason_code text,
  p_verification_ref text,
  p_identity_verified boolean,
  p_request_id text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_reason text := trim(coalesce(p_reason_code, ''));
  v_reference text := trim(coalesce(p_verification_ref, ''));
begin
  if p_identity_verified is distinct from true then
    raise exception 'Validação institucional externa obrigatória.';
  end if;
  if p_actor_user_id is null or p_target_user_id is null
     or p_actor_user_id = p_target_user_id then
    raise exception 'Administrador e conta alvo inválidos.';
  end if;
  if v_reason not in ('lost_email_access', 'institutional_request', 'duplicate_account', 'other') then
    raise exception 'Motivo de anonimização inválido.';
  end if;
  if v_reference !~ '^[A-Za-z0-9._/-]{3,80}$' then
    raise exception 'Referência institucional inválida.';
  end if;

  update public.portal_users
  set nome_completo = 'Conta anonimizada',
      email = 'anon+' || replace(id::text, '-', '') || '@anonymized.invalid',
      numero = '',
      matricula = 'ANON/' || id::text,
      password_hash = null,
      metodo_login = 'senha',
      account_status = 'anonymized',
      ultimo_login_em = null
  where id = p_target_user_id
    and coalesce(account_status, 'active') <> 'anonymized';

  if not found then
    return false;
  end if;

  update public.portal_user_roles
  set revoked_at = coalesce(revoked_at, v_now)
  where user_id = p_target_user_id
    and revoked_at is null;

  update public.portal_sessions
  set expires_at = v_now,
      purge_after = v_now + interval '30 days'
  where user_id = p_target_user_id;

  update public.portal_password_reset_tokens
  set used_at = coalesce(used_at, v_now),
      purge_after = v_now + interval '30 days'
  where user_id = p_target_user_id;

  insert into public.portal_audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id,
    request_id, reason, before_data, after_data, outcome
  ) values (
    p_actor_user_id, 'admin', 'portal_user_anonymized', 'portal_user',
    p_target_user_id::text, p_request_id,
    v_reason || ':' || v_reference,
    jsonb_build_object('account_status', 'active'),
    jsonb_build_object('account_status', 'anonymized'),
    'success'
  );

  return true;
end;
$$;

revoke all on function public.portal_anonymize_user(uuid, uuid, text, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.portal_anonymize_user(uuid, uuid, text, text, boolean, text)
  to service_role;

create or replace function public.portal_purge_expired_auth_artifacts()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.portal_sessions
  where purge_after is not null and purge_after <= now();
  delete from public.portal_password_reset_tokens
  where purge_after is not null and purge_after <= now();
end;
$$;

revoke all on function public.portal_purge_expired_auth_artifacts()
  from public, anon, authenticated;
grant execute on function public.portal_purge_expired_auth_artifacts()
  to service_role;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'appe-purge-auth-artifacts';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'appe-purge-auth-artifacts',
    '15 3 * * *',
    'select public.portal_purge_expired_auth_artifacts()'
  );
end;
$$;
