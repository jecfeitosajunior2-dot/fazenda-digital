import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { setupAutoSync } from "./lib/sync";
import { runStorageHealthCheck } from "./lib/storage-health";

/**
 * Guard PWA: o service worker NUNCA deve rodar dentro do iframe de preview
 * da Lovable nem em domínios *.lovableproject.com — ele cacheia builds antigos
 * e intercepta navegação, deixando o editor com tela travada.
 *
 * Em produção (appfazendadigital.com / lovable.app publicado fora de iframe)
 * o registro é feito automaticamente pelo vite-plugin-pwa (registerType: autoUpdate).
 */
const isInIframe = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

const isPreviewHost =
  window.location.hostname.includes("id-preview--") ||
  window.location.hostname.includes("lovableproject.com");
const isOfficialPwaHost = ["appfazendadigital.com", "www.appfazendadigital.com"].includes(window.location.hostname);

if (isPreviewHost || isInIframe || !isOfficialPwaHost) {
  // Limpa qualquer SW/cache registrado anteriormente para evitar build antigo no link externo.
  navigator.serviceWorker?.getRegistrations().then((registrations) => {
    registrations.forEach((r) => r.unregister());
  }).catch(() => { /* noop */ });
  globalThis.caches?.keys?.().then((keys) => {
    keys.forEach((key) => globalThis.caches.delete(key));
  }).catch(() => { /* noop */ });
} else {
  navigator.serviceWorker?.register("/sw.js").catch(() => { /* noop */ });
  // Só liga a fila offline no domínio oficial — no preview/link Lovable evita cache stale.
  setupAutoSync();
}

void runStorageHealthCheck().catch(() => {
  /* boot seguro — nunca bloqueia render */
});

if (import.meta.env.DEV) {
  void import("./lib/fd-debug").then((m) => m.installFdDebug());
}

createRoot(document.getElementById("root")!).render(<App />);
