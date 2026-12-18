create or replace function public.portal_admin_archive_course(p_course_id uuid, p_actor_user_id uuid, p_request_id text)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  update public.portal_courses
  set publication_status = 'archived',
      archived_at = coalesce(archived_at, now()),
      status = 'encerrado'
  where id = p_course_id;

  if found then
    update public.course_enrollments
    set status = 'cancelled_by_admin',
        cancelled_at = coalesce(cancelled_at, now()),
        cancellation_reason = coalesce(cancellation_reason, 'Curso excluído pela administração.')
    where course_id = p_course_id::text
      and status = 'active';

    insert into public.portal_audit_logs(actor_user_id, actor_role, action, entity_type, entity_id, request_id, after_data, outcome)
    values(p_actor_user_id, 'admin', 'course_archived', 'portal_course', p_course_id::text, p_request_id, jsonb_build_object('publication_status', 'archived'), 'success');
  end if;

  return found;
end $$;

revoke all on function public.portal_admin_archive_course(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.portal_admin_archive_course(uuid, uuid, text) to service_role;
