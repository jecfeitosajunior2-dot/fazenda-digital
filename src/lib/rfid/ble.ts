/// <reference path="../../types/web-bluetooth.d.ts" />
/**
 * Camada BLE para o bastão Animal Tag AT05 e leitores genéricos
 * que expõem perfil Nordic UART.
 *
 * Suporta dois modos:
 *   - "ble": Web Bluetooth API (Chrome Android / Desktop). Fallback para
 *            @capacitor-community/bluetooth-le pode ser plugado depois.
 *   - "hid": muitos bastões emulam um teclado BLE — basta um input
 *            invisível com foco recebendo as teclas. Esse modo é
 *            implementado em `useHidReader`, não nesta classe.
 *
 * UUIDs configuráveis (Configurações → RFID). O default abaixo é o perfil
 * Nordic UART, comum em leitores RFID baseados em nRF52.
 */

const STORAGE_KEY = "fazenda:rfid:ble-config";

export interface BleConfig {
  serviceUuid: string;
  notifyCharacteristicUuid: string;
  /** Nome (prefix) usado no filtro de descoberta. */
  namePrefix: string;
}

export const DEFAULT_BLE_CONFIG: BleConfig = {
  serviceUuid: "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
  notifyCharacteristicUuid: "6e400003-b5a3-f393-e0a9-e50e24dcca9e",
  namePrefix: "AnimalTag",
};

export function getBleConfig(): BleConfig {
  if (typeof localStorage === "undefined") return DEFAULT_BLE_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BLE_CONFIG;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_BLE_CONFIG, ...parsed };
  } catch {
    return DEFAULT_BLE_CONFIG;
  }
}

export function saveBleConfig(cfg: Partial<BleConfig>) {
  const merged = { ...getBleConfig(), ...cfg };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
}

export function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== "undefined" && !!(navigator as Navigator & { bluetooth?: unknown }).bluetooth;
}

export type BleStatus = "desconectado" | "buscando" | "conectado" | "erro";

export interface BleDeviceInfo {
  id: string;
  name: string;
  bateria?: number;
}

type Listener = (payload: ArrayBuffer) => void;

/**
 * Cliente BLE simples que mantém UMA conexão ativa por vez. Reaproveitar
 * a instância `bleClient` em todo o app evita reconexões desnecessárias.
 */
export class BleClient {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private listeners = new Set<Listener>();

  status: BleStatus = "desconectado";
  info: BleDeviceInfo | null = null;

  onStatusChange?: (s: BleStatus, info: BleDeviceInfo | null) => void;

  private setStatus(s: BleStatus, info: BleDeviceInfo | null = this.info) {
    this.status = s;
    this.info = info;
    this.onStatusChange?.(s, info);
  }

  async connect(cfg: BleConfig = getBleConfig()): Promise<BleDeviceInfo> {
    if (!isWebBluetoothAvailable()) {
      throw new Error(
        "Bluetooth Web não disponível neste navegador. Use Chrome no Android ou ative o modo Teclado.",
      );
    }
    this.setStatus("buscando");

    const nav = navigator as Navigator & { bluetooth: Bluetooth };
    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [
          { namePrefix: cfg.namePrefix },
          { services: [cfg.serviceUuid] },
        ],
        optionalServices: [cfg.serviceUuid, "battery_service"],
      });

      const server = await device.gatt!.connect();
      const service = await server.getPrimaryService(cfg.serviceUuid);
      const ch = await service.getCharacteristic(cfg.notifyCharacteristicUuid);

      await ch.startNotifications();
      ch.addEventListener("characteristicvaluechanged", this.handleNotification);

      device.addEventListener("gattserverdisconnected", () => {
        this.setStatus("desconectado", null);
        this.characteristic = null;
        this.device = null;
      });

      this.device = device;
      this.characteristic = ch;

      // Bateria (opcional)
      let bateria: number | undefined;
      try {
        const batSvc = await server.getPrimaryService("battery_service");
        const batCh = await batSvc.getCharacteristic("battery_level");
        const value = await batCh.readValue();
        bateria = value.getUint8(0);
      } catch {
        /* sem bateria — segue */
      }

      const info: BleDeviceInfo = {
        id: device.id,
        name: device.name ?? "Bastão RFID",
        bateria,
      };
      this.setStatus("conectado", info);
      return info;
    } catch (err) {
      this.setStatus("erro", null);
      throw err;
    }
  }

  async disconnect() {
    try {
      this.device?.gatt?.disconnect();
    } finally {
      this.device = null;
      this.characteristic = null;
      this.setStatus("desconectado", null);
    }
  }

  onData(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private handleNotification = (ev: Event) => {
    const target = ev.target as BluetoothRemoteGATTCharacteristic;
    const value = target.value;
    if (!value) return;
    const copy = new Uint8Array(value.byteLength);
    for (let i = 0; i < value.byteLength; i++) copy[i] = value.getUint8(i);
    this.listeners.forEach((l) => l(copy.buffer));
  };
}

export const bleClient = new BleClient();
