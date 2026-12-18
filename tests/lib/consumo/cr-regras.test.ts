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
  ['GEINE ELETRICA 16 METROS', 1, null],
  ['PTA HAUOLOTT 20 METROS', 2, 111],
  ['PLATAFORMA GENIE 16M', 1, null],
  ['PLATAFORMA ELEVATORIA', 5, null],
  ['PTA', 5, null],
  ['GERAL PTAs', 5, null],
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
  it('plataforma 16m elétrica é dúvida (CR 108 sem máquinas)', () => {
    const r = sugerirCr('PLATAFORMA GENIE 16M', 1);
    expect('duvida' in r && r.duvida).toBe('plataforma 16m elétrica: CR 108 não tem máquinas no Tecnicon; confirmar');
  });

  it.each(casos)('%s (grupo %i) → %s', (nome, grupo, esperado) => {
    const r = sugerirCr(nome, grupo);
    if (esperado == null) { expect(r.cr).toBeNull(); expect('duvida' in r && r.duvida).toBeTruthy(); }
    else expect(r.cr).toBe(esperado);
  });

  it('todas as máquinas do ref.json: CR válido ou dúvida; plataforma nunca cai em 95/119/122', () => {
    for (const [cod, nome, abrev, grupo] of lerRef().maquinas) {
      const r = sugerirCr(nome, grupo);
      if (r.cr != null) expect(crValidoParaOS(r.cr), `${cod} ${nome}`).toBe(true);
      const plataforma = /^PTA/.test(abrev) || /PTA|PLATAFORMA|ARTIC|TESOURA/.test(nome.toUpperCase());
      if (plataforma && r.cr != null) expect([95, 119, 122], `${cod} ${nome}`).not.toContain(r.cr);
    }
  });
});
