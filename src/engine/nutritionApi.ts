import { FoodItem } from '../types/domain';

const TIMEOUT_MS = 9000;

async function fetchJson(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

const SOLUBLE_FIBER_REGEX = /psyllium|psilio|plantago|cascara de psyllium/i;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export async function fetchOpenFoodFactsByBarcode(barcode: string): Promise<FoodItem | null> {
  if (!navigator.onLine) return null;

  const json = (await fetchJson(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`
  )) as { status?: number; product?: Record<string, unknown> } | null;
  if (!json || json.status !== 1 || !json.product) return null;

  const p = json.product;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;

  // Algunos productos solo traen kJ: se convierte a kcal.
  const kcal =
    num(n['energy-kcal_100g']) || (n['energy_100g'] ? Math.round(num(n['energy_100g']) / 4.184) : 0);
  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);
  const fiber = num(n['fiber_100g']);

  if (kcal === 0 && protein === 0 && carbs === 0 && fat === 0) return null;

  const name = String(p.product_name_es || p.product_name || `Producto ${barcode}`);

  return {
    id: `off-${barcode}`,
    barcode,
    name,
    source: 'OFF',
    kcalPer100g: Math.round(kcal),
    proteinPer100g: Number(protein.toFixed(1)),
    carbsPer100g: Number(carbs.toFixed(1)),
    fatPer100g: Number(fat.toFixed(1)),
    fiberPer100g: Number(fiber.toFixed(1)),
    isSolubleFiberSupplement: SOLUBLE_FIBER_REGEX.test(name),
    chileWarningSeals: [],
    isDeleted: false,
    updatedAt: new Date().toISOString(),
  };
}

export async function searchUsdaFoods(query: string, apiKey = 'DEMO_KEY'): Promise<FoodItem[]> {
  if (!navigator.onLine || query.trim().length < 2) return [];

  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(
    apiKey || 'DEMO_KEY'
  )}&query=${encodeURIComponent(query)}&pageSize=8&dataType=Foundation,SR%20Legacy`;
  const data = (await fetchJson(url)) as { foods?: Record<string, unknown>[] } | null;
  const foods = Array.isArray(data?.foods) ? (data?.foods as Record<string, unknown>[]) : [];

  return foods.map((f) => {
    const nutrients = Array.isArray(f.foodNutrients) ? (f.foodNutrients as Record<string, unknown>[]) : [];
    const getVal = (...numbers: string[]) => {
      for (const target of numbers) {
        const found = nutrients.find((item) => String(item.nutrientNumber) === target);
        if (found && num(found.value) > 0) return num(found.value);
      }
      return 0;
    };
    const name = String(f.description ?? 'Alimento USDA');
    return {
      id: `usda-${f.fdcId}`,
      name,
      source: 'USDA' as const,
      // 208 = energía; los alimentos "Foundation" suelen traer 957/958 (Atwater)
      kcalPer100g: Math.round(getVal('208', '957', '958')),
      proteinPer100g: Number(getVal('203').toFixed(1)),
      carbsPer100g: Number(getVal('205').toFixed(1)),
      fatPer100g: Number(getVal('204').toFixed(1)),
      fiberPer100g: Number(getVal('291').toFixed(1)),
      isSolubleFiberSupplement: SOLUBLE_FIBER_REGEX.test(name),
      chileWarningSeals: [],
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    };
  });
}
