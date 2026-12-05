declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void }

export function wakeNotificationOutbox(requestId: string) {
  const url = `${Deno.env.get("SUPABASE_URL") || ""}/functions/v1/portal-notifications`
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
  if (!url.startsWith("https://") || !key) {
    console.error("Outbox não acionada; configuração ausente", { requestId })
    return
  }
  EdgeRuntime.waitUntil(fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: "{}",
  }).then(async (response) => {
    if (!response.ok) console.error("Worker de outbox respondeu com erro", { requestId, status: response.status })
  }).catch(() => console.error("Falha ao acordar worker de outbox", { requestId })))
}
