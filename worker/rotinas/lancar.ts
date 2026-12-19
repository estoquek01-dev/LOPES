/* Rotina "Lançar fila" (SPEC §8.2). */
import { Prisma, type Pedido, type PrismaClient } from '@prisma/client';
import { CRS } from '../../src/lib/consumo/tipos';
import { crValidoParaOS } from '../../src/lib/consumo/cr-regras';
import { exigirCiofPermitido, type DadosNovaOS, type TecniconAdapter } from '../tecnicon/adapter';
import { regravarOsAbertas } from './os-abertas';

export const ERRO_INTERROMPIDO = 'Interrompido durante o lançamento; conferir no Tecnicon';

export { crValidoParaOS } from '../../src/lib/consumo/cr-regras';

/** Observação da OS: PTA usa a abreviatura, as outras máquinas o nome (§7.2). */
export function obsDaOS(p: Pick<Pedido, 'manutencao' | 'atendimento' | 'maquinaNome' | 'maquinaAbrev' | 'obs'>) {
  const man = (p.manutencao ?? 'Corretiva').toUpperCase();
  const at = p.atendimento === 'Externo' ? 'EXTERNA' : 'INTERNA';
  const maq = p.maquinaAbrev && /^PTA/i.test(p.maquinaAbrev) ? p.maquinaAbrev : p.maquinaNome ?? '';
  return [`${man} ${at} ${maq}`, p.obs?.trim()].filter(Boolean).join(' ');
}

const curto = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').slice(0, 160);

export async function lancarFila(tec: TecniconAdapter, prisma: PrismaClient, agora: Date = new Date(), opts: { rodadaFinal?: boolean } = {}) {
  // pedidos presos em Processando de uma rodada que caiu: não relançar sozinho (evita duplicar no Tecnicon)
  const orfaos = await prisma.pedido.updateMany({ where: { status: 'Processando' }, data: { status: 'Erro', erro: ERRO_INTERROMPIDO, processadoEm: agora } });

  const fila = await prisma.pedido.findMany({ where: { status: 'Aguardando' }, orderBy: { criadoEm: 'asc' } });
  if (!fila.length && !opts.rodadaFinal) {
    return { resumo: orfaos.count ? `Nenhum pedido aguardando. ${orfaos.count} pedido(s) interrompido(s) marcados com erro.` : 'Nenhum pedido aguardando.', detalhes: {} };
  }

  let ok = 0, erros = 0;
  const avisos: string[] = [];
  if (fila.length) {
    const abertas = await tec.osAbertas();
    const osDaMaquina = new Map(abertas.map((o) => [o.cmaq, o.numero]));
    const abertasSet = new Set(abertas.map((o) => o.numero));
    const osDoPedido = new Map<string, number>(); // pedido que abriu OS → número
    const osDoCarrinho = new Map<string, number>(); // carrinho|máquina → número
    // máquina cuja abertura de OS falhou nesta rodada: a OS pode ter sido salva mesmo assim, então
    // os outros pedidos dela esperam a próxima rodada (que relê as OS abertas) — nunca duas OS (§9.4)
    const maquinasEmEspera = new Set<number>();

    for (const p0 of fila) {
      if (p0.tipo === 'consumo' && p0.destino === 'maquina' && maquinasEmEspera.has(p0.maquinaCod!)) continue;
      const claim = await prisma.pedido.updateMany({ where: { id: p0.id, status: 'Aguardando', versao: p0.versao }, data: { status: 'Processando', versao: { increment: 1 } } });
      if (!claim.count) continue;
      const p = { ...p0, status: 'Processando' };
      try {
        let dados: Prisma.PedidoUncheckedUpdateInput = {};
        if (p.tipo === 'alteracao') dados = await aplicarAlteracao(tec, prisma, p);
        else if (p.destino === 'maquina') {
          const cmaq = p.maquinaCod!;
          let numero: number | undefined;
          if (p.osRef && abertasSet.has(p.osRef)) numero = p.osRef;
          if (!numero && p.mesmaOsDe) {
            numero = osDoPedido.get(p.mesmaOsDe) ?? (await prisma.pedido.findUnique({ where: { id: p.mesmaOsDe } }))?.osNumero ?? undefined;
            if (numero && !abertasSet.has(numero)) numero = undefined;
          }
          if (!numero && p.carrinho) numero = osDoCarrinho.get(`${p.carrinho}|${cmaq}`);
          if (!numero) numero = osDaMaquina.get(cmaq); // nunca duas OS abertas para a mesma máquina
          if (!numero) {
            const dadosOS = await dadosNovaOS(prisma, p);
            try {
              numero = await tec.criarOS(dadosOS);
            } catch (e) {
              maquinasEmEspera.add(cmaq);
              throw e;
            }
            abertasSet.add(numero);
            osDaMaquina.set(cmaq, numero);
          }
          osDoPedido.set(p.id, numero);
          if (p.carrinho) osDoCarrinho.set(`${p.carrinho}|${cmaq}`, numero);
          await tec.incluirProdutoOS(numero, { codigo: p.codigo, qtd: p.qtd, funcCod: p.funcCod });
          dados = { osNumero: numero };
        } else {
          const ciof = p.ciof ?? Number(p.destino);
          exigirCiofPermitido(ciof);
          const cr = p.cr ?? CRS[String(ciof)];
          const r = await tec.consumoInterno({ ciof, cr, obs: p.obs, item: { codigo: p.codigo, qtd: p.qtd, funcCod: p.funcCod } });
          dados = { nf: r.nf, nfSequencial: r.nfSequencial, ciof, cr };
        }
        await prisma.pedido.update({ where: { id: p.id }, data: { ...dados, status: 'Lançado', processadoEm: agora, erro: null, versao: { increment: 1 } } });
        ok++;
      } catch (e) {
        erros++;
        await prisma.pedido.update({ where: { id: p.id }, data: { status: 'Erro', erro: curto(e), processadoEm: agora, versao: { increment: 1 } } });
        if (p.tipo === 'alteracao' && p.refId) {
          // a alteração não entrou: o original volta a poder ser alterado e mostra o motivo
          await prisma.pedido.updateMany({
            where: { id: p.refId, status: 'Lançado' },
            data: { alteracaoPendente: Prisma.DbNull, erro: `Alteração para ${Number(p.qtdNova)} não aplicada: ${curto(e)}`.slice(0, 200), versao: { increment: 1 } },
          });
        }
      }
    }
  }

  const reg = await regravarOsAbertas(tec, prisma, agora);
  avisos.push(...reg.avisos);
  const partes = [`${ok} lançado(s)`, `${erros} com erro`];
  if (orfaos.count) partes.push(`${orfaos.count} interrompido(s) marcados com erro`);
  return {
    resumo: `${fila.length ? partes.join(', ') + '. ' : 'Rodada final sem pedidos. '}${reg.total} OS abertas regravadas.${avisos.length ? ' ' + avisos.join(' ') : ''}`,
    detalhes: { ok, erros, orfaos: orfaos.count, osAbertas: reg.total },
  };
}

