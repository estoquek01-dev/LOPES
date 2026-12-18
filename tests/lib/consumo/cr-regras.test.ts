import { describe, it, expect } from 'vitest';
import { sugerirCr, crValidoParaOS } from '@/lib/consumo/cr-regras';
import { lerRef } from '../../../prisma/seed-lib';

const casos: [string, number, number | null][] = [
  ['PTA002 - TESOURA ELETRICA 8M', 5, 107],
  ['PTA001 - ARTIC 16M DIESEL', 5, 109],
  ['PTA025 - ARTIC 18M DIESEL', 5, 110],
  ['PTA009 - ARTIC 20M DIESEL', 5, 111],
  ['PTA055 - ARTIC 26M DIESEL', 5, 112],
  ['PTA020 - ARTIC 20M ELETRICA', 5, 125],
  ['PTA004 - ARTIC 15M ELETRICA', 5, 126],
  ['PTA049 - ARTIC 15M ELÉTRICA', 5, 126],
  ['GEINE ELETRICA 16 METROS', 1, 126],
  ['PTA HAUOLOTT 20 METROS', 2, 111],
  ['PLATAFORMA GENIE 16M', 1, 126],
  ['PLATAFORMA ART. GENIE 16M', 1, 126],
  ['PLATAFORMA ELEVATORIA', 5, 95],
  ['PLATAFORMA', 5, 95],
  ['PTA', 5, 95],
  ['PTA011', 5, 95],
  ['GERAL PTAs', 5, 95],
  ['COMPACTADOR DE SOLO SP65', 2, 115],
  ['PLACA VIBRATÓRIA KAWASHIMA', 2, 115],
  ['ROMPEDOR 5 KG DEWALT', 1, 117],
  ['PERFURADOR DE SOLO CSM', 2, 117],
  ['BALANCIM', 4, 118],
  ['BETONEIRA 400L', 2, 121],
  ['MOTOSERRA BATERIA', 3, 123],
  ['ROÇADEIRA BAT', 3, 123],
  ['VIBRADOR CONCRETO 2400W VIBROM', 1, 124],
  ['CORTADORA DE PISO MANUAL ELÉTR', 2, 122],
  ['GERADOR 8KVA', 2, 119],
  ['MOTOR VIBRADOR BUFFALO', 2, 119],
  ['ENCERADEIRA', 1, 122],
  ['LAVAJATO STANLEY', 5, 122],
  ['CORTADORA VIBROMAK', 4, 119],
  ['LAVAJATO A COMBUSTAO', 2, 119],
  ['CONTAINER MARITIMO DC 20 PES', 4, 114],
  ['ESCADA 10 METROS', 4, 95],
  ['DIAGONAL ANDAIME', 4, 113],
];

describe('sugerirCr', () => {
  it('plataforma 16m elétrica e plataforma genérica citam a decisão do usuário', () => {
    const a = sugerirCr('PLATAFORMA GENIE 16M', 1);
    expect(a.cr).toBe(126);
    expect('regra' in a && a.regra).toContain('decisão do usuário (18/12/2026)');
    const b = sugerirCr('PLATAFORMA ELEVATORIA', 5);
    expect('regra' in b && b.regra).toBe('plataforma genérica: CR 95 (decisão do usuário)');
  });

  it.each(casos)('%s (grupo %i) → %s', (nome, grupo, esperado) => {
    const r = sugerirCr(nome, grupo);
    expect(r.cr).toBe(esperado);
  });

  it('todas as máquinas do ref.json: nenhuma dúvida, todas com CR válido; plataforma com tamanho nunca cai em 119/122', () => {
    for (const [cod, nome, abrev, grupo] of lerRef().maquinas) {
      const r = sugerirCr(nome, grupo);
      expect(r.cr, `${cod} ${nome}`).not.toBeNull();
      if (r.cr != null) expect(crValidoParaOS(r.cr), `${cod} ${nome}`).toBe(true);
      const plataforma = /^PTA/.test(abrev) || /PTA|PLATAFORMA|ARTIC|TESOURA/.test(nome.toUpperCase());
      const generica = 'regra' in r && r.regra.startsWith('plataforma genérica');
      if (plataforma && !generica && r.cr != null) expect([95, 119, 122], `${cod} ${nome}`).not.toContain(r.cr);
    }
  });
});
