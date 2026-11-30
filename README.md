# ApexFit — app fitness offline (celular + PC)

Entrenamiento de fuerza, nutrición y metabolismo, y rutas al aire libre (caminar, trotar, bici).
Todo se guarda en tu dispositivo (IndexedDB), sin cuentas, sin anuncios y sin pagos.

## Cómo obtener el APK y el instalador de Windows

1. Crea un repositorio en GitHub y sube **todos** los archivos de esta carpeta.
   Verifica que se haya subido la carpeta oculta `.github/workflows` (si no aparece, usa GitHub Desktop o `git`).
2. Entra a la pestaña **Actions**. Los dos flujos se ejecutan solos al subir los archivos
   (o pulsa **Run workflow** en cada uno):
   - **Android APK** → al terminar, descarga `ApexFit-android-apk`.
   - **Windows instalador** → al terminar, descarga `ApexFit-windows-instalador`.
3. Tarda ~5–10 minutos cada uno. Los archivos quedan en la sección **Artifacts** del final de la ejecución.

### Instalar
- **Android:** copia el `.apk` al celular y ábrelo. Debes permitir "instalar apps desconocidas" para el navegador o el administrador de archivos. Es un APK de *depuración*: sirve para uso personal, pero no para subirlo a Play Store (eso requiere firmarlo con tu propia llave).
- **Windows:** ejecuta `ApexFit-Setup-x.x.x.exe`. Como no está firmado digitalmente, SmartScreen mostrará un aviso: pulsa **Más información → Ejecutar de todas formas**.

## Desarrollo local

```bash
npm install
npm run dev        # versión web en http://localhost:5173
npm test           # pruebas de la lógica (fórmulas, parser, rutas)
npm run build      # compila a /dist
npm run icons      # regenera todos los íconos desde scripts/make-icons.mjs
```

## Qué incluye
- **Entrenar:** sesión del día (texto rápido, discos, descansos con aviso aunque apagues la pantalla en Android, cambio por molestia articular) y **Rutinas**: 6 programas prearmados (cuerpo completo, torso/pierna, empuje/tracción/pierna, fuerza, casa, brazos), un generador según tus días y un editor completo para modificarlos.
- **Nutrición:** anillo de calorías y macros, medidas caseras, escáner de códigos de barras, favoritos, copiar el día anterior, totales por comida y resumen semanal sin culpa.
- **Aire libre:** circuito automático por tiempo, ruta manual, seguimiento GPS, intervalos trotar/caminar, desnivel, importar/exportar GPX y rutas favoritas.
- **Progreso:** resumen, **fuerza** (récords personales, curvas de 1RM, metas con proyección y aviso de estancamiento), **cuerpo** (medidas, fotos, agua, pasos y sueño) y menú con tus propias recetas y lista de compras.
- **Ajustes:** recordatorios, bloqueo con PIN, respaldo manual y semanal automático (Android).

## Estructura

```
src/types/domain.ts        modelos TypeScript
src/db/                    IndexedDB, semillas (ejercicios, alimentos, MET, programas) y exportación
src/engine/                lógica pura: metabolic, strength, shorthandParser, recovery, nutritionApi,
                           outdoor, routing, elevation, gpx, records, programs, nutritionSummary, notifications
src/components/            pantallas y componentes de interfaz
src/utils/                 ids y fechas, sonido, PIN y respaldos
src/App.tsx                navegación y estado
electron/main.cjs          ventana de escritorio (Windows)
capacitor.config.ts        configuración Android
.github/workflows/         compilación automática del APK y del .exe
scripts/                   íconos, parche de permisos Android y pruebas (npm test)
```

## Notas importantes
- **Mapas y rutas:** el circuito automático, el ajuste a calles y el desnivel usan servicios públicos gratuitos (OSRM de FOSSGIS, OpenStreetMap y Open-Meteo): requieren internet y tienen límites de uso razonable. Sin internet, el circuito se dibuja en línea recta como guía.
- **GPS:** funciona en el celular. En Windows no hay GPS fiable: ahí se usa para planificar. Con la pantalla apagada Android puede pausar el GPS, por eso la app la mantiene encendida mientras registras.
- **Escáner de códigos:** en Android usa el escáner de Google (se descarga solo la primera vez, puede tardar un minuto). En PC/web usa la cámara si el navegador lo soporta.
- **Recordatorios y respaldo automático:** solo en la app de Android. El respaldo automático queda en la carpeta propia de la app: si la desinstalas se borra; guarda también un respaldo manual en Drive.
- **PIN:** bloquea la pantalla, pero no cifra los datos del dispositivo.
- **Fotos de progreso:** se guardan solo en el dispositivo y no viajan en el respaldo JSON.
- **Calorías:** son estimaciones con MET aproximados (gasto neto = (MET − 1) × peso × horas). Los alimentos agregados a mano son aproximados: revisa el rotulado de tu producto.
- **Salud:** los módulos de cafeína y fibra/medicación son educativos; confirma tus pautas con tu médico o farmacéutico.
