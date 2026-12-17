/** Relatório que não bate com o próprio TOTAL GERAL: nada desta rodada deve ser gravado. */
export class RelatorioInvalido extends Error {
  constructor(relatorio: string, msg: string) { super(`Relatório ${relatorio}: ${msg}`); this.name = 'RelatorioInvalido'; }
}
