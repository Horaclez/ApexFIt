import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Guarda/descarga un archivo de texto.
 *  - Web y Windows (Electron): descarga normal del navegador.
 *  - Android (APK): el WebView no descarga blobs, así que se guarda en el almacenamiento de la
 *    app y se abre el menú "Compartir" para enviarlo a Drive, WhatsApp, etc.
 */
export async function saveTextFile(content: string, filename: string, mime: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: filename, url: written.uri, dialogTitle: 'Guardar o compartir archivo' });
    return;
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
