import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { WifiOff, CloudUpload, CheckCircle2, AlertCircle } from "lucide-react";
import { getSyncConfidence, type SyncConfidence } from "@/lib/sync-confidence";
import { scheduleFlush } from "@/lib/sync";

/**
 * Indicador de confiança operacional — linguagem simples, sem alarmismo.
 */
export default function OfflineBadge() {
  const [confidence, setConfidence] = useState<SyncConfidence | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const c = await getSyncConfidence().catch(() => null);
      if (!cancelled) setConfidence(c);
    };
    refresh();
    const id = window.setInterval(refresh, 5000);

    const onOnline = () => {
      scheduleFlush();
      void refresh();
    };
    const onOffline = () => void refresh();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("fazenda-digital-reconciled", refresh);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("fazenda-digital-reconciled", refresh);
    };
  }, []);

  if (!confidence || confidence.tone === "ok") return null;

  const styles: Record<SyncConfidence["tone"], { bg: string; icon: ReactNode }> = {
    ok: { bg: "hsl(var(--gold) / 0.95)", icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    pending: { bg: "hsl(var(--gold) / 0.95)", icon: <CloudUpload className="w-3.5 h-3.5" /> },
    syncing: { bg: "hsl(210 90% 45% / 0.92)", icon: <CloudUpload className="w-3.5 h-3.5 animate-pulse" /> },
    review: { bg: "hsl(38 92% 50% / 0.95)", icon: <AlertCircle className="w-3.5 h-3.5" /> },
    offline: { bg: "hsl(var(--danger) / 0.95)", icon: <WifiOff className="w-3.5 h-3.5" /> },
    recovered: { bg: "hsl(142 55% 38% / 0.95)", icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  };

  const s = styles[confidence.tone];

  return (
    <Link
      to="/sync"
      className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-3 py-2 rounded-full shadow-lg text-xs font-semibold flex flex-col gap-0.5 backdrop-blur max-w-[min(100vw-2rem,24rem)]"
      style={{
        background: s.bg,
        color: "hsl(var(--primary-foreground))",
      }}
      role="status"
      aria-live="polite"
    >
      <span className="flex items-center gap-2">
        {s.icon}
        <span className="truncate font-bold">{confidence.headline}</span>
      </span>
      <span className="text-[10px] opacity-90 pl-5 truncate">{confidence.detail}</span>
    </Link>
  );
}
