import { describe, it, expect } from 'vitest';
import { hojeSP, agoraSP, antes18, conferenciaAberta } from '@/lib/time';

const sp = (hhmm: string, dia = '2026-12-17') => new Date(`${dia}T${hhmm}:00-03:00`);

describe('time (America/Sao_Paulo)', () => {
  it('dia de negócio é a data local de SP', () => {
    expect(hojeSP(new Date('2026-12-18T02:30:00Z'))).toBe('2026-12-17');
    expect(hojeSP(new Date('2026-12-18T03:00:00Z'))).toBe('2026-12-18');
  });
  it('agoraSP devolve hora e minuto locais', () => {
    expect(agoraSP(sp('18:10'))).toEqual({ dia: '2026-12-17', h: 18, m: 10, diaSemana: 4 });
  });
  it('alterações só até 17h59', () => {
    expect(antes18(sp('17:59'))).toBe(true);
    expect(antes18(sp('18:00'))).toBe(false);
  });
  it('conferência abre às 18h10, ou antes com liberarAgora/confLivre', () => {
    expect(conferenciaAberta(sp('18:09'))).toBe(false);
    expect(conferenciaAberta(sp('18:10'))).toBe(true);
    expect(conferenciaAberta(sp('23:00'))).toBe(true);
    expect(conferenciaAberta(sp('10:00'), { liberarAgora: true })).toBe(true);
    expect(conferenciaAberta(sp('10:00'), { confLivre: true })).toBe(true);
    expect(conferenciaAberta(sp('10:00'), {})).toBe(false);
  });
});
