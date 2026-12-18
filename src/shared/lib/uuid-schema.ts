import { z } from "zod";

/**
 * Matches any 8-4-4-4-12 hexadecimal UUID accepted by PostgreSQL `uuid` and Java `UUID.fromString`,
 * including deterministic seed UUIDs that do not set RFC 4122 version/variant nibbles.
 */
export const UUID_HEX_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidString() {
  return z.string().regex(UUID_HEX_PATTERN, "UUID không hợp lệ");
}
