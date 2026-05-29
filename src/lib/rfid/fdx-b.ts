/**
 * Parser de identificadores FDX-B (ISO 11784/11785) usados em brincos
 * eletrônicos de bovinos.
 *
 * O formato compactado tem 64 bits:
 *   - 38 bits: National ID (número do animal)
 *   - 10 bits: Country Code (Brasil = 076)
 *   - 1 bit:   Data block flag
 *   - 14 bits: reservado
 *   - 1 bit:   Animal flag
 *
 * Fabricantes (ex.: Animal Tag AT05) costumam expor o ID já em ASCII
 * pelo perfil BLE. Este parser aceita 3 entradas comuns:
 *   1. String pura "076 123456789012345"  (com ou sem espaço)
 *   2. String hexadecimal de 16 chars
 *   3. Buffer de 8 bytes (lido via Bluetooth GATT)
 *
 * Sempre devolve o formato canônico "CCC ANIMALID" (15 dígitos no animal)
 * para casar com o que está salvo em `animais.rfid_brinco`.
 */

export interface FdxBId {
  /** Código do país (3 dígitos). Brasil = "076". */
  country: string;
  /** ID nacional do animal (até 12 dígitos). */
  national: string;
  /** Forma canônica usada como chave: "076 000123456789012". */
  canonical: string;
  /** Forma compacta sem separador. */
  compact: string;
}

/** Limpa caracteres não numéricos / não-hex de uma leitura crua. */
function clean(raw: string): string {
  return raw.replace(/[\s\-_.]/g, "").trim();
}

/** Identifica se uma string parece um payload hex de 16 chars. */
function isHex16(s: string): boolean {
  return /^[0-9a-fA-F]{16}$/.test(s);
}

/** Converte hex de 16 chars (8 bytes, little-endian) em BigInt. */
function hexToBigIntLE(hex: string): bigint {
  let value = 0n;
  for (let i = hex.length - 2; i >= 0; i -= 2) {
    value = (value << 8n) | BigInt(parseInt(hex.substr(i, 2), 16));
  }
  return value;
}

function fromBigInt(payload: bigint): FdxBId {
  // Bits 0..37 → National ID
  const NATIONAL_MASK = (1n << 38n) - 1n;
  const national = payload & NATIONAL_MASK;
  // Bits 38..47 → Country
  const country = (payload >> 38n) & ((1n << 10n) - 1n);

  const countryStr = country.toString().padStart(3, "0");
  const nationalStr = national.toString().padStart(12, "0");
  return {
    country: countryStr,
    national: nationalStr,
    canonical: `${countryStr} ${nationalStr}`,
    compact: `${countryStr}${nationalStr}`,
  };
}

/**
 * Parser principal. Aceita string crua vinda do bastão ou Uint8Array
 * (8 bytes do payload BLE). Retorna null se não conseguir interpretar.
 */
export function parseFdxB(input: string | Uint8Array | ArrayBuffer): FdxBId | null {
  if (input instanceof ArrayBuffer) {
    return parseFdxB(new Uint8Array(input));
  }
  if (input instanceof Uint8Array) {
    if (input.byteLength < 8) return null;
    const hex = Array.from(input.slice(0, 8))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return fromBigInt(hexToBigIntLE(hex));
  }

  const raw = clean(input);
  if (!raw) return null;

  // 1. Hex direto
  if (isHex16(raw)) {
    return fromBigInt(hexToBigIntLE(raw));
  }

  // 2. Decimal puro: assumimos CCC + até 12 dígitos do animal.
  if (/^\d{6,15}$/.test(raw)) {
    const country = raw.slice(0, 3);
    const national = raw.slice(3).padStart(12, "0");
    return {
      country,
      national,
      canonical: `${country} ${national}`,
      compact: `${country}${national}`,
    };
  }

  // 3. Já no formato "CCC NNNNNNNNNNNN"
  const m = input.trim().match(/^(\d{3})[\s\-_.]?(\d{6,12})$/);
  if (m) {
    const country = m[1];
    const national = m[2].padStart(12, "0");
    return {
      country,
      national,
      canonical: `${country} ${national}`,
      compact: `${country}${national}`,
    };
  }

  return null;
}

/** Versão estrita usada nos testes: lança se não conseguir parsear. */
export function parseFdxBOrThrow(input: string | Uint8Array): FdxBId {
  const out = parseFdxB(input);
  if (!out) throw new Error(`FDX-B inválido: ${String(input)}`);
  return out;
}
