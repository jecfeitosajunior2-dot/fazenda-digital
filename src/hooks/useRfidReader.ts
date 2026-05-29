import { useCallback, useEffect, useRef, useState } from "react";
import { bleClient, isWebBluetoothAvailable, type BleStatus, type BleDeviceInfo } from "@/lib/rfid/ble";
import { parseFdxB, type FdxBId } from "@/lib/rfid/fdx-b";

/**
 * Hook unificado para receber leituras do bastão RFID.
 *
 * - Modo BLE: conecta no bastão Bluetooth e escuta notifications.
 * - Modo HID/teclado: o bastão emula teclado BLE — ouvimos eventos de
 *   teclado globais e tratamos como "leitura" quando termina com Enter.
 *
 * O usuário escolhe o modo na UI; ambos podem ficar ativos ao mesmo tempo.
 */

export type ReaderMode = "ble" | "hid";

export interface ReadEvent {
  raw: string;
  parsed: FdxBId | null;
  at: number;
}

export function useRfidReader(modes: ReaderMode[] = ["hid", "ble"]) {
  const [status, setStatus] = useState<BleStatus>(bleClient.status);
  const [device, setDevice] = useState<BleDeviceInfo | null>(bleClient.info);
  const [lastRead, setLastRead] = useState<ReadEvent | null>(null);
  const onReadRef = useRef<(ev: ReadEvent) => void>();

  // BLE: ouve mudanças de status e payloads de leitura
  useEffect(() => {
    if (!modes.includes("ble")) return;
    bleClient.onStatusChange = (s, info) => {
      setStatus(s);
      setDevice(info);
    };
    const off = bleClient.onData((buf) => {
      const text = new TextDecoder().decode(new Uint8Array(buf)).trim();
      const parsed = parseFdxB(text) ?? parseFdxB(new Uint8Array(buf));
      const ev: ReadEvent = { raw: text || "(binário)", parsed, at: Date.now() };
      setLastRead(ev);
      onReadRef.current?.(ev);
      beepAndVibrate();
    });
    return () => {
      off();
      bleClient.onStatusChange = undefined;
    };
  }, [modes]);

  // HID/teclado: bastões que emulam teclado mandam dígitos + Enter.
  useEffect(() => {
    if (!modes.includes("hid")) return;
    let buffer = "";
    let lastKeyAt = 0;

    function handler(e: KeyboardEvent) {
      // Ignora se o foco está num input de digitação livre
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping =
        (tag === "INPUT" && (target as HTMLInputElement).type !== "number") ||
        tag === "TEXTAREA" ||
        target?.getAttribute("contenteditable") === "true";
      if (isTyping && e.key !== "Enter") return;

      const now = Date.now();
      // Se passou muito tempo desde a última tecla, esvazia o buffer.
      if (now - lastKeyAt > 100) buffer = "";
      lastKeyAt = now;

      if (e.key === "Enter") {
        if (buffer.length >= 6) {
          const parsed = parseFdxB(buffer);
          const ev: ReadEvent = { raw: buffer, parsed, at: Date.now() };
          setLastRead(ev);
          onReadRef.current?.(ev);
          beepAndVibrate();
          e.preventDefault();
        }
        buffer = "";
        return;
      }
      if (/^[0-9a-fA-F]$/.test(e.key)) {
        buffer += e.key;
      }
    }
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [modes]);

  const onRead = useCallback((fn: (ev: ReadEvent) => void) => {
    onReadRef.current = fn;
  }, []);

  const connect = useCallback(async () => bleClient.connect(), []);
  const disconnect = useCallback(async () => bleClient.disconnect(), []);

  return {
    status,
    device,
    lastRead,
    onRead,
    connect,
    disconnect,
    bleAvailable: isWebBluetoothAvailable(),
  };
}

/** Feedback físico de leitura. Exportado para o fluxo manual também usar. */
export function beepAndVibrate() {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(80);
    }
    // Beep curto via WebAudio (sem dependência externa).
    const Ctx = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 1200;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => ctx.close(), 200);
  } catch {
    /* silencioso — beep é opcional */
  }
}
