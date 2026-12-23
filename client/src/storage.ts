/** Stands in for the browser's storage where it is blocked or full. A reload empties it. */
const memory = new Map<string, string>();

export function load(key: string): string | null {
  try {
    return memory.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
}