async function dadosNovaOS(prisma: PrismaClient, p: Pedido): Promise<DadosNovaOS> {
  const maq = await prisma.maquina.findUnique({ where: { cod: p.maquinaCod! } });
  const map = (await prisma.crMaquina.findUnique({ where: { maquinaCod: p.maquinaCod! } })) ?? (maq ? await prisma.crMaquina.findUnique({ where: { grupo: maq.grupo } }) : null);
  if (!map) throw new Error(`CR não mapeado para a máquina ${p.maquinaCod}`);
  if (!crValidoParaOS(map.cr)) throw new Error(`CR ${map.cr} inválido para OS (use 95 ou 107 a 126)`);
  if (!p.atendimento || !p.manutencao || !p.gravidade || !p.servico) throw new Error('Pedido sem os dados da nova OS');
  return {
    cmaq: p.maquinaCod!, maquinaNome: p.maquinaNome ?? maq?.nome ?? '', cr: map.cr,
    tarefa: p.manutencao === 'Preventiva' ? 65 : p.atendimento === 'Externo' ? 49 : 48,
    funcCod: p.funcCod, obs: obsDaOS(p), gravidade: p.gravidade,
    urgencia: p.atendimento === 'Externo' ? 1 : 2, tendencia: p.servico,
  };
}

async function aplicarAlteracao(tec: TecniconAdapter, prisma: PrismaClient, p: Pedido): Promise<Prisma.PedidoUncheckedUpdateInput> {
  const ref = p.refId ? await prisma.pedido.findUnique({ where: { id: p.refId } }) : null;
  if (!ref) throw new Error('Pedido original da alteração não encontrado');
  if (ref.status !== 'Lançado') throw new Error(`Pedido original está "${ref.status}", não lançado`);
  const qtdNova = Number(p.qtdNova), qtdAnterior = Number(p.qtdAnterior ?? ref.qtd);
  let osNumero: number | null = null;
  if (ref.destino === 'maquina') {
    osNumero = p.osNumero ?? ref.osNumero;
    if (!osNumero) throw new Error('OS do pedido original desconhecida');
    await tec.alterarProdutoOS(osNumero, ref.codigo, qtdAnterior, qtdNova);
  } else {
    if (!ref.nfSequencial) throw new Error('Consumo interno do pedido original sem sequencial da nota');
    await tec.alterarConsumoInterno(ref.nfSequencial, ref.codigo, qtdNova);
  }
  await prisma.pedido.update({
    where: { id: ref.id },
    data: { qtd: qtdNova, status: qtdNova === 0 ? 'Removido' : 'Lançado', alteracaoPendente: Prisma.DbNull, erro: null, versao: { increment: 1 } },
  });
  return { osNumero };
}
