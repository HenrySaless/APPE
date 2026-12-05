-- Sincroniza starts_at, modality e location ao editar curso no painel administrativo.
drop function if exists public.portal_admin_update_course(
  uuid, text, text, text, text, text, integer, jsonb, boolean, uuid, text
);

create or replace function public.portal_admin_update_course(
  p_course_id uuid,
  p_title text,
  p_summary text,
  p_objective text,
  p_program text,
  p_instructors text,
  p_workload integer,
  p_sessions jsonb,
  p_notify_enrolled boolean,
  p_actor uuid,
  p_request_id text,
  p_modality text default null,
  p_location text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.portal_courses%rowtype;
  v_count integer;
  v_session jsonb;
  v_order integer := 0;
  v_first_start timestamptz;
  v_modality text;
  v_location text;
begin
  select * into v_course from public.portal_courses where id = p_course_id for update;
  if not found or v_course.archived_at is not null then
    raise exception 'Curso inexistente ou arquivado.';
  end if;

  if length(trim(coalesce(p_title, ''))) < 3
    or length(trim(coalesce(p_summary, ''))) < 3
    or length(trim(coalesce(p_objective, ''))) < 3
    or length(trim(coalesce(p_program, ''))) < 3
    or p_workload <= 0
    or length(trim(coalesce(p_instructors, ''))) < 2
    or jsonb_typeof(p_sessions) <> 'array'
    or jsonb_array_length(p_sessions) < 1 then
    raise exception 'Complete os campos obrigatórios da ementa.';
  end if;

  v_modality := coalesce(nullif(trim(coalesce(p_modality, '')), ''), v_course.modality);
  if v_modality not in ('online', 'presencial', 'ambos') then
    raise exception 'Modalidade inválida.';
  end if;

  v_location := case
    when p_location is null then v_course.location
    else nullif(trim(p_location), '')
  end;

  v_first_start := (p_sessions->0->>'startsAt')::timestamptz;

  update public.portal_courses
  set title = trim(p_title),
      description = trim(p_summary),
      summary = trim(p_summary),
      objective_general = trim(p_objective),
      program_content = trim(p_program),
      instructors = trim(p_instructors),
      instructor_name = trim(p_instructors),
      workload_hours = p_workload,
      starts_at = coalesce(v_first_start, starts_at),
      modality = v_modality,
      location = v_location,
      syllabus_pending = false
  where id = p_course_id;

  delete from public.portal_course_sessions where course_id = p_course_id;
  for v_session in select value from jsonb_array_elements(p_sessions) loop
    if (v_session->>'endsAt')::timestamptz <= (v_session->>'startsAt')::timestamptz then
      raise exception 'O término do encontro deve ocorrer após o início.';
    end if;
    insert into public.portal_course_sessions(course_id, starts_at, ends_at, location, sort_order)
    values (
      p_course_id,
      (v_session->>'startsAt')::timestamptz,
      (v_session->>'endsAt')::timestamptz,
      nullif(trim(coalesce(v_session->>'location', v_location, '')), ''),
      coalesce((v_session->>'sortOrder')::integer, v_order)
    );
    v_order := v_order + 1;
  end loop;

  if p_notify_enrolled then
    select count(*)::integer into v_count
    from public.course_enrollments
    where course_id = p_course_id::text and status = 'active';

    insert into public.portal_notification_outbox(idempotency_key, event_type, recipient_email, recipient_name, payload)
    select 'course-update:' || p_request_id || ':' || e.id::text,
      'course_updated', u.email, u.nome_completo,
      jsonb_build_object('courseTitle', trim(p_title), 'reason', 'Os dados do curso foram atualizados.')
    from public.course_enrollments e
    join public.portal_users u on u.id = e.user_id
    where e.course_id = p_course_id::text and e.status = 'active'
    on conflict(idempotency_key) do nothing;
  end if;

  insert into public.portal_audit_logs(actor_user_id, actor_role, action, entity_type, entity_id, request_id, after_data, outcome)
  values (
    p_actor, 'admin', 'course_updated', 'portal_course', p_course_id::text, p_request_id,
    jsonb_build_object('notifyEnrolled', p_notify_enrolled, 'activeCount', case when p_notify_enrolled then v_count else null end),
    'success'
  );

  return true;
end;
$$;

revoke all on function public.portal_admin_update_course(
  uuid, text, text, text, text, text, integer, jsonb, boolean, uuid, text, text, text
) from public, anon, authenticated;

grant execute on function public.portal_admin_update_course(
  uuid, text, text, text, text, text, integer, jsonb, boolean, uuid, text, text, text
) to service_role;
