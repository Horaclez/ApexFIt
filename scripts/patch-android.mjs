// Ajusta el AndroidManifest para los módulos de rutas (GPS), recordatorios y escáner de códigos.
// Se ejecuta en GitHub Actions justo después de `npx cap add android`.
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('android/app/src/main/AndroidManifest.xml');
if (!fs.existsSync(file)) {
  console.error('No existe android/. Ejecuta primero: npx cap add android');
  process.exit(1);
}

let xml = fs.readFileSync(file, 'utf8');
let changed = false;

const permissions = [
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  // Avisos de descanso/recordatorios a la hora exacta
  '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
  '<uses-permission android:name="android.permission.USE_EXACT_ALARM" />',
  '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
];
const missing = permissions.filter((p) => !xml.includes(p.match(/android:name="([^"]+)"/)[1]));
if (missing.length) {
  xml = xml.replace('</manifest>', `\n    ${missing.join('\n    ')}\n</manifest>`);
  changed = true;
}

// Descarga automática del módulo del escáner de Google al instalar la app
if (!xml.includes('com.google.mlkit.vision.DEPENDENCIES')) {
  xml = xml.replace(
    '</application>',
    '    <meta-data android:name="com.google.mlkit.vision.DEPENDENCIES" android:value="barcode_ui" />\n    </application>'
  );
  changed = true;
}

if (changed) {
  fs.writeFileSync(file, xml);
  console.log('AndroidManifest.xml actualizado (GPS, alarmas y escáner).');
} else {
  console.log('El manifiesto ya estaba actualizado.');
}
