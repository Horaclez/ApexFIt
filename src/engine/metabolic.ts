import { MET_COMPENDIUM_2024 } from '../db/seeds';
import { BodyMetricLog, FoodLog, UserProfile } from '../types/domain';

export interface MetabolicSummary {
  ageYears: number;
  bmi: number;
  formulaUsed: 'Katch-McArdle' | 'Mifflin-St Jeor (Ajustado IMC)' | 'Mifflin-St Jeor';
  bmrKcal: number;
  baselineTdeeKcal: number;
  sessionNetMetKcal: number;
  doubleCountBlocked: boolean;
  totalTdeeKcal: number;
  targetKcal: number;
  dailyDeltaKcal: number;
  safetyAlert: string | null;
  macrosTarget: {
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  adaptiveTdeeKcal: number | null;
}

export function calculateAgeYears(birthDate: string, referenceDate = new Date()): number {
  const birth = new Date(birthDate);
  let age = referenceDate.getFullYear() - birth.getFullYear();
  const m = referenceDate.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && referenceDate.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(15, age);
}

export function calculateBmr(profile: UserProfile, weightKg: number): {
  bmrKcal: number;
  formulaUsed: MetabolicSummary['formulaUsed'];
  bmi: number;
  ageYears: number;
} {
  const ageYears = calculateAgeYears(profile.birthDate);
  const heightM = profile.heightCm / 100;
  const bmi = weightKg / (heightM * heightM);

  if (profile.bodyFatPct && profile.bodyFatPct > 3 && profile.bodyFatPct < 65) {
    const lbm = weightKg * (1 - profile.bodyFatPct / 100);
    const bmr = 370 + 21.6 * lbm;
    return { bmrKcal: Math.round(bmr), formulaUsed: 'Katch-McArdle', bmi, ageYears };
  }

  let effectiveWeight = weightKg;
  let formulaUsed: MetabolicSummary['formulaUsed'] = 'Mifflin-St Jeor';

  if (bmi >= 30) {
    const idealBmi = 24.9;
    const idealKg = idealBmi * heightM * heightM;
    effectiveWeight = 0.25 * (weightKg - idealKg) + idealKg;
    formulaUsed = 'Mifflin-St Jeor (Ajustado IMC)';
  }

  const sexOffset = profile.sex === 'male' ? 5 : -161;
  let bmr = 10 * effectiveWeight + 6.25 * profile.heightCm - 5 * ageYears + sexOffset;

  if (ageYears >= 65) {
    bmr *= 0.925; // Reducción fisiológica 7.5% (rango 5%-10%)
  }

  return { bmrKcal: Math.round(bmr), formulaUsed, bmi, ageYears };
}

/** Gasto neto (MET - 1) para un MET ya conocido. Aplica el ajuste MET60+ (-15%). */
export function netKcalFromMet(
  met: number,
  weightKg: number,
  durationMinutes: number,
  ageYears: number
): number {
  const adjusted = ageYears >= 60 ? met * 0.85 : met;
  const netMet = Math.max(0.5, adjusted - 1);
  return Math.round(netMet * weightKg * (durationMinutes / 60));
}

export function metValueForCode(metCode: string): number {
  return (MET_COMPENDIUM_2024[metCode] ?? MET_COMPENDIUM_2024['02054']).metValue;
}

export function calculateSessionNetMetKcal(
  metCode: string,
  weightKg: number,
  durationMinutes: number,
  ageYears: number
): number {
  return netKcalFromMet(metValueForCode(metCode), weightKg, durationMinutes, ageYears);
}

export function computeEwmaSeries(logs: BodyMetricLog[], alpha = 0.1): BodyMetricLog[] {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return [];

  let prevTrend = sorted[0].weightKg;
  return sorted.map((entry, idx) => {
    const trend = idx === 0 ? entry.weightKg : alpha * entry.weightKg + (1 - alpha) * prevTrend;
    prevTrend = trend;
    return {
      ...entry,
      ewmaTrendKg: Number(trend.toFixed(2)),
    };
  });
}

export function estimateAdaptiveTdee(
  metrics: BodyMetricLog[],
  foodLogs: FoodLog[]
): number | null {
  const smoothed = computeEwmaSeries(metrics);
  if (smoothed.length < 7) return null;

  const recent7 = smoothed.slice(-7);
  const first = recent7[0];
  const last = recent7[recent7.length - 1];

  const daysSpan = Math.max(
    1,
    (new Date(last.date).getTime() - new Date(first.date).getTime()) / (1000 * 60 * 60 * 24)
  );
  if (daysSpan < 5) return null;

  const dateSet = new Set(recent7.map((m) => m.date));
  const dailyKcalMap = new Map<string, number>();
  for (const log of foodLogs) {
    if (!log.isDeleted && dateSet.has(log.date)) {
      dailyKcalMap.set(log.date, (dailyKcalMap.get(log.date) ?? 0) + log.kcal);
    }
  }

  // Un día con menos de 800 kcal registradas casi siempre es un registro incompleto: no se usa.
  const completeDays = Array.from(dailyKcalMap.values()).filter((kcal) => kcal >= 800);
  if (completeDays.length < 4) return null;

  const avgIntake = completeDays.reduce((acc, v) => acc + v, 0) / completeDays.length;
  const weightDeltaKg = last.ewmaTrendKg - first.ewmaTrendKg;
  const dailyEnergyImbalance = (weightDeltaKg * 7700) / daysSpan;

  const estimatedExpenditure = Math.round(avgIntake - dailyEnergyImbalance);
  if (estimatedExpenditure < 1100 || estimatedExpenditure > 5500) return null;
  return estimatedExpenditure;
}

export function buildMetabolicSummary(
  profile: UserProfile,
  currentWeightKg: number,
  todaySessionNetKcal: number,
  adaptiveTdeeKcal: number | null
): MetabolicSummary {
  const { bmrKcal, formulaUsed, bmi, ageYears } = calculateBmr(profile, currentWeightKg);
  const baselineTdeeKcal = Math.round(bmrKcal * profile.palFactor);

  // Regla Anti-Doble Conteo: bloquear suma MET adicional si PAL >= 1.725
  const doubleCountBlocked = profile.palFactor >= 1.725;
  const effectiveSessionKcal = doubleCountBlocked ? 0 : todaySessionNetKcal;

  const totalTdeeKcal = adaptiveTdeeKcal
    ? adaptiveTdeeKcal
    : baselineTdeeKcal + effectiveSessionKcal;

  const dailyDeltaKcal = Math.round((7700 * profile.weeklyPaceKg) / 7);
  const targetKcal = Math.max(1200, totalTdeeKcal + dailyDeltaKcal);

  const deficitKcal = totalTdeeKcal - targetKcal;
  let safetyAlert: string | null = null;
  if (deficitKcal > totalTdeeKcal * 0.35 || deficitKcal > 1000) {
    safetyAlert = `Aviso preventivo: el déficit (${deficitKcal} kcal/día) supera el umbral seguro del 35% del gasto o 1.000 kcal/día. Considera moderar el ritmo semanal.`;
  }

  // Prioridad proteica: 1.6 - 2.2 g/kg/día (>= 1.2 g/kg en > 50 años)
  const proteinPerKg =
    profile.goalType === 'fat_loss' || profile.goalType === 'recomp'
      ? 2.0
      : ageYears > 50
      ? 1.6
      : 1.8;

  const proteinG = Math.round(currentWeightKg * proteinPerKg);
  const proteinKcal = proteinG * 4;

  const fatShare = profile.goalType === 'fat_loss' ? 0.28 : 0.25;
  const fatG = Math.max(40, Math.round((targetKcal * fatShare) / 9));
  const fatKcal = fatG * 9;

  const remainingCarbsKcal = Math.max(200, targetKcal - proteinKcal - fatKcal);
  const carbsG = Math.round(remainingCarbsKcal / 4);

  return {
    ageYears,
    bmi: Number(bmi.toFixed(1)),
    formulaUsed,
    bmrKcal,
    baselineTdeeKcal,
    sessionNetMetKcal: effectiveSessionKcal,
    doubleCountBlocked,
    totalTdeeKcal,
    targetKcal,
    dailyDeltaKcal,
    safetyAlert,
    macrosTarget: {
      proteinG,
      carbsG,
      fatG,
    },
    adaptiveTdeeKcal,
  };
}