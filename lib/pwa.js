let deferredInstallPrompt = null;

export function registerAppePwa(options = {}) {
  if (typeof window === "undefined") return;

  if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Silent fallback if SW registration is unavailable
      });
    });
  }

  const installBtn = options.installButtonId
    ? document.getElementById(options.installButtonId)
    : null;

  if (!installBtn) return;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installBtn.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });

  installBtn.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch {
      // noop
    }
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });
}
