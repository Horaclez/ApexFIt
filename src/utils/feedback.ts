let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedCtx) sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

/** Llamar dentro de un gesto del usuario (clic) para desbloquear el audio en móviles. */
export function unlockAudio(): void {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

/** Pitido sintetizado (sin archivos MP3) + vibración. */
export function playBeep(pattern: 'single' | 'double' = 'double'): void {
  const ctx = getCtx();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const beeps = pattern === 'double' ? [0, 0.28] : [0];
      for (const offset of beeps) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.value = 0.15;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.18);
      }
    } catch {
      // silencioso
    }
  }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(pattern === 'double' ? [120, 60, 120] : [120]);
  }
}
