import ExcelJS from "npm:exceljs@4.4.0"
import { adminClient, sha256Hex } from "../_shared/db.ts"
import { buildCorsHeaders, handleCors } from "../_shared/cors.ts"
import { requireAdmin } from "../_shared/auth.ts"
import { recordAuditLog } from "../_shared/audit.ts"
import { spreadsheetText } from "../_shared/spreadsheet-safety.js"

const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
Deno.serve(async (req) => {
  const preflight = handleCors(req)
  if (preflight) return preflight
  const headers = buildCorsHeaders(req)
  const requestId = crypto.randomUUID()
  if (req.method !== "POST") return new Response("Método não permitido.", { status: 405, headers })
  const { session, errorResponse } = await requireAdmin(req, adminClient, headers, { sha256: sha256Hex })
  if (errorResponse) return errorResponse
  if (!session) return new Response("Não autorizado.", { status: 401, headers })
  try {
    const body = await req.json()
    if (body.action !== "admin_export_course_enrollments") return new Response("Ação inválida.", { status: 400, headers })
    const courseId = String(body.courseId ?? "").trim()
    const includeCancelled = body.includeCancelled === true
    if (!courseId) return new Response("Curso inválido.", { status: 400, headers })
    const { data: course, error: courseError } = await adminClient.from("portal_courses")
      .select("id,title,slug,modality,instructor_name").eq("id", courseId).maybeSingle()
    if (courseError) throw courseError
    if (!course) return new Response("Curso não encontrado.", { status: 404, headers })
    const pageSize = 1000
    let offset = 0
    const enrollments = [] as Array<Record<string, any>>
    while (true) {
      let query = adminClient.from("course_enrollments").select(`id,status,created_at,course_title,course_mode,course_date,course_instructor,portal_users!course_enrollments_user_id_fkey!inner(nome_completo,email,numero,matricula)`)
        .eq("course_id", courseId).order("created_at", { ascending: true }).order("id", { ascending: true })
      if (!includeCancelled) query = query.eq("status", "active")
      const { data: page, error: enrollmentError } = await query.range(offset, offset + pageSize - 1)
      if (enrollmentError) throw enrollmentError
      enrollments.push(...(page || []))
      if ((page || []).length < pageSize) break
      offset += pageSize
    }
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet("Inscritos", {
      views: [{ state: "frozen", xSplit: 0, ySplit: 1 }],
    })
    sheet.columns = [
      { header: "Nome completo", key: "name", width: 32 },
      { header: "E-mail", key: "email", width: 32 },
      { header: "Telefone", key: "phone", width: 20 },
      { header: "Matrícula", key: "matricula", width: 18 },
      { header: "Data/hora da inscrição", key: "enrolledAt", width: 23 },
      { header: "Curso", key: "course", width: 36 },
      { header: "Modalidade", key: "modality", width: 16 },
      { header: "Data(s)/horário(s)", key: "schedule", width: 35 },
      { header: "Instrutor(es)", key: "instructors", width: 30 },
      { header: "Status da inscrição", key: "status", width: 24 },
    ]
    for (const row of enrollments || []) {
      const person = Array.isArray(row.portal_users) ? row.portal_users[0] : row.portal_users
      if (!person) continue
      sheet.addRow({
        name: spreadsheetText(person.nome_completo), email: spreadsheetText(person.email), phone: spreadsheetText(person.numero),
        matricula: spreadsheetText(person.matricula), enrolledAt: new Date(row.created_at),
        course: spreadsheetText(row.course_title || course.title), modality: spreadsheetText(row.course_mode || course.modality),
        schedule: spreadsheetText(row.course_date), instructors: spreadsheetText(row.course_instructor || course.instructor_name),
        status: spreadsheetText(row.status),
      })
    }
    sheet.getRow(1).font = { bold: true }
    sheet.autoFilter = { from: "A1", to: `J${Math.max(sheet.rowCount, 1)}` }
    const bytes = await workbook.xlsx.writeBuffer()
    const slug = String(course.slug || course.title).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "curso"
    const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Recife", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).replace(" ", "_").replaceAll(":", "")
    await recordAuditLog(adminClient, {
      actorUserId: session.user.id, actorRole: "admin", action: "export_generated",
      entityType: "portal_course", entityId: courseId, requestId,
      afterData: { exportedCount: sheet.rowCount - 1, includeCancelled }, outcome: "success",
    })
    return new Response(bytes, { status: 200, headers: {
      ...headers, "Content-Type": MIME,
      "Content-Disposition": `attachment; filename="APPE_Inscritos_${slug}_${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    } })
  } catch (error) {
    console.error("Falha na exportação XLSX", { requestId, error })
    return new Response("Não foi possível exportar os inscritos.", { status: 500, headers })
  }
})
