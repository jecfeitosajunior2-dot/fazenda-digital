import { useEffect } from "react";

/**
 * Feedback tátil global:
 * - Vibração curta (50ms) ao tocar botões/links/cards de ação.
 * - Ripple visual no ponto do toque.
 * - Respeita prefers-reduced-motion (sem ripple, mantém vibração).
 *
 * Aplica em: <button>, [role="button"], <a href>, [data-tactile].
 * Para excluir: adicione data-no-tactile no elemento.
 */
export function useTactileFeedback() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const findTarget = (el: EventTarget | null): HTMLElement | null => {
      if (!(el instanceof Element)) return null;
      const node = el.closest<HTMLElement>(
        'button, [role="button"], a[href], [data-tactile]'
      );
      if (!node) return null;
      if (node.hasAttribute("data-no-tactile")) return null;
      if (node.hasAttribute("disabled") || node.getAttribute("aria-disabled") === "true") return null;
      return node;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = findTarget(e.target);
      if (!target) return;

      // Vibração (suportado em Android/Chrome; iOS Safari ignora silenciosamente)
      try {
        navigator.vibrate?.(50);
      } catch {
        /* noop */
      }

      // Pressed state (escala) — adicionado/removido para feedback consistente
      target.setAttribute("data-pressed", "true");
      const clear = () => target.removeAttribute("data-pressed");
      window.addEventListener("pointerup", clear, { once: true });
      window.addEventListener("pointercancel", clear, { once: true });

      if (reduceMotion) return;

      // Ripple
      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.6;
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top - size / 2;

      const ripple = document.createElement("span");
      ripple.className = "tactile-ripple";
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;

      // garante container relativo + clipping sem alterar layout
      const cs = window.getComputedStyle(target);
      if (cs.position === "static") target.style.position = "relative";
      const prevOverflow = target.style.overflow;
      if (cs.overflow === "visible") target.style.overflow = "hidden";

      target.appendChild(ripple);
      const cleanup = () => {
        ripple.remove();
        if (prevOverflow !== target.style.overflow && cs.overflow === "visible") {
          target.style.overflow = prevOverflow;
        }
      };
      ripple.addEventListener("animationend", cleanup, { once: true });
      window.setTimeout(cleanup, 700);
    };

    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);
}
