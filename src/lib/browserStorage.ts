/** A tab-only fallback lets restricted webviews initialize without persisting data. */
function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: key => values.get(String(key)) ?? null,
    key: index => Array.from(values.keys())[index] ?? null,
    removeItem: key => { values.delete(String(key)); },
    setItem: (key, value) => { values.set(String(key), String(value)); },
  };
}

export function ensureBrowserStorage(): void {
  if (typeof window === "undefined") return;
  for (const key of ["localStorage", "sessionStorage"] as const) {
    try {
      // Merely reading the property throws in some embedded/private browsers.
      window[key].getItem("__storage_check__");
    } catch {
      try {
        Object.defineProperty(window, key, { configurable: true, value: memoryStorage() });
      } catch { /* the individual callers retain their own guarded access */ }
    }
  }
}

ensureBrowserStorage();