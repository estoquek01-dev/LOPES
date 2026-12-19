import { qf } from '../format';
import { CRS, GRAV, MOTIVOS, OBS_MAX, SERV, type AlteracaoPendente, type HistoricoAlteracao, type OsAbertaV, type PedidoV } from './tipos';

export interface ItemForm {
  funcCod?: number; codigo?: number; qtd: number; destino?: string; obs?: string;
  maquinaCod?: number; atendimento?: string; manutencao?: string; gravidade?: number; servico?: number;
}
export interface ValidarCtx {
  funcionarioOk: boolean;
  peca: { cod: number; unidade: string } | null;
  disponivel: number;
  maquinaOk: boolean;
  /** true quando a máquina não tem OS aberta nem pedido abrindo OS hoje. */
  nova: boolean;
}

/** Mesmas mensagens do protótipo (validar()). */
export function validarItem(f: ItemForm, c: ValidarCtx): string | null {
  if (!c.funcionarioOk) return 'Informe quem está retirando (escolha da lista).';
  if (!c.peca) return 'Informe um código de peça válido.';
  const q = Number(f.qtd);
  if (!(q > 0)) return 'Informe a quantidade.';
  if (q > c.disponivel) return `Saldo insuficiente: disponível ${qf(c.disponivel)} ${c.peca.unidade}.`;
  if (!f.destino) return 'Escolha o destino.';
  if (f.destino !== 'maquina' && !CRS[f.destino]) return 'Destino inválido.';
  if (f.destino === 'maquina') {
    if (!c.maquinaOk) return 'Escolha a máquina.';
    if (c.nova) {
      if (f.atendimento !== 'Interno' && f.atendimento !== 'Externo') return 'Informe se o atendimento é interno ou externo.';
      if (f.manutencao !== 'Corretiva' && f.manutencao !== 'Preventiva') return 'Informe se é corretiva ou preventiva.';
      if (!f.gravidade || !GRAV[f.gravidade]) return 'Escolha a gravidade.';
      if (!f.servico || !SERV[f.servico]) return 'Escolha o tipo de serviço.';
    }
  }
  if ((f.obs ?? '').length > OBS_MAX) return `Observação com no máximo ${OBS_MAX} caracteres.`;
  return null;
}

export type ResolucaoMaquina =
  | { tipo: 'os'; osRef: number; obs: string }
  | { tipo: 'mesma'; mesmaOsDe: string; atendimento: string; manutencao: string; gravidade: number; servico: number }
  | { tipo: 'nova' };

type PedMaq = Pick<PedidoV, 'id' | 'tipo' | 'dia' | 'criadoEm' | 'status' | 'destino' | 'maquinaCod' | 'osRef' | 'osNumero' | 'mesmaOsDe' | 'atendimento' | 'manutencao' | 'gravidade' | 'servico'>;

/** Pedido de hoje que está abrindo OS para a máquina (ainda sem número). */
export function pendenteDaMaquina(cmaq: number, pedidos: PedMaq[], dia: string): PedMaq | undefined {
  return pedidos
    .filter((p) => p.tipo === 'consumo' && p.destino === 'maquina' && p.maquinaCod === cmaq && p.dia === dia
      && !['Cancelado', 'Erro', 'Removido'].includes(p.status) && !p.osNumero && !p.osRef)
    .sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1))[0];
}

export function resolverMaquina(cmaq: number, osAbertas: Pick<OsAbertaV, 'numero' | 'cmaq' | 'obs'>[], pedidos: PedMaq[], dia: string): ResolucaoMaquina {
  const os = osAbertas.find((o) => o.cmaq === cmaq);
  if (os) return { tipo: 'os', osRef: os.numero, obs: os.obs };
  const p = pendenteDaMaquina(cmaq, pedidos, dia);
  if (p && p.atendimento && p.manutencao && p.gravidade && p.servico) {
    return { tipo: 'mesma', mesmaOsDe: p.mesmaOsDe ?? p.id, atendimento: p.atendimento, manutencao: p.manutencao, gravidade: p.gravidade, servico: p.servico };
  }
  return { tipo: 'nova' };
}

export type AlteracaoResultado =
  | { ok: false; erro: string }
  | { ok: true; atualizar: Partial<PedidoV>; criarAlteracao: Record<string, unknown> | null };

/** Modal Alterar (§4.1). O horário (antes das 18h) e o perfil são checados por quem chama. */
export function aplicarAlteracao(
  p: PedidoV,
  d: { qtdNova: number; motivo: string; obs: string },
  ctx: { agora: string; disponivel: number },
): AlteracaoResultado {
  if (['Removido', 'Cancelado', 'Erro'].includes(p.status) || p.alteracaoPendente || p.tipo !== 'consumo') return { ok: false, erro: 'Esta retirada não pode ser alterada.' };
  if (!d.motivo || !(MOTIVOS as readonly string[]).includes(d.motivo)) return { ok: false, erro: 'Informe o motivo.' };
  const q = Number(d.qtdNova);
  if (!(q >= 0) || q === Number(p.qtd)) return { ok: false, erro: 'Informe uma quantidade diferente.' };
  if (q > p.qtd && q - p.qtd > ctx.disponivel) return { ok: false, erro: 'Saldo insuficiente para aumentar.' };
  const obs = (d.obs ?? '').slice(0, 120);
  const historico: HistoricoAlteracao[] = [...(p.historico ?? []), { em: ctx.agora, de: Number(p.qtd), para: q, motivo: d.motivo, obs }];
  if (p.status === 'Aguardando') {
    return { ok: true, atualizar: { qtd: q, status: q === 0 ? 'Removido' : 'Aguardando', historico }, criarAlteracao: null };
  }
  const alteracaoPendente: AlteracaoPendente = { qtd: q, motivo: d.motivo, obs };
  return {
    ok: true,
    atualizar: { alteracaoPendente, historico },
    criarAlteracao: {
      tipo: 'alteracao', status: 'Aguardando', refId: p.id, osNumero: p.osNumero ?? p.osRef ?? null,
      codigo: p.codigo, produto: p.produto, un: p.un, qtd: q, qtdAnterior: Number(p.qtd), qtdNova: q, motivo: d.motivo, obs,
      funcCod: p.funcCod, funcNome: p.funcNome, destino: p.destino, maquinaCod: p.maquinaCod ?? null, nf: p.nf ?? null,
    },
  };
}
