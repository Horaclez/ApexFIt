// Bloqueo con PIN. OJO: es un bloqueo de pantalla, no cifra los datos guardados.
const KEY = 'apexfit.pin';

interface Stored {
  salt: string;
  hash: string;
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

async function digest(pin: string, salt: string): Promise<string> {
  const text = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Respaldo (contextos sin crypto.subtle): hash simple FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

export function hasPin(): boolean {
  return read() !== null;
}

export async function setPin(pin: string): Promise<void> {
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const hash = await digest(pin, salt);
  localStorage.setItem(KEY, JSON.stringify({ salt, hash } satisfies Stored));
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = read();
  if (!stored) return true;
  return (await digest(pin, stored.salt)) === stored.hash;
}

export function clearPin(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nada
  }
}
