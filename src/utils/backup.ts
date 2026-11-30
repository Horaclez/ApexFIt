import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { db } from '../db/storage';
import { localDateISO } from './id';

const KEY = 'apexfit.lastBackup';
const KEEP = 4;

export function lastBackupAt(): Date | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? new Date(raw) : null;
  } catch {
    return null;
  }
}

export function markBackupDone(): void {
  try {
    localStorage.setItem(KEY, new Date().toISOString());
  } catch {
    // nada
  }
}

/** Días desde el último respaldo; null si nunca se ha hecho. */
export function daysSinceBackup(): number | null {
  const d = lastBackupAt();
  return d ? Math.floor((Date.now() - d.getTime()) / 86400000) : null;
}

/**
 * Respaldo automático (solo Android): guarda un .json en la carpeta de la app y conserva los últimos 4.
 * Devuelve true si guardó.
 */
export async function autoBackupNative(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const dir = 'ApexFit';
    await Filesystem.writeFile({
      path: `${dir}/apexfit-auto-${localDateISO()}.json`,
      data: await db.exportFullJson(),
      directory: Directory.External,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    const listing = await Filesystem.readdir({ path: dir, directory: Directory.External });
    const autos = listing.files.filter((f) => f.name.startsWith('apexfit-auto-')).sort((a, b) => a.name.localeCompare(b.name));
    for (const old of autos.slice(0, Math.max(0, autos.length - KEEP))) {
      await Filesystem.deleteFile({ path: `${dir}/${old.name}`, directory: Directory.External });
    }
    markBackupDone();
    return true;
  } catch {
    return false;
  }
}
