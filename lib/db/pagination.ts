export interface KeysetCursorPayload {
  sortValue: string;
  id: string;
}

export interface CursorPageMeta {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export function encodeKeysetCursor(payload: KeysetCursorPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeKeysetCursor(rawCursor: string | null | undefined): KeysetCursorPayload | null {
  if (!rawCursor || typeof rawCursor !== "string") return null;
  const trimmed = rawCursor.trim();
  if (!trimmed || trimmed.length > 256) return null;

  try {
    const padded = trimmed.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(trimmed.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<KeysetCursorPayload>;
    if (
      typeof parsed.sortValue === "string" &&
      parsed.sortValue.length > 0 &&
      typeof parsed.id === "string" &&
      parsed.id.length > 0
    ) {
      return { sortValue: parsed.sortValue, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export function buildCursorPage<T>(
  fetchedRows: T[],
  limit: number,
  getSortKey: (item: T) => KeysetCursorPayload
): { items: T[]; pageInfo: CursorPageMeta } {
  const hasMore = fetchedRows.length > limit;
  const items = hasMore ? fetchedRows.slice(0, limit) : fetchedRows;
  const last = items[items.length - 1];
  const nextCursor = hasMore && last ? encodeKeysetCursor(getSortKey(last)) : null;

  return {
    items,
    pageInfo: {
      limit,
      hasMore,
      nextCursor,
    },
  };
}
