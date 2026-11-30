import React, { useEffect, useState } from 'react';
import { Bell, Download, FileUp, Lock, Pill, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { db } from '../db/storage';
import { saveTextFile } from '../db/fileExport';
import {
  GoalType,
  MedInteractionClass,
  MedicationSchedule,
  UserProfile,
} from '../types/domain';
import { Reminders } from '../types/domain';
import { daysSinceBackup, markBackupDone } from '../utils/backup';
import { localDateISO, uuid } from '../utils/id';
import { clearPin, hasPin, setPin } from '../utils/pin';

const DEFAULT_REMINDERS: Reminders = {
  weighIn: { enabled: false, time: '08:00' },
  hypopressive: { enabled: false, time: '07:30' },
  medications: { enabled: false },
  backup: { enabled: true },
};

interface Props {
  profile: UserProfile;
  medications: MedicationSchedule[];
  onSaveProfile: (profile: UserProfile) => Promise<void>;
  onSaveMedication: (med: MedicationSchedule) => Promise<void>;
  onDeleteMedication: (med: MedicationSchedule) => Promise<void>;
  onReloadAll: () => Promise<void>;
}

const GOAL_LABEL: Record<GoalType, string> = {
  fat_loss: 'Bajar grasa',
  maintenance: 'Mantener',
  muscle_gain: 'Ganar músculo',
  recomp: 'Recomposición',
};

const inputCls = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white';

export const SettingsView: React.FC<Props> = ({
  profile,
  medications,
  onSaveProfile,
  onSaveMedication,
  onDeleteMedication,
  onReloadAll,
}) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [heightStr, setHeightStr] = useState(String(profile.heightCm));
  const [paceStr, setPaceStr] = useState(String(profile.weeklyPaceKg));
  const [bfStr, setBfStr] = useState(profile.bodyFatPct !== undefined ? String(profile.bodyFatPct) : '');
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  const [medName, setMedName] = useState('');
  const [medClass, setMedClass] = useState<MedInteractionClass>('levothyroxine_4h');
  const [medTime, setMedTime] = useState('07:00');
  const [importFileText, setImportFileText] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [pinSet, setPinSet] = useState(hasPin());
  const [pinA, setPinA] = useState('');
  const [pinB, setPinB] = useState('');
  const [lastBackupDays, setLastBackupDays] = useState(daysSinceBackup());
  const rem: Reminders = draft.reminders ?? DEFAULT_REMINDERS;
  const setRem = (patch: Partial<Reminders>) => setDraft((d) => ({ ...d, reminders: { ...(d.reminders ?? DEFAULT_REMINDERS), ...patch } }));

  // Si el perfil cambia desde afuera (p. ej. tras restaurar un respaldo), se actualiza el formulario
  useEffect(() => {
    setDraft(profile);
    setHeightStr(String(profile.heightCm));
    setPaceStr(String(profile.weeklyPaceKg));
    setBfStr(profile.bodyFatPct !== undefined ? String(profile.bodyFatPct) : '');
  }, [profile]);

  const say = (text: string, tone: 'ok' | 'warn' = 'ok') => setMessage({ text, tone });

  const handleSaveProfile = async () => {
    const height = Number(heightStr);
    const pace = Number(paceStr);
    const bf = bfStr.trim() === '' ? undefined : Number(bfStr);
    const birth = new Date(draft.birthDate);
    const ageYears = (Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000);

    if (!Number.isFinite(height) || height < 120 || height > 230) return say('La estatura debe estar entre 120 y 230 cm.', 'warn');
    if (!Number.isFinite(pace) || pace < -1.5 || pace > 1) return say('El ritmo semanal debe estar entre -1.5 y +1 kg.', 'warn');
    if (bf !== undefined && (!Number.isFinite(bf) || bf < 3 || bf > 65)) return say('El % de grasa debe estar entre 3 y 65 (o déjalo vacío).', 'warn');
    if (Number.isNaN(birth.getTime()) || ageYears < 15 || ageYears > 100) return say('Revisa la fecha de nacimiento (entre 15 y 100 años).', 'warn');

    await onSaveProfile({
      ...draft,
      name: draft.name.trim() || 'Atleta',
      heightCm: height,
      weeklyPaceKg: pace,
      bodyFatPct: bf,
      usdaApiKey: draft.usdaApiKey?.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });
    say('Perfil guardado.');
  };

  const dirty =
    JSON.stringify({ ...draft, heightCm: undefined, weeklyPaceKg: undefined, bodyFatPct: undefined, updatedAt: '' }) !==
      JSON.stringify({ ...profile, heightCm: undefined, weeklyPaceKg: undefined, bodyFatPct: undefined, updatedAt: '' }) ||
    heightStr !== String(profile.heightCm) ||
    paceStr !== String(profile.weeklyPaceKg) ||
    bfStr !== (profile.bodyFatPct !== undefined ? String(profile.bodyFatPct) : '');

  const stamp = localDateISO();

  const run = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err) {
      say(`${label}: ${err instanceof Error ? err.message : 'ocurrió un error.'}`, 'warn');
    }
  };

  const handleExportJson = () =>
    run('No se pudo exportar', async () => {
      await saveTextFile(await db.exportFullJson(), `apexfit-respaldo-${stamp}.json`, 'application/json');
      markBackupDone();
      setLastBackupDays(0);
      say('Respaldo generado.');
    });

  const handleExportCsv = () =>
    run('No se pudo exportar', async () => {
      await saveTextFile(await db.exportWorkoutsCsv(), `apexfit-entrenamientos-${stamp}.csv`, 'text/csv');
    });

  const handleExportOutdoorCsv = () =>
    run('No se pudo exportar', async () => {
      await saveTextFile(await db.exportOutdoorCsv(), `apexfit-actividades-${stamp}.csv`, 'text/csv');
    });

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFileText(await file.text());
    setImportFileName(file.name);
  };

  const handleImport = (mode: 'merge' | 'replace') =>
    run('No se pudo restaurar', async () => {
      if (!importFileText) return;
      if (
        mode === 'replace' &&
        !window.confirm('Esto reemplaza TODOS tus datos actuales por los del respaldo. ¿Continuar?')
      ) {
        return;
      }
      await db.importFullJson(importFileText, mode);
      await onReloadAll();
      setImportFileText(null);
      setImportFileName('');
      say('Respaldo restaurado correctamente.');
    });

  const activatePin = async () => {
    if (!/^\d{4}$/.test(pinA)) return say('El PIN debe tener exactamente 4 números.', 'warn');
    if (pinA !== pinB) return say('Los dos PIN no coinciden.', 'warn');
    await setPin(pinA);
    setPinSet(true);
    setPinA('');
    setPinB('');
    say('PIN activado. Se pedirá al abrir la app y tras un minuto en segundo plano.');
  };

  const handleAddMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    await onSaveMedication({
      id: uuid(),
      name: medName.trim(),
      interactionClass: medClass,
      timeLocal: medTime,
      active: true,
    });
    setMedName('');
  };

  const toggle = (patch: Partial<UserProfile>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleModule = (key: keyof UserProfile['optionalModules'], value: boolean) =>
    setDraft((d) => ({ ...d, optionalModules: { ...d.optionalModules, [key]: value } }));

  return (
    <div className="space-y-4 pb-24">
      {message && (
        <p
          className={`text-xs rounded-lg px-3 py-2 border ${
            message.tone === 'ok'
              ? 'text-emerald-300 bg-emerald-950/30 border-emerald-900/60'
              : 'text-amber-200 bg-amber-950/40 border-amber-800/60'
          }`}
        >
          {message.text}
        </p>
      )}

      {/* Perfil */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Perfil metabólico y preferencias</h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1 text-zinc-400">
            <span>Nombre</span>
            <input type="text" value={draft.name} onChange={(e) => toggle({ name: e.target.value })} className={inputCls} />
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Fecha de nacimiento</span>
            <input
              type="date"
              value={draft.birthDate}
              max={stamp}
              onChange={(e) => toggle({ birthDate: e.target.value })}
              className={inputCls}
            />
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Sexo biológico</span>
            <select value={draft.sex} onChange={(e) => toggle({ sex: e.target.value as UserProfile['sex'] })} className={inputCls}>
              <option value="male">Masculino</option>
              <option value="female">Femenino</option>
            </select>
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Estatura (cm)</span>
            <input type="number" inputMode="decimal" value={heightStr} onChange={(e) => setHeightStr(e.target.value)} className={inputCls} />
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Objetivo</span>
            <select value={draft.goalType} onChange={(e) => toggle({ goalType: e.target.value as GoalType })} className={inputCls}>
              {(Object.keys(GOAL_LABEL) as GoalType[]).map((g) => (
                <option key={g} value={g}>
                  {GOAL_LABEL[g]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Ritmo semanal (kg/sem; negativo = bajar)</span>
            <input type="number" inputMode="decimal" step="0.05" value={paceStr} onChange={(e) => setPaceStr(e.target.value)} className={inputCls} />
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Factor de actividad (PAL)</span>
            <select
              value={draft.palFactor}
              onChange={(e) => toggle({ palFactor: Number(e.target.value) as UserProfile['palFactor'] })}
              className={inputCls}
            >
              <option value={1.2}>1.2 - Sedentario</option>
              <option value={1.375}>1.375 - Ligero (1-3 días)</option>
              <option value={1.55}>1.55 - Moderado (3-5 días)</option>
              <option value={1.725}>1.725 - Muy activo (6-7 días)</option>
              <option value={1.9}>1.9 - Atleta / doble jornada</option>
            </select>
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>Hora objetivo de sueño</span>
            <input type="time" value={draft.targetSleepTime} onChange={(e) => toggle({ targetSleepTime: e.target.value })} className={inputCls} />
          </label>

          <label className="space-y-1 text-zinc-400">
            <span>% grasa (opcional, usa Katch-McArdle)</span>
            <input type="number" inputMode="decimal" step="0.5" placeholder="Ej. 18" value={bfStr} onChange={(e) => setBfStr(e.target.value)} className={inputCls} />
          </label>

          <label className="space-y-1 text-zinc-400 sm:col-span-3">
            <span>Clave gratuita de USDA FoodData (opcional; sin clave se comparte un límite diario muy bajo)</span>
            <input
              type="text"
              placeholder="DEMO_KEY"
              value={draft.usdaApiKey ?? ''}
              onChange={(e) => toggle({ usdaApiKey: e.target.value })}
              className={inputCls}
            />
          </label>
        </div>

        <div className="pt-2 space-y-2 border-t border-zinc-800 text-xs">
          <label className="flex items-center justify-between text-zinc-200">
            <span>Mostrar funciones sociales (oculto por defecto)</span>
            <input type="checkbox" checked={draft.socialEnabled} onChange={(e) => toggle({ socialEnabled: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between text-zinc-200">
            <span>Módulo ventana de corte de cafeína</span>
            <input type="checkbox" checked={draft.optionalModules.caffeineCutoff} onChange={(e) => toggleModule('caffeineCutoff', e.target.checked)} />
          </label>
          <label className="flex items-center justify-between text-zinc-200">
            <span>Módulo espaciado fibra soluble (psyllium) y medicamentos</span>
            <input type="checkbox" checked={draft.optionalModules.fiberMedicationSpacing} onChange={(e) => toggleModule('fiberMedicationSpacing', e.target.checked)} />
          </label>
          <label className="flex items-center justify-between text-zinc-200">
            <span>Temporizador guiado de hipopresivos</span>
            <input type="checkbox" checked={draft.optionalModules.hypopressiveTimer} onChange={(e) => toggleModule('hypopressiveTimer', e.target.checked)} />
          </label>
        </div>

        <button
          type="button"
          onClick={handleSaveProfile}
          className={`w-full sm:w-auto text-xs font-bold px-4 py-2.5 rounded-lg flex items-center justify-center gap-1.5 ${
            dirty ? 'bg-emerald-500 hover:bg-emerald-400 text-black' : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
          }`}
        >
          <Save className="w-4 h-4" />
          {dirty ? 'Guardar cambios' : 'Guardado'}
        </button>
      </div>

      {/* Recordatorios */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Bell className="w-4 h-4 text-amber-400" />
          Recordatorios
        </div>
        <p className="text-[11px] text-zinc-500">Funcionan en la app de Android (con permiso de notificaciones). Recuerda pulsar "Guardar cambios".</p>
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 text-zinc-200">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={rem.weighIn.enabled} onChange={(e) => setRem({ weighIn: { ...rem.weighIn, enabled: e.target.checked } })} />
              Pesarme cada día
            </label>
            <input type="time" value={rem.weighIn.time} onChange={(e) => setRem({ weighIn: { ...rem.weighIn, time: e.target.value } })} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-white" />
          </div>
          <div className="flex items-center justify-between gap-2 text-zinc-200">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={rem.hypopressive.enabled} onChange={(e) => setRem({ hypopressive: { ...rem.hypopressive, enabled: e.target.checked } })} />
              Hipopresivos
            </label>
            <input type="time" value={rem.hypopressive.time} onChange={(e) => setRem({ hypopressive: { ...rem.hypopressive, time: e.target.value } })} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-white" />
          </div>
          <label className="flex items-center gap-2 text-zinc-200">
            <input type="checkbox" checked={rem.medications.enabled} onChange={(e) => setRem({ medications: { enabled: e.target.checked } })} />
            Avisarme los horarios de mis medicamentos
          </label>
          <label className="flex items-center gap-2 text-zinc-200">
            <input type="checkbox" checked={rem.backup.enabled} onChange={(e) => setRem({ backup: { enabled: e.target.checked } })} />
            Respaldo semanal automático y recordatorio
          </label>
        </div>
      </div>

      {/* Medicación */}
      {profile.optionalModules.fiberMedicationSpacing && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Pill className="w-4 h-4 text-cyan-400" />
            Medicamentos diarios (alerta de espaciado con fibra)
          </div>
          <p className="text-[11px] text-zinc-500">
            Es un recordatorio educativo. Confirma siempre tus horarios con tu médico o farmacéutico.
          </p>

          <form onSubmit={handleAddMedication} className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              placeholder="Nombre del fármaco"
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white"
            />
            <select
              value={medClass}
              onChange={(e) => setMedClass(e.target.value as MedInteractionClass)}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white"
            >
              <option value="levothyroxine_4h">Levotiroxina (separación &ge; 4 h)</option>
              <option value="digoxin_aspirin_nitro_3h">Digoxina / Aspirina / Nitrofurantoína (&ge; 3 h)</option>
              <option value="general_2h">Fármaco oral general (&ge; 2 h)</option>
            </select>
            <input type="time" value={medTime} onChange={(e) => setMedTime(e.target.value)} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white" />
            <button type="submit" className="bg-cyan-500 text-black font-semibold px-3 py-2 rounded-lg flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Guardar
            </button>
          </form>

          {medications.length > 0 && (
            <div className="space-y-1 text-xs">
              {medications.map((m) => (
                <div key={m.id} className="bg-zinc-900 px-3 py-2 rounded flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-zinc-200 min-w-0">
                    <input type="checkbox" checked={m.active} onChange={(e) => onSaveMedication({ ...m, active: e.target.checked })} />
                    <span className={`truncate ${m.active ? '' : 'line-through text-zinc-500'}`}>{m.name}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-cyan-300">{m.timeLocal}</span>
                    <button type="button" aria-label="Eliminar medicamento" onClick={() => onDeleteMedication(m)} className="text-zinc-500 hover:text-zinc-200">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Seguridad */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Lock className="w-4 h-4 text-sky-400" />
          Bloqueo con PIN
        </div>
        <p className="text-[11px] text-zinc-500">Es un bloqueo de pantalla para que nadie abra la app. No cifra los datos guardados en el dispositivo.</p>
        {pinSet ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-emerald-300">PIN activado</span>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('¿Quitar el PIN?')) {
                  clearPin();
                  setPinSet(false);
                  say('PIN eliminado.');
                }
              }}
              className="text-xs bg-zinc-800 border border-zinc-700 text-zinc-200 px-3 py-2 rounded-lg"
            >
              Quitar PIN
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-2 text-xs">
            <label className="text-zinc-400">
              PIN (4 números)
              <input type="password" inputMode="numeric" maxLength={4} value={pinA} onChange={(e) => setPinA(e.target.value.replace(/\D/g, ''))} className="block w-24 mt-1 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white text-center tracking-widest" />
            </label>
            <label className="text-zinc-400">
              Repetir
              <input type="password" inputMode="numeric" maxLength={4} value={pinB} onChange={(e) => setPinB(e.target.value.replace(/\D/g, ''))} className="block w-24 mt-1 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white text-center tracking-widest" />
            </label>
            <button type="button" onClick={activatePin} className="bg-sky-500 text-black font-semibold px-3 py-2 rounded-lg">
              Activar
            </button>
          </div>
        )}
      </div>

      {/* Datos */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Tus datos son tuyos: respaldo y exportación
        </div>
        <p className="text-[11px] text-zinc-500">
          {lastBackupDays === null ? 'Aún no has hecho un respaldo.' : lastBackupDays === 0 ? 'Último respaldo: hoy.' : `Último respaldo: hace ${lastBackupDays} días.`}
          {' '}Guárdalo en Drive o envíalo a tu correo: si desinstalas la app, los datos locales se borran.
        </p>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportJson} className="bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold px-3.5 py-2.5 rounded-lg flex items-center gap-1.5">
            <Download className="w-4 h-4" />
            Respaldo completo (.json)
          </button>
          <button type="button" onClick={handleExportCsv} className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-3.5 py-2.5 rounded-lg border border-zinc-700 flex items-center gap-1.5">
            <Download className="w-4 h-4" />
            Entrenamientos (.csv)
          </button>
          <button type="button" onClick={handleExportOutdoorCsv} className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-3.5 py-2.5 rounded-lg border border-zinc-700 flex items-center gap-1.5">
            <Download className="w-4 h-4" />
            Caminatas y rutas (.csv)
          </button>
        </div>

        <div className="space-y-2 pt-2 border-t border-zinc-800">
          <label className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-sky-400 text-xs font-semibold px-3.5 py-2.5 rounded-lg border border-zinc-700 cursor-pointer">
            <FileUp className="w-4 h-4" />
            Elegir archivo de respaldo...
            <input type="file" accept="application/json,.json" onChange={handlePickFile} className="hidden" />
          </label>
          {importFileText && (
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">
                Archivo listo: <span className="text-zinc-200">{importFileName}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handleImport('merge')} className="bg-zinc-800 border border-zinc-700 text-emerald-300 text-xs font-semibold px-3 py-2 rounded-lg">
                  Restaurar combinando con lo actual
                </button>
                <button type="button" onClick={() => handleImport('replace')} className="bg-zinc-800 border border-zinc-700 text-amber-300 text-xs font-semibold px-3 py-2 rounded-lg">
                  Restaurar reemplazando todo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
