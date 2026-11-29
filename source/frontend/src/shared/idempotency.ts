const UUID_BYTE_LENGTH = 16;
const VERSION_INDEX = 6;
const VARIANT_INDEX = 8;
const VERSION_MASK = 0x0f;
const VERSION_FOUR = 0x40;
const VARIANT_MASK = 0x3f;
const RFC_VARIANT = 0x80;
const HEX_RADIX = 16;
const BYTE_HEX_LENGTH = 2;
const UUID_GROUP_BOUNDARIES = [0, 8, 12, 16, 20, 32] as const;

export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(UUID_BYTE_LENGTH));
  bytes[VERSION_INDEX] = (bytes[VERSION_INDEX] & VERSION_MASK) | VERSION_FOUR;
  bytes[VARIANT_INDEX] = (bytes[VARIANT_INDEX] & VARIANT_MASK) | RFC_VARIANT;
  const hex = [...bytes].map((byte) => byte.toString(HEX_RADIX).padStart(BYTE_HEX_LENGTH, '0')).join('');
  return UUID_GROUP_BOUNDARIES.slice(1).map((end, index) => hex.slice(UUID_GROUP_BOUNDARIES[index], end)).join('-');
}
