create or replace function public.portal_reset_password(
  p_token_hash text,
  p_password_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_now timestamptz := now();
begin
  if p_token_hash is null or p_password_hash is null then
    raise exception 'Credenciais de redefinicao obrigatorias.';
  end if;

  update public.portal_password_reset_tokens
  set used_at = v_now
  where token_hash = p_token_hash
    and used_at is null
    and expires_at > v_now
  returning user_id into v_user_id;

  if v_user_id is null then
    return false;
  end if;

  update public.portal_users
  set password_hash = p_password_hash,
      metodo_login = 'senha',
      ultimo_login_em = v_now
  where id = v_user_id
    and account_status = 'active';

  if not found then
    raise exception 'Conta indisponivel para redefinicao.';
  end if;

  update public.portal_password_reset_tokens
  set used_at = v_now
  where user_id = v_user_id
    and used_at is null;

  delete from public.portal_sessions
  where user_id = v_user_id;

  return true;
end;
$$;

revoke all on function public.portal_reset_password(text, text)
  from public, anon, authenticated;
grant execute on function public.portal_reset_password(text, text)
  to service_role;
