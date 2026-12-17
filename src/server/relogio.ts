/** Hora atual do servidor. Em testes E2E (fora de produção) pode ser fixada com K3_RELOGIO_FIXO (ISO). */
export function agora(): Date {
  const fixo = process.env.K3_RELOGIO_FIXO;
  if (fixo && process.env.NODE_ENV !== 'production') return new Date(fixo);
  return new Date();
}
