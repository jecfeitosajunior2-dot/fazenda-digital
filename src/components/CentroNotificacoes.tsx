import { useState } from "react";
import { Bell, BellOff, Check, CheckCheck, Trash2, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  useNotificacoes,
  useMarcarLida,
  useMarcarTodasLidas,
  useExcluirNotificacao,
  type Notificacao,
} from "@/hooks/useNotificacoes";
import { useAuth } from "@/lib/auth-context";
import {
  isPushHabilitado,
  pedirPermissaoPush,
  desabilitarPush,
} from "@/hooks/useSincronizarNotificacoes";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function formatRelativo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "agora";
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  return `${Math.floor(diff / 86400)} d`;
}

const sevConfig = {
  alta: { icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10" },
  media: { icon: AlertCircle, color: "text-gold", bg: "bg-gold/10" },
  info: { icon: Info, color: "text-secondary-brand", bg: "bg-secondary-brand/10" },
} as const;

export function CentroNotificacoes() {
  const [open, setOpen] = useState(false);
  const [pushAtivo, setPushAtivo] = useState(isPushHabilitado());
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const { data: notifs = [], isLoading } = useNotificacoes();
  const marcarLida = useMarcarLida();
  const marcarTodas = useMarcarTodasLidas();
  const excluir = useExcluirNotificacao();

  const naoLidas = notifs.filter((n) => !n.lida_por.includes(usuario?.id ?? ""));

  async function togglePush() {
    if (pushAtivo) {
      desabilitarPush();
      setPushAtivo(false);
      toast.success("Notificações push desativadas");
    } else {
      const ok = await pedirPermissaoPush();
      if (ok) {
        setPushAtivo(true);
        toast.success("Notificações push ativadas");
      } else {
        toast.error("Permissão negada. Habilite nas configurações do navegador.");
      }
    }
  }

  function abrirNotificacao(n: Notificacao) {
    marcarLida.mutate(n);
    if (n.link) navigate(n.link);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notificações">
          <Bell className="h-5 w-5" />
          {naoLidas.length > 0 && (
            <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {naoLidas.length > 99 ? "99+" : naoLidas.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] p-0" align="end">
        <div className="flex items-center justify-between p-3 border-b">
          <div>
            <h3 className="font-semibold text-sm">Notificações</h3>
            <p className="text-xs text-muted-foreground">
              {naoLidas.length > 0 ? `${naoLidas.length} não lidas` : "Tudo em dia"}
            </p>
          </div>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={togglePush}
              title={pushAtivo ? "Desativar push" : "Ativar push"}
            >
              {pushAtivo ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </Button>
            {naoLidas.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => marcarTodas.mutate()}
                title="Marcar todas como lidas"
              >
                <CheckCheck className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <ScrollArea className="max-h-[420px]">
          {isLoading ? (
            <div className="p-6 text-center text-sm text-muted-foreground">Carregando…</div>
          ) : notifs.length === 0 ? (
            <div className="p-8 text-center">
              <Bell className="h-10 w-10 mx-auto text-muted-foreground/50 mb-2" />
              <p className="text-sm text-muted-foreground">
                Nenhuma notificação ainda. Avisos importantes aparecerão aqui.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {notifs.map((n) => {
                const cfg = sevConfig[n.severidade] ?? sevConfig.info;
                const Icon = cfg.icon;
                const lida = n.lida_por.includes(usuario?.id ?? "");
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "p-3 hover:bg-muted/50 transition-colors group",
                      !lida && "bg-primary/5",
                    )}
                  >
                    <div className="flex gap-3">
                      <button
                        onClick={() => abrirNotificacao(n)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-start gap-2">
                          <div className={cn("p-1.5 rounded-md shrink-0", cfg.bg)}>
                            <Icon className={cn("h-4 w-4", cfg.color)} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className={cn("text-sm leading-tight", !lida && "font-semibold")}>
                                {n.titulo}
                              </p>
                              {!lida && <span className="h-2 w-2 rounded-full bg-primary shrink-0" />}
                            </div>
                            {n.descricao && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {n.descricao}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1.5">
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                                {n.severidade === "alta"
                                  ? "Alta"
                                  : n.severidade === "media"
                                  ? "Média"
                                  : "Info"}
                              </Badge>
                              <span className="text-[10px] text-muted-foreground">
                                {formatRelativo(n.created_at)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                      <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {!lida && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => marcarLida.mutate(n)}
                            title="Marcar como lida"
                          >
                            <Check className="h-3 w-3" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-destructive"
                          onClick={() => excluir.mutate(n.id)}
                          title="Excluir"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ScrollArea>

        <div className="p-2 border-t">
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-xs"
            onClick={() => {
              navigate("/avisos");
              setOpen(false);
            }}
          >
            Ver todos os avisos da fazenda
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
