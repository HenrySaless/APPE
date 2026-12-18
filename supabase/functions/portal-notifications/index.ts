import { adminClient } from "../_shared/db.ts"
import { buildCorsHeaders, handleCors } from "../_shared/cors.ts"
import { escapeHtml, sendTransactionalEmail } from "../_shared/email.ts"

Deno.serve(async (req) => {
  const preflight = handleCors(req)
  if (preflight) return preflight
  const headers = buildCorsHeaders(req)
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
  if (!serviceKey || req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
    return new Response("Não autorizado.", { status: 401, headers })
  }
  try {
    const { data: messages, error } = await adminClient.rpc("portal_claim_notification_batch", { p_limit: 25 })
    if (error) throw error
    let sent = 0
    for (const message of messages || []) {
      const payload = message.payload || {}
      const title = String(payload.courseTitle || "curso APPE")
      const reason = String(payload.reason || "Sua inscrição foi atualizada no portal APPE.")
      const isConfirmation = message.event_type === "enrollment_confirmation" || message.event_type === "admin_enrollment_added"
      const isWaitlistPromoted = message.event_type === "waitlist_promoted"
      const isCourseUpdate = message.event_type === "course_updated"
      const isReminder = message.event_type === "course_reminder_24h"
      const bodyLead = isConfirmation
        ? "Sua inscrição foi confirmada"
        : isWaitlistPromoted
          ? "Vaga liberada na lista de espera! Sua inscrição foi confirmada automaticamente"
          : isReminder
            ? "Lembrete: seu curso começa em breve (em cerca de 24 horas)"
            : escapeHtml(reason)
      const subjectPrefix = isConfirmation
        ? "Confirmação de inscrição"
        : isWaitlistPromoted
          ? "Vaga liberada! Inscrição confirmada"
          : isReminder
            ? "Lembrete de curso amanhã"
            : isCourseUpdate
              ? "Atualização de curso"
              : "Atualização de inscrição"
      const html = `<p>Olá, ${escapeHtml(message.recipient_name)}.</p><p>${bodyLead}.</p><p><strong>${escapeHtml(title)}</strong></p>${payload.courseDate ? `<p>Encontro: ${escapeHtml(payload.courseDate)}</p>` : ""}${payload.location ? `<p>Local: ${escapeHtml(payload.location)}</p>` : ""}${payload.meetingUrl ? `<p><a href="${escapeHtml(payload.meetingUrl)}">Acessar sala da aula online</a></p>` : ""}${payload.calendarUrl ? `<p><a href="${escapeHtml(payload.calendarUrl)}">Adicionar ao Google Agenda</a></p>` : ""}<p>Academia de Polícia Penal de Pernambuco</p>`
      let sentOk = false
      let sendError = ""
      try {
        const result = await sendTransactionalEmail({
          to: [{ email: message.recipient_email, name: message.recipient_name }],
          subject: `${subjectPrefix} - ${title}`,
          html,
          text: `${isConfirmation ? "Sua inscrição foi confirmada." : isWaitlistPromoted ? "Vaga liberada na lista de espera! Sua inscrição foi confirmada." : isReminder ? "Lembrete: seu curso começa em cerca de 24 horas." : reason}\n\n${title}`,
          tags: ["portal-notification", message.event_type],
        })
        sentOk = result.delivered === true
        sendError = result.delivered ? "" : result.reason === "missing_brevo_api_key"
          ? "missing_brevo_api_key" : "provider_delivery_failed"
      } catch { sendError = "provider_delivery_failed" }
      const retryMinutes = Math.min(24 * 60, 5 * (2 ** Math.max(0, Number(message.attempts) - 1)))
      const { error: updateError } = await adminClient.from("portal_notification_outbox").update({
        status: sentOk ? "sent" : Number(message.attempts) >= 5 ? "failed" : "retry",
        sent_at: sentOk ? new Date().toISOString() : null,
        next_attempt_at: new Date(Date.now() + retryMinutes * 60_000).toISOString(),
        claimed_at: null,
        last_error: sentOk ? null : sendError.slice(0, 500),
      }).eq("id", message.id).eq("status", "processing")
      if (updateError) throw updateError
      if (sentOk) sent += 1
    }
    return Response.json({ processed: messages?.length || 0, sent }, { headers })
  } catch (error) {
    console.error("Falha ao processar outbox", error)
    return new Response("Falha ao processar notificações.", { status: 500, headers })
  }
})
