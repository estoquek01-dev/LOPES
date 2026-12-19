export const TZ = 'America/Sao_Paulo';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
});
const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Data local (AAAA-MM-DD), hora, minuto e dia da semana (0=domingo) em São Paulo. */
export function agoraSP(now: Date = new Date()) {
  const p = fmt.formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { dia: `${g('year')}-${g('month')}-${g('day')}`, h: Number(g('hour')), m: Number(g('minute')), diaSemana: DIAS.indexOf(g('weekday')) };
}

export const hojeSP = (now: Date = new Date()) => agoraSP(now).dia;

/** Alterações/remoções permitidas até 17h59. */
export const antes18 = (now: Date = new Date()) => agoraSP(now).h < 18;

/** A conferência abre às 18h10; antes disso só com liberarAgora (do dia) ou confLivre (do usuário). */
export function conferenciaAberta(now: Date = new Date(), f: { liberarAgora?: boolean; confLivre?: boolean } = {}) {
  if (f.liberarAgora || f.confLivre) return true;
  const { h, m } = agoraSP(now);
  return h > 18 || (h === 18 && m >= 10);
}
