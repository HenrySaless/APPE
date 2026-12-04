const PORTAL_CONFIG = (typeof window !== "undefined" ? window.APPE_CONFIG : null) || {};

export const functionsBaseUrl = String(PORTAL_CONFIG.functionsBaseUrl || "").trim();
export const supabaseAnonKey = String(PORTAL_CONFIG.supabaseAnonKey || "").trim();

export async function callPortalFunction(functionName, body, options = {}) {
  const baseUrl = options.functionsBaseUrl || functionsBaseUrl;
  const anonKey = options.supabaseAnonKey ?? supabaseAnonKey;

  if (!baseUrl) {
    throw new Error("Nao foi possivel concluir a solicitacao.");
  }

  const authBearer = options.authToken || (functionName === "portal-enroll" ? anonKey : "");

  const headers = {
    "Content-Type": "application/json",
    ...(anonKey ? { apikey: anonKey } : {}),
    ...(authBearer ? { Authorization: `Bearer ${authBearer}` } : {}),
    ...(options.portalSession ? { "x-portal-session": options.portalSession } : {}),
  };

  const response = await fetch(`${baseUrl}/${functionName}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      payload.error ||
      payload.message ||
      payload.code ||
      "Nao foi possivel concluir a solicitacao.",
    );
  }

  return payload;
}

export async function callPortalAuth(body, options = {}) {
  return callPortalFunction("portal-auth", body, options);
}

export async function callPortalAuthWithSession(body, token) {
  return callPortalAuth(body, { portalSession: token });
}

export function getLoginMethodLabel(method) {
  if (method === "gmail") return "Google OAuth";
  if (method === "dados") return "Dados institucionais";
  return "Senha";
}
