import { useEffect } from 'react';

type WakeLockSentinelLike = { release: () => Promise<void> };

/** Mantiene la pantalla encendida mientras `active` sea true (útil en el gimnasio y al salir a correr). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const request = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (!nav.wakeLock) return;
        const s = await nav.wakeLock.request('screen');
        if (cancelled) {
          void s.release();
        } else {
          sentinel = s;
        }
      } catch {
        // No disponible: se ignora.
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };

    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (sentinel) void sentinel.release().catch(() => undefined);
    };
  }, [active]);
}
