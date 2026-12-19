/* Contrato com o Tecnicon. Não há método para excluir OS, notas ou cadastros (SPEC §9.5),
   e todo item vai para o local 16 (§9.1), fixado dentro de cada implementação. */

export const LOCAL_PECAS = 16;
export const CIOF_PERMITIDOS = [1001, 1002, 1006] as const;

export interface DadosNovaOS {
  cmaq: number; maquinaNome: string; cr: number;
  /** 48 Corretiva interna · 49 Corretiva externa · 65 Preventiva */
  tarefa: 48 | 49 | 65;
  funcCod: number; obs: string;
  /** 1 LEVE · 2 MÉDIA · 3 GRAVE · 4 GRAVÍSSIMO */
  gravidade: number;
  /** 1 ATENDIMENTO EXTERNO · 2 ATENDIMENTO INTERNO */
  urgencia: 1 | 2;
  /** 1 mecânico · 2 elétrico · 3 hidráulico · 58 revisão */
  tendencia: number;
}
export interface ItemProduto { codigo: number; qtd: number; funcCod: number }
export interface OSTecnicon { numero: number; cmaq: number; maquina: string; data: string; hora: string; tarefa: string; gravidade: string; obs: string; funcionario: string }
export interface ProdutoOS { codigo: number; produto: string; qtd: number; func: string; funcCod: number | null; valorUnit: number; valorTotal: number }
export interface DadosConsumoInterno { ciof: number; cr: number; obs: string; item: ItemProduto }

export interface TecniconAdapter {
  // leitura
  relatorio2304(local: number, dividirPorGrupo: boolean): Promise<string>;
  relatorio175(ini: string, fim: string): Promise<string>;
  relatorio2620(ini: string, fim: string): Promise<string>;
  osAbertas(): Promise<OSTecnicon[]>;
  /** Opções → Produtos → Ver Custos: lista completa, na ordem do Tecnicon. */
  produtosDaOS(numero: number): Promise<ProdutoOS[]>;
  // escrita
  criarOS(d: DadosNovaOS): Promise<number>;
  incluirProdutoOS(numero: number, item: ItemProduto): Promise<void>;
  /** Ajusta a quantidade da linha (qtdNova 0 exclui o item da OS, nunca a OS). */
  alterarProdutoOS(numero: number, codigo: number, qtdAnterior: number, qtdNova: number): Promise<void>;
  consumoInterno(d: DadosConsumoInterno): Promise<{ nf: string; nfSequencial: string }>;
  alterarConsumoInterno(nfSequencial: string, codigo: number, qtdNova: number): Promise<void>;
  /** Ações → Fechamento da OS Manutenção, com o funcionário da última peça. */
  fecharOS(numero: number, funcCod: number): Promise<void>;
  encerrar(): Promise<void>;
}

export class ErroTecnicon extends Error {
  constructor(msg: string, opts?: { cause?: unknown }) { super(msg, opts); this.name = 'ErroTecnicon'; }
}

/** Usuário/senha recusados no login: não adianta tentar de novo (bloqueia o usuário no Tecnicon). */
export class ErroLoginTecnicon extends ErroTecnicon {
  constructor(msg = 'Login no Tecnicon recusado: verifique TECNICON_USUARIO/TECNICON_SENHA') { super(msg); this.name = 'ErroLoginTecnicon'; }
}

export function exigirCiofPermitido(ciof: number) {
  if (ciof === 1005) throw new ErroTecnicon('CIOF 1005 (Ferramentas) não deve ser usado');
  if (!(CIOF_PERMITIDOS as readonly number[]).includes(ciof)) throw new ErroTecnicon(`CIOF ${ciof} não permitido`);
}
