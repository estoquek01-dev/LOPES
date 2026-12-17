import { describe, it, expect } from 'vitest';
import { brl, qf, curto, pct, dataBR, hora, rotuloMes } from '@/lib/format';

const nb = (s: string) => s.replace(/\u00a0/g, ' ');

describe('format', () => {
  it('moeda', () => {
    expect(nb(brl(1234.56))).toBe('R$ 1.234,56');
    expect(nb(brl(0))).toBe('R$ 0,00');
    expect(nb(brl(-50))).toBe('-R$ 50,00');
  });
  it('formato curto dos eixos', () => {
    expect(curto(1200000)).toBe('R$ 1,2 mi');
    expect(curto(650000)).toBe('R$ 650 mil');
    expect(curto(800)).toBe('R$ 800');
    expect(curto(-1500)).toBe('-R$ 2 mil');
  });
  it('quantidade até 3 casas sem zeros', () => {
    expect(qf(1.5)).toBe('1,5');
    expect(qf(2)).toBe('2');
    expect(qf(1018)).toBe('1.018');
    expect(qf(0.1234)).toBe('0,123');
  });
  it('percentual com 1 casa', () => {
    expect(pct(48.66)).toBe('48,7%');
    expect(pct(100)).toBe('100,0%');
  });
  it('datas no fuso de São Paulo', () => {
    expect(dataBR(new Date('2026-12-17T21:05:00Z'))).toBe('17/12 18:05');
    expect(hora('2026-12-17T21:05:00Z')).toBe('18:05');
    expect(rotuloMes('2026-12')).toBe('dez/2026');
  });
});
