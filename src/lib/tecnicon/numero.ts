/** Número pt-BR do Tecnicon: "1.018,000" → 1018; "-1.234,56" → -1234.56. */
export function numBR(s: string): number {
  const t = String(s).trim();
  if (!/^-?[\d.]+(,\d+)?$/.test(t)) throw new Error(`Número inválido: "${s}"`);
  return Number(t.replace(/\./g, '').replace(',', '.'));
}
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const r3 = (v: number) => Math.round(v * 1000) / 1000;
