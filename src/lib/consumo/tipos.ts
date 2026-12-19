export type Destino = 'maquina' | '1001' | '1002' | '1006';
export type StatusPedido = 'Aguardando' | 'Processando' | 'Lançado' | 'Erro' | 'Removido' | 'Cancelado';

/** Ordem dos chips no formulário. Não existe destino 1005 (Ferramentas). */
export const DESTINOS: { v: Destino; rotulo: string }[] = [
  { v: 'maquina', rotulo: 'Máquina' },
  { v: '1001', rotulo: 'Consumíveis' },
  { v: '1006', rotulo: 'EPI' },
  { v: '1002', rotulo: 'Manut. veículos' },
];
export const DEST_NOME: Record<string, string> = { maquina: 'Máquina', '1001': 'Consumíveis', '1002': 'Manut. veículos', '1006': 'EPI' };
/** CIOF → CR do consumo interno (§7.2). */
export const CRS: Record<string, number> = { '1001': 94, '1002': 94, '1006': 5 };
export const GRAV: Record<number, string> = { 1: 'Leve 72h', 2: 'Média 48h', 3: 'Grave 24h', 4: 'Gravíssimo 8h' };
export const GRAV_CHIP: Record<number, string> = { 1: 'Leve · 72h', 2: 'Média · 48h', 3: 'Grave · 24h', 4: 'Gravíssimo · 8h' };
export const SERV: Record<number, string> = { 1: 'Mecânico', 2: 'Elétrico', 3: 'Hidráulico', 58: 'Revisão' };
export const MOTIVOS = ['Devolução de peça', 'Erro de preenchimento', 'Peça errada', 'Outro'] as const;
export const OBS_MAX = 120;

export interface OsItemV { codigo: number; produto: string; qtd: number; func: string; funcCod?: number | null }
export interface OsAbertaV {
  numero: number; cmaq: number; maquina: string; data: string; hora: string; tarefa: string;
  gravidade: string; obs: string; funcionario: string; valor: number; itens: OsItemV[];
}

export interface AlteracaoPendente { qtd: number; motivo: string; obs: string }
export interface HistoricoAlteracao { em: string; de: number; para: number; motivo: string; obs: string }

export interface PedidoV {
  id: string; tipo: 'consumo' | 'alteracao'; dia: string; criadoEm: string; status: StatusPedido;
  funcCod: number; funcNome: string; codigo: number; produto: string; un: string; qtd: number;
  destino: string; obs: string;
  maquinaCod?: number | null; maquinaNome?: string | null; maquinaAbrev?: string | null;
  osRef?: number | null; mesmaOsDe?: string | null;
  atendimento?: string | null; manutencao?: string | null; gravidade?: number | null; servico?: number | null;
  osNumero?: number | null; nf?: string | null; erro?: string | null;
  historico?: HistoricoAlteracao[]; alteracaoPendente?: AlteracaoPendente | null;
  refId?: string | null; qtdAnterior?: number | null; qtdNova?: number | null; motivo?: string | null;
}

/** Item ainda no carrinho (não gravado). */
export interface ItemCarrinho {
  funcCod: number; codigo: number; qtd: number; destino: Destino; obs: string;
  maquinaCod?: number; atendimento?: string; manutencao?: string; gravidade?: number; servico?: number;
}

export interface ConferenciaV { chave: string; os: number; codigo: number; porCod: number; porNome: string; em: string; tipoToken: string }

export interface FechamentoOsItem { codigo: number; produto: string; qtd: number; confPor: string }
export interface FechamentoOs { numero: number; cmaq: number; maquina: string; itens: FechamentoOsItem[] }
export interface FechamentoV {
  dia: string; status: 'Liberado' | 'Concluído';
  liberadoEm: string | null; liberadoPor: { c: number; n: string } | null;
  os: FechamentoOs[];
  resultado: Record<string, { fechada: boolean; motivo?: string }> | null;
  concluidoEm: string | null;
  historico: unknown[];
}

/** "CÓD - NOME (ABREV)" sem repetir a abreviatura quando ela já está no nome. */
export function maqNome(nome: string, abrev?: string | null) {
  return nome + (abrev && !nome.includes(abrev) ? ` (${abrev})` : '');
}
