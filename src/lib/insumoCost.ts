export type UnidadeCompra = 'kg' | 'g' | 'L' | 'ml' | 'un' | 'folha' | 'fatia' | 'porção';

export const UNIDADES_COMPRA_OPCOES: Array<{
  value: UnidadeCompra;
  label: string;
  recipeUnit: string;
  factor: number;
}> = [
  { value: 'kg', label: 'Quilo (kg → calcula em gramas g)', recipeUnit: 'g', factor: 1000 },
  { value: 'g', label: 'Grama (g)', recipeUnit: 'g', factor: 1 },
  { value: 'L', label: 'Litro (L → calcula em ml)', recipeUnit: 'ml', factor: 1000 },
  { value: 'ml', label: 'Mililitro (ml)', recipeUnit: 'ml', factor: 1 },
  { value: 'un', label: 'Unidade (un)', recipeUnit: 'un', factor: 1 },
  { value: 'folha', label: 'Folha (ex: alga nori)', recipeUnit: 'folha', factor: 1 },
  { value: 'fatia', label: 'Fatia', recipeUnit: 'fatia', factor: 1 },
  { value: 'porção', label: 'Porção', recipeUnit: 'porção', factor: 1 },
];

export interface InsumoCostCalcInput {
  valorPago: number;
  quantidadeEmbalagem: number;
  unidadeCompra: string;
  fatorAproveitamento?: number;
  numeroEmbalagens?: number;
}

export interface InsumoCostCalcResult {
  recipeUnit: string;
  factor: number;
  rawRecipeQtyPerPackage: number;
  usableRecipeQtyPerPackage: number;
  custoUnitario: number;
  quantidadeEstoqueGerada: number;
  fatorAproveitamento: number;
}

export function roundUnitCost4(val: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

export function calculateInsumoCost(input: InsumoCostCalcInput): InsumoCostCalcResult {
  const valorPago = Math.max(0, Number(input.valorPago) || 0);
  const qtdEmb = Math.max(0, Number(input.quantidadeEmbalagem) || 0);
  const aproveit = Math.max(1, Math.min(100, Number(input.fatorAproveitamento ?? 100) || 100));
  const numEmb = Math.max(0, Number(input.numeroEmbalagens ?? 1) || 0);

  const meta = UNIDADES_COMPRA_OPCOES.find((u) => u.value === input.unidadeCompra);
  const recipeUnit = meta ? meta.recipeUnit : input.unidadeCompra || 'un';
  const factor = meta ? meta.factor : 1;

  const rawRecipeQtyPerPackage = Math.round(qtdEmb * factor * 100) / 100;
  const usableRecipeQtyPerPackage = Math.round(rawRecipeQtyPerPackage * (aproveit / 100) * 100) / 100;
  const custoUnitario =
    valorPago > 0 && usableRecipeQtyPerPackage > 0
      ? roundUnitCost4(valorPago / usableRecipeQtyPerPackage)
      : 0;
  const quantidadeEstoqueGerada = Math.round(usableRecipeQtyPerPackage * numEmb * 100) / 100;

  return {
    recipeUnit,
    factor,
    rawRecipeQtyPerPackage,
    usableRecipeQtyPerPackage,
    custoUnitario,
    quantidadeEstoqueGerada,
    fatorAproveitamento: aproveit,
  };
}

export function formatUnitCostBR(val: number): string {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  const decimals = safe > 0 && safe < 0.1 ? 4 : safe > 0 && safe < 1 ? 3 : 2;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function todayDateBRInput(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
