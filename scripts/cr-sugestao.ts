import { lerRef } from '../prisma/seed-lib';
import { sugerirCr } from '../src/lib/consumo/cr-regras';

// CSV em stdout (sem banco): cod;abrev;nome;grupo;cr;regra_ou_duvida
console.log('cod;abrev;nome;grupo;cr;regra_ou_duvida');
const porCr = new Map<string, number>();
const duvidas: string[] = [];
for (const [cod, nome, abrev, grupo] of lerRef().maquinas) {
  const s = sugerirCr(nome, grupo);
  const cr = s.cr == null ? '' : String(s.cr);
  console.log([cod, abrev, nome, grupo, cr, s.cr == null ? `DUVIDA: ${s.duvida}` : s.regra].join(';'));
  const k = cr || 'dúvida';
  porCr.set(k, (porCr.get(k) ?? 0) + 1);
  if (s.cr == null) duvidas.push(`${cod} ${nome}: ${s.duvida}`);
}
console.error('\nMáquinas por CR:');
for (const [k, n] of [...porCr].sort((a, b) => a[0].localeCompare(b[0], 'pt', { numeric: true }))) console.error(`  ${k}: ${n}`);
console.error(`\nDúvidas (${duvidas.length}):`);
for (const d of duvidas) console.error(`  ${d}`);
