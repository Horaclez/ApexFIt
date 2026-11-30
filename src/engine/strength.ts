import { GymProfile, SetLog } from '../types/domain';

export function calculateEstimated1Rm(weightKg: number, reps: number, rir: number): {
  epley: number;
  brzycki: number;
  average: number;
} {
  if (weightKg <= 0 || reps <= 0) {
    return { epley: 0, brzycki: 0, average: 0 };
  }
  const cappedRir = Math.max(0, Math.min(rir, 3));
  if (reps === 1 && cappedRir === 0) {
    return { epley: weightKg, brzycki: weightKg, average: weightKg };
  }

  const effectiveReps = Math.min(reps + cappedRir, 30);
  const epley = weightKg * (1 + effectiveReps / 30);
  const denominator = Math.max(1, 37 - effectiveReps);
  const brzycki = weightKg * (36 / denominator);
  const average = (epley + brzycki) / 2;

  return {
    epley: Number(epley.toFixed(1)),
    brzycki: Number(brzycki.toFixed(1)),
    average: Number(average.toFixed(1)),
  };
}

export function calculatePlateBreakdown(
  targetWeightKg: number,
  barWeightKg: number,
  availablePlatesKg: number[]
): {
  perSide: number[];
  achievableWeightKg: number;
  remainderKg: number;
} {
  if (targetWeightKg <= barWeightKg) {
    return { perSide: [], achievableWeightKg: barWeightKg, remainderKg: 0 };
  }

  const sortedPlates = [...availablePlatesKg].sort((a, b) => b - a);
  let remainingPerSide = (targetWeightKg - barWeightKg) / 2;
  const perSide: number[] = [];

  for (const plate of sortedPlates) {
    while (remainingPerSide >= plate - 0.001) {
      perSide.push(plate);
      remainingPerSide -= plate;
    }
  }

  const loadedPerSide = perSide.reduce((acc, p) => acc + p, 0);
  const achievableWeightKg = Number((barWeightKg + loadedPerSide * 2).toFixed(2));
  const remainderKg = Number((targetWeightKg - achievableWeightKg).toFixed(2));

  return { perSide, achievableWeightKg, remainderKg };
}

export function suggestNextProgression(
  lastSets: SetLog[],
  repMin: number,
  repMax: number,
  targetRir: number,
  gymProfile: GymProfile,
  isBarbell: boolean
): string {
  const workingSets = lastSets.filter((s) => s.completed && s.tag !== 'W');
  if (workingSets.length === 0) {
    return 'Completa tus series efectivas para activar la sugerencia automática.';
  }

  const allHitTopReps = workingSets.every((s) => s.reps >= repMax && s.rir >= targetRir);
  const minPlate =
    gymProfile.availablePlatesKg.length > 0
      ? Math.min(...gymProfile.availablePlatesKg) * 2
      : gymProfile.minMachineIncrementKg;

  const smallestStep = isBarbell ? minPlate : gymProfile.minMachineIncrementKg;
  const topWeight = Math.max(...workingSets.map((s) => s.weightKg));

  if (allHitTopReps) {
    const nextWeight = Number((topWeight + smallestStep).toFixed(2));
    return `Subir carga a ${nextWeight} kg (+${smallestStep} kg según equipo disponible) y reiniciar en ${repMin} reps.`;
  }

  return `Mantener ${topWeight} kg e intentar sumar +1 repetición por serie hacia ${repMax} reps (RIR ${targetRir}).`;
}