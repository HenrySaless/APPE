import { adminClient, jsonResponse } from "../_shared/db.ts"
import { buildCorsHeaders, handleCors } from "../_shared/cors.ts"

Deno.serve(async (req) => {
  const preflight = handleCors(req)
  if (preflight) return preflight
  const headers = buildCorsHeaders(req)
  if (req.method !== "POST") return jsonResponse({ error: "Método não permitido." }, { status: 405, headers })
  try {
    const body = await req.json()
    if (body.action !== "get_course_detail") return jsonResponse({ error: "Ação inválida." }, { status: 400, headers })
    const slug = String(body.slug ?? "").trim().toLowerCase()
    if (!slug || slug.length > 160) return jsonResponse({ error: "Curso não encontrado." }, { status: 404, headers })
    let { data: course, error } = await adminClient.from("portal_courses")
      .select("id,title,description,summary,objective_general,program_content,target_audience,prerequisites,instructors,workload_hours,slug,modality,location,status,capacity_limit,starts_at,publication_status,archived_at")
      .eq("slug", slug).eq("publication_status", "published").is("archived_at", null).maybeSingle()
    if (error) throw error
    if (!course) {
      const { data: alias, error: aliasError } = await adminClient.from("portal_course_slug_aliases")
        .select("course_id").eq("slug", slug).maybeSingle()
      if (aliasError) throw aliasError
      if (alias) {
        const result = await adminClient.from("portal_courses")
          .select("id,title,description,summary,objective_general,program_content,target_audience,prerequisites,instructors,workload_hours,slug,modality,location,status,capacity_limit,starts_at,publication_status,archived_at")
          .eq("id", alias.course_id).eq("publication_status", "published").is("archived_at", null).maybeSingle()
        if (result.error) throw result.error
        course = result.data
      }
    }
    if (!course) return jsonResponse({ error: "Curso não encontrado." }, { status: 404, headers })
    const [{ data: sessions, error: sessionsError }, { count, error: countError }] = await Promise.all([
      adminClient.from("portal_course_sessions").select("id,starts_at,ends_at,location,sort_order")
        .eq("course_id", course.id).order("sort_order").order("starts_at"),
      adminClient.from("course_enrollments").select("id", { count: "exact", head: true })
        .eq("course_id", course.id).eq("status", "active"),
    ])
    if (sessionsError) throw sessionsError
    if (countError) throw countError
    const publicSessions = sessions?.length ? sessions : [{
      id: null, starts_at: course.starts_at, ends_at: null, location: course.location,
      sort_order: 0, legacy: true,
    }]
    return jsonResponse({ course, sessions: publicSessions, enrolledCount: count || 0 }, { headers })
  } catch (error) {
    console.error("Falha ao consultar detalhe público de curso", error)
    return jsonResponse({ error: "Não foi possível carregar o curso." }, { status: 500, headers })
  }
})
