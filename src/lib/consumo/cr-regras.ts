/** Regras de CR por máquina (relatório de Centro de Resultado do Tecnicon). */

export function crValidoParaOS(cr: number) {
  return cr === 95 || (cr >= 107 && cr <= 126);
}

export type SugestaoCr = { cr: number; regra: string } | { cr: null; duvida: string };

const normaliza = (s: string) => s.toUpperCase().normalize('NFD').replace(/\p{M}/gu, '');

/** altura (m) + combustível → CR de plataforma articulada. */
const PLATAFORMA: Record<string, number> = {
  '16|DIESEL': 109, '18|DIESEL': 110, '20|DIESEL': 111,
  '26|DIESEL': 112, '20|ELETRICA': 125, '15|ELETRICA': 126,
};

const EH_PLATAFORMA = /\bPTA|PLATAFORMA|ARTIC|\bART\.|GENIE|GEINE|HAUOLOTT/;

const SIMPLES: { re: RegExp; cr: number; regra: string }[] = [
  { re: /ANDAIME/, cr: 113, regra: 'andaime' },
  { re: /CONTAINER/, cr: 114, regra: 'container' },
  { re: /COMPACTADOR|PLACA VIBRAT/, cr: 115, regra: 'compactador/placa vibratória' },
  { re: /ESCORA/, cr: 116, regra: 'escora' },
  { re: /PERFURADOR|PERFURATRIZ|ROMPEDOR|MARTELETE/, cr: 117, regra: 'perfurador/rompedor' },
  { re: /BALANCIM/, cr: 118, regra: 'balancim' },
  { re: /BANHEIRO/, cr: 120, regra: 'banheiro' },
  { re: /BETONEIRA/, cr: 121, regra: 'betoneira' },
  { re: /MOTOSERRA|MOTOPODA|ROCADEIRA/, cr: 123, regra: 'motosserra/roçadeira' },
  { re: /VIBRADOR (DE )?CONCRETO/, cr: 124, regra: 'vibrador de concreto' },
  { re: /ELETR/, cr: 122, regra: 'elétrica (pelo nome)' },
];

export function sugerirCr(nome: string, grupo: number): SugestaoCr {
  const n = normaliza(nome);
  if (/TESOURA/.test(n)) return { cr: 107, regra: 'tesoura' };

  if (EH_PLATAFORMA.test(n)) {
    const alt = n.match(/(\d+)\s*(M\b|METROS)/);
    if (!alt) return { cr: null, duvida: 'plataforma sem tamanho/combustível' };
    const comb = /DIESEL/.test(n) ? 'DIESEL' : /ELETR/.test(n) ? 'ELETRICA' : grupo === 1 ? 'ELETRICA' : grupo === 2 ? 'DIESEL' : null;
    if (!comb) return { cr: null, duvida: `plataforma ${alt[1]}m sem combustível` };
    if (alt[1] === '16' && comb === 'ELETRICA') return { cr: null, duvida: 'plataforma 16m elétrica: CR 108 não tem máquinas no Tecnicon; confirmar' };
    const cr = PLATAFORMA[`${alt[1]}|${comb}`];
    if (!cr) return { cr: null, duvida: `plataforma ${alt[1]}m ${comb.toLowerCase()} fora da tabela de CR` };
    return { cr, regra: `plataforma articulada ${alt[1]}m ${comb.toLowerCase()}` };
  }

  for (const r of SIMPLES) if (r.re.test(n)) return { cr: r.cr, regra: r.regra };
  if (/LAVAJATO/.test(n) && !/COMBUST/.test(n)) return { cr: 122, regra: 'lavajato (elétrico)' };
  if (/CORTADORA/.test(n) && !/ELETR/.test(n)) return { cr: 119, regra: 'cortadora (combustão)' };
  if (grupo === 2) return { cr: 119, regra: 'grupo combustão' };
  if (grupo === 1) return { cr: 122, regra: 'grupo elétricas' };
  return { cr: 95, regra: 'demais (95)' };
}
