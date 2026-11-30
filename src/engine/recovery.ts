import { FoodLog, MedicationSchedule } from '../types/domain';

export interface CaffeineCutoffs {
  coffeeCutoffTime: string; // ~107 mg (8.8 h antes)
  preWorkoutCutoffTime: string; // ~217.5 mg (13.2 h antes)
  highDoseCutoffTime: string; // 400 mg (12.0 h antes)
}

function subtractHoursFromTime(hhmm: string, hoursToSubtract: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const totalMinutes = Number(hStr) * 60 + Number(mStr);
  const subMinutes = Math.round(hoursToSubtract * 60);
  const wrapped = (((totalMinutes - subMinutes) % 1440) + 1440) % 1440;
  const outH = Math.floor(wrapped / 60)
    .toString()
    .padStart(2, '0');
  const outM = (wrapped % 60).toString().padStart(2, '0');
  return `${outH}:${outM}`;
}

export function calculateCaffeineCutoffs(targetSleepTime: string): CaffeineCutoffs {
  return {
    coffeeCutoffTime: subtractHoursFromTime(targetSleepTime, 8.8),
    preWorkoutCutoffTime: subtractHoursFromTime(targetSleepTime, 13.2),
    highDoseCutoffTime: subtractHoursFromTime(targetSleepTime, 12.0),
  };
}

export interface FiberMedicationConflict {
  medicationName: string;
  requiredGapHours: number;
  actualGapHours: number;
  message: string;
}

/** Distancia mínima entre dos horas del día, considerando el cruce de medianoche (23:30 vs 00:30 = 1 h). */
function circularGapMinutes(a: number, b: number): number {
  const diff = Math.abs(a - b) % 1440;
  return Math.min(diff, 1440 - diff);
}

export function checkFiberMedicationConflicts(
  todayFoodLogs: FoodLog[],
  medications: MedicationSchedule[]
): FiberMedicationConflict[] {
  // Solo la fibra soluble en suplemento (psyllium) interfiere con la absorción.
  // Antes también se marcaba cualquier comida con >= 6 g de fibra, lo que daba falsas alarmas.
  const fiberLogs = todayFoodLogs.filter((l) => !l.isDeleted && l.isSolubleFiberSupplement);
  if (fiberLogs.length === 0) return [];

  const conflicts: FiberMedicationConflict[] = [];

  for (const med of medications.filter((m) => m.active)) {
    const [mh, mm] = med.timeLocal.split(':').map(Number);
    if (Number.isNaN(mh) || Number.isNaN(mm)) continue;
    const medMinutes = mh * 60 + mm;

    const requiredHours =
      med.interactionClass === 'levothyroxine_4h'
        ? 4
        : med.interactionClass === 'digoxin_aspirin_nitro_3h'
        ? 3
        : 2;

    // Un solo aviso por fármaco: el registro de fibra más cercano a su horario.
    let closestHours = Infinity;
    for (const fLog of fiberLogs) {
      const fDate = new Date(fLog.loggedAtUtc);
      const fMinutes = fDate.getHours() * 60 + fDate.getMinutes();
      closestHours = Math.min(closestHours, circularGapMinutes(fMinutes, medMinutes) / 60);
    }

    if (closestHours < requiredHours) {
      const extra =
        med.interactionClass === 'levothyroxine_4h'
          ? ' La levotiroxina se toma en ayunas, 30–60 min antes del desayuno o café.'
          : '';
      conflicts.push({
        medicationName: med.name,
        requiredGapHours: requiredHours,
        actualGapHours: Number(closestHours.toFixed(1)),
        message: `Solo hay ${closestHours.toFixed(1)} h entre ${med.name} (${med.timeLocal}) y la fibra soluble; se recomienda >= ${requiredHours} h y >= 240 mL de agua.${extra} Confirma tu pauta con tu médico o farmacéutico.`,
      });
    }
  }

  return conflicts;
}
