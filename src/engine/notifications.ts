import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { MedicationSchedule, UserProfile } from '../types/domain';

const isNative = () => Capacitor.isNativePlatform();

const REST_ID = 1001;
const WEIGH_ID = 2001;
const HYPO_ID = 2002;
const BACKUP_ID = 2003;
const MED_BASE = 3000;

let webRestTimer: number | null = null;

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    if (isNative()) {
      const cur = await LocalNotifications.checkPermissions();
      if (cur.display === 'granted') return true;
      return (await LocalNotifications.requestPermissions()).display === 'granted';
    }
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Aviso de fin de descanso, aunque la pantalla esté apagada (Android). En PC/web solo si la ventana está oculta. */
export async function scheduleRestNotification(seconds: number): Promise<void> {
  try {
    if (isNative()) {
      if (!(await ensureNotificationPermission())) return;
      await LocalNotifications.cancel({ notifications: [{ id: REST_ID }] });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: REST_ID,
            title: 'Descanso terminado',
            body: 'Listo para la siguiente serie.',
            schedule: { at: new Date(Date.now() + seconds * 1000), allowWhileIdle: true },
          },
        ],
      });
      return;
    }
    if (webRestTimer !== null) window.clearTimeout(webRestTimer);
    webRestTimer = window.setTimeout(() => {
      if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('Descanso terminado', { body: 'Listo para la siguiente serie.' });
      }
    }, seconds * 1000);
  } catch {
    // las notificaciones son un extra: nunca deben romper el entrenamiento
  }
}

export async function cancelRestNotification(): Promise<void> {
  try {
    if (webRestTimer !== null) {
      window.clearTimeout(webRestTimer);
      webRestTimer = null;
    }
    if (isNative()) await LocalNotifications.cancel({ notifications: [{ id: REST_ID }] });
  } catch {
    // nada
  }
}

const parseTime = (t: string): { hour: number; minute: number } => {
  const [h, m] = t.split(':').map(Number);
  return { hour: Number.isFinite(h) ? h : 8, minute: Number.isFinite(m) ? m : 0 };
};

/**
 * Reprograma los recordatorios diarios según los ajustes. Solo Android (en PC/web no hay
 * programación en segundo plano). Devuelve false si no se pudo (p. ej. sin permiso).
 */
export async function syncReminders(profile: UserProfile, medications: MedicationSchedule[]): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const r = profile.reminders;
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id >= 2000);
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    if (!r) return true;

    const jobs: { id: number; title: string; body: string; hour: number; minute: number; weekday?: number }[] = [];
    if (r.weighIn.enabled) {
      jobs.push({ id: WEIGH_ID, title: 'Hora de pesarte', body: 'Un registro al día mantiene la tendencia limpia.', ...parseTime(r.weighIn.time) });
    }
    if (r.hypopressive.enabled) {
      jobs.push({ id: HYPO_ID, title: 'Hipopresivos', body: '10 minutos de respiración y apnea guiada.', ...parseTime(r.hypopressive.time) });
    }
    if (r.backup.enabled) {
      jobs.push({ id: BACKUP_ID, title: 'Respalda tus datos', body: 'Exporta un respaldo para no perder tu progreso.', hour: 10, minute: 0, weekday: 1 });
    }
    if (r.medications.enabled) {
      medications
        .filter((m) => m.active)
        .slice(0, 20)
        .forEach((m, i) =>
          jobs.push({ id: MED_BASE + i, title: `Medicamento: ${m.name}`, body: 'Recordatorio de tu horario.', ...parseTime(m.timeLocal) })
        );
    }
    if (jobs.length === 0) return true;
    if (!(await ensureNotificationPermission())) return false;

    await LocalNotifications.schedule({
      notifications: jobs.map((j) => ({
        id: j.id,
        title: j.title,
        body: j.body,
        schedule: {
          on: j.weekday ? { weekday: j.weekday, hour: j.hour, minute: j.minute } : { hour: j.hour, minute: j.minute },
          allowWhileIdle: true,
        },
      })),
    });
    return true;
  } catch {
    return false;
  }
}
