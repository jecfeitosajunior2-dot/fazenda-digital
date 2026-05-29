import { Bluetooth, BluetoothConnected, Loader2, Battery, BatteryLow, Keyboard, Wifi, WifiOff } from "lucide-react";
import { motion } from "framer-motion";
import type { BleStatus, BleDeviceInfo } from "@/lib/rfid/ble";

interface Props {
  status: BleStatus;
  device: BleDeviceInfo | null;
  bleAvailable: boolean;
  online: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

/**
 * Pílula de status discreta no topo. Mostra:
 *   • Estado do bastão (cor + ponto pulsando quando conectado)
 *   • Bateria como anel
 *   • Online/Offline
 *   • Toque na pílula para conectar/desconectar
 */
export default function BastaoStatus({ status, device, bleAvailable, online, onConnect, onDisconnect }: Props) {
  const conectado = status === "conectado";
  const buscando = status === "buscando";

  const cor = conectado
    ? "bg-success/10 text-success border-success/30"
    : buscando
    ? "bg-gold/10 text-gold border-gold/30"
    : "bg-muted text-muted-foreground border-border";

  const Icon = conectado ? BluetoothConnected : buscando ? Loader2 : Bluetooth;
  const label = conectado
    ? device?.name ?? "Bastão conectado"
    : buscando
    ? "Buscando..."
    : bleAvailable
    ? "Conectar bastão"
    : "Modo teclado";

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={conectado ? onDisconnect : onConnect}
        disabled={buscando || (!conectado && !bleAvailable)}
        className={`group inline-flex items-center gap-2 h-10 pl-2 pr-3.5 rounded-full border-2 ${cor} font-bold text-sm transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-70`}
      >
        <span className="relative w-7 h-7 rounded-full bg-background/80 flex items-center justify-center">
          <Icon className={`w-4 h-4 ${buscando ? "animate-spin" : ""}`} />
          {conectado && (
            <motion.span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-success ring-2 ring-background"
              animate={{ scale: [1, 1.4, 1], opacity: [1, 0.6, 1] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            />
          )}
        </span>
        <span className="truncate max-w-[12rem]">{label}</span>
      </button>

      {device?.bateria !== undefined && (
        <div className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full border-2 border-border bg-card text-foreground text-xs font-bold">
          {device.bateria < 20 ? <BatteryLow className="w-4 h-4 text-danger" /> : <Battery className="w-4 h-4 text-success" />}
          {device.bateria}%
        </div>
      )}

      <div
        className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-full border-2 text-xs font-bold ${
          online ? "border-border bg-card text-foreground" : "border-gold/30 bg-gold/5 text-gold"
        }`}
        title={online ? "Online" : "Offline — salvando local"}
      >
        {online ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
        {online ? "Online" : "Offline"}
      </div>

      {!conectado && !buscando && bleAvailable && (
        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <Keyboard className="w-3.5 h-3.5" /> bastões teclado funcionam sem parear
        </span>
      )}
    </div>
  );
}
