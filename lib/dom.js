export function isSafeUrl(url) {
  const raw = String(url ?? "").trim();
  if (!raw) return false;
  if (raw.startsWith("#") || raw.startsWith("/") || raw.startsWith("./") || raw.startsWith("../")) {
    return true;
  }

  // Caminhos relativos simples como "admin.html" ou "login.html?curso=..."
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    return true;
  }

  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function clearChildren(node) {
  if (!node) return;
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function setText(node, value) {
  if (!node) return;
  node.textContent = value == null ? "" : String(value);
}

export function el(tag, options = {}, children = [], doc = globalThis.document) {
  if (!doc) {
    throw new Error("Documento DOM indisponivel.");
  }

  const node = doc.createElement(tag);
  const {
    className,
    text,
    id,
    type,
    href,
    value,
    placeholder,
    htmlFor,
    disabled,
    required,
    min,
    step,
    title,
    dataset,
    attrs,
    on,
    style,
  } = options || {};

  if (id !== undefined) node.id = String(id);
  if (className !== undefined) node.className = String(className);
  if (type !== undefined) node.type = String(type);
  if (value !== undefined) node.value = String(value);
  if (placeholder !== undefined) node.placeholder = String(placeholder);
  if (htmlFor !== undefined) node.htmlFor = String(htmlFor);
  if (title !== undefined) node.title = String(title);
  if (min !== undefined) node.min = String(min);
  if (step !== undefined) node.step = String(step);
  if (disabled !== undefined) node.disabled = Boolean(disabled);
  if (required !== undefined) node.required = Boolean(required);

  if (href !== undefined) {
    if (!isSafeUrl(href)) {
      throw new Error(`URL insegura bloqueada: ${href}`);
    }
    node.setAttribute("href", String(href));
  }

  if (style && typeof style === "object") {
    Object.assign(node.style, style);
  }

  if (dataset && typeof dataset === "object") {
    for (const [key, val] of Object.entries(dataset)) {
      if (val !== undefined && val !== null) {
        node.dataset[key] = String(val);
      }
    }
  }

  if (attrs && typeof attrs === "object") {
    for (const [key, val] of Object.entries(attrs)) {
      if (key.toLowerCase().startsWith("on")) continue;
      if (val !== undefined && val !== null) {
        node.setAttribute(key, String(val));
      }
    }
  }

  if (on && typeof on === "object") {
    for (const [eventName, handler] of Object.entries(on)) {
      if (typeof handler === "function") {
        node.addEventListener(eventName, handler);
      }
    }
  }

  if (text !== undefined && text !== null) {
    node.textContent = String(text);
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === "string" || typeof child === "number") {
      node.appendChild(doc.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }

  return node;
}

export function createSvgIcon(paths, className = "meta-icon", doc = globalThis.document) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(ns, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("aria-hidden", "true");

  for (const spec of paths) {
    const child = doc.createElementNS(ns, spec.tag);
    for (const [attr, val] of Object.entries(spec.attrs || {})) {
      child.setAttribute(attr, String(val));
    }
    svg.appendChild(child);
  }

  return svg;
}

export function syncAdminNavLink(navContainer, isAdmin, href = "admin.html", doc = globalThis.document) {
  if (!navContainer) return null;
  const existing = navContainer.querySelector?.('[data-admin-nav="true"]');

  if (!isAdmin) {
    if (existing) existing.remove();
    return null;
  }

  if (existing) {
    existing.setAttribute("href", href);
    return existing;
  }

  const link = el("a", {
    href,
    text: "Painel do administrador",
    dataset: { adminNav: "true" },
  }, [], doc);

  navContainer.appendChild(link);
  return link;
}
