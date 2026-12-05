let counter = 0;

/** Unique id for device-local records. crypto.randomUUID is missing outside secure contexts (e.g. a LAN IP over http). */
export function localId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
    return crypto.randomUUID();
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
