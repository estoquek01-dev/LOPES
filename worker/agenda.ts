/** Horários das rotinas (SPEC §8), America/Sao_Paulo, segunda a sexta. */
export const AGENDA = [
  { rotina: 'estoque', cron: '30 6,11,14,17 * * 1-5', descricao: 'Verificar estoque de peças' },
  { rotina: 'lancar', cron: '0 7,12,15,18 * * 1-5', descricao: 'Lançar fila' },
  { rotina: 'fechar', cron: '47 18,19,20,21 * * 1-5', descricao: 'Fechar OS conferidas' },
  { rotina: 'dashboard', cron: '50 7,11,17 * * 1-5', descricao: 'Atualizar dashboard' },
] as const;
export type NomeRotina = (typeof AGENDA)[number]['rotina'];
