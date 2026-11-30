import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { ScanLine, X } from 'lucide-react';

interface Props {
  onCode: (code: string) => void;
  onError: (message: string) => void;
}

type DetectorLike = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => DetectorLike;

function getDetectorCtor(): DetectorCtor | null {
  const ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  return ctor ?? null;
}

async function scanNative(): Promise<string | null> {
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
  if (!available) {
    await BarcodeScanner.installGoogleBarcodeScannerModule();
    throw new Error('Se está descargando el módulo de escaneo de Google. Intenta de nuevo en un minuto.');
  }
  const { barcodes } = await BarcodeScanner.scan({
    formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE, BarcodeFormat.Code128],
  });
  return barcodes[0]?.rawValue ?? null;
}

/** Cámara en web/PC con la API BarcodeDetector (Chrome/Edge). */
const WebScannerModal: React.FC<{ onCode: (c: string) => void; onClose: () => void; onError: (m: string) => void }> = ({
  onCode,
  onClose,
  onError,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const Ctor = getDetectorCtor();

    const start = async () => {
      if (!Ctor) {
        onError('Este navegador no puede leer códigos con la cámara. Escribe el código a mano.');
        onClose();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
        let last = 0;
        const loop = async (t: number) => {
          if (stopped) return;
          if (t - last > 250 && videoRef.current) {
            last = t;
            try {
              const found = await detector.detect(videoRef.current);
              if (found[0]?.rawValue) {
                onCode(found[0].rawValue);
                return;
              }
            } catch {
              // seguir intentando
            }
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch {
        onError('No pude abrir la cámara. Revisa el permiso o escribe el código a mano.');
        onClose();
      }
    };
    void start();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode, onClose, onError]);

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        <video ref={videoRef} className="w-full rounded-2xl bg-zinc-900" playsInline muted />
        <div className="absolute inset-x-8 top-1/2 h-0.5 signal-fill opacity-80" />
        <button type="button" aria-label="Cerrar cámara" onClick={onClose} className="absolute top-2 right-2 bg-black/70 rounded-full p-2 text-white">
          <X className="w-5 h-5" />
        </button>
      </div>
      <p className="text-xs text-zinc-400 mt-3">Apunta al código de barras del producto</p>
    </div>
  );
};

export const ScanBarcodeButton: React.FC<Props> = ({ onCode, onError }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    if (Capacitor.isNativePlatform()) {
      setBusy(true);
      try {
        const code = await scanNative();
        if (code) onCode(code);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'No pude escanear el código.');
      } finally {
        setBusy(false);
      }
    } else {
      setOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="flex items-center gap-1.5 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-sky-300 px-3 py-2 rounded-lg border border-zinc-700"
      >
        <ScanLine className="w-4 h-4" />
        {busy ? 'Abriendo...' : 'Escanear'}
      </button>
      {open && (
        <WebScannerModal
          onCode={(c) => {
            setOpen(false);
            onCode(c);
          }}
          onClose={() => setOpen(false)}
          onError={onError}
        />
      )}
    </>
  );
};
