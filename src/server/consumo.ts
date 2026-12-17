import crypto from 'node:crypto';
import { Prisma, type Fechamento, type Pedido, type Usuario } from '@prisma/client';
import { prisma } from './db';
import { exigirPerfil, HttpErro, tem } from './perm';
import { validarToken, tokenDoDia } from './tokens';
import { antes18, conferenciaAberta, hojeSP } from '@/lib/time';
import { detalheDisponivel, qtdReservada } from '@/lib/consumo/saldo';
import { aplicarAlteracao, resolverMaquina, validarItem } from '@/lib/consumo/pedido';
import { itensComChave, jaLiberada, mesclarLiberacao, osParaLiberar, type Grupo } from '@/lib/consumo/conferencia';
import { CRS, type FechamentoV, type ItemCarrinho, type OsAbertaV, type PedidoV } from '@/lib/consumo/tipos';

type Tx = Prisma.TransactionClient;

export const PENDENTES = ['Aguardando', 'Processando'];

// ---------- conversões ----------

export function pedidoV(p: Pedido): PedidoV {
  return {
    ...p,
    tipo: p.tipo as PedidoV['tipo'],
    status: p.status as PedidoV['status'],
    criadoEm: p.criadoEm.toISOString(),
    historico: (p.historico as unknown as PedidoV['historico']) ?? [],
    alteracaoPendente: (p.alteracaoPendente as unknown as PedidoV['alteracaoPendente']) ?? null,
  };
}

export function fechamentoV(f: Fechamento | null): FechamentoV | null {
  if (!f) return null;
  return {
    dia: f.dia, status: f.status as FechamentoV['status'],
    liberadoEm: f.liberadoEm?.toISOString() ?? null,
    liberadoPor: (f.liberadoPor as FechamentoV['liberadoPor']) ?? null,
    os: (f.os as unknown as FechamentoV['os']) ?? [],
    resultado: (f.resultado as FechamentoV['resultado']) ?? null,
    concluidoEm: f.concluidoEm?.toISOString() ?? null,
    historico: (f.historico as unknown[]) ?? [],
  };
}

export async function lerOsAbertas(db: Tx | typeof prisma = prisma): Promise<OsAbertaV[]> {
  const os = await db.osAberta.findMany({ include: { itens: { orderBy: { ordem: 'asc' } } }, orderBy: { numero: 'asc' } });
  return os.map((o) => ({
    numero: o.numero, cmaq: o.cmaq, maquina: o.maquina, data: o.data, hora: o.hora, tarefa: o.tarefa, gravidade: o.gravidade,
    obs: o.obs, funcionario: o.funcionario, valor: o.valor,
    itens: o.itens.map((i) => ({ codigo: i.codigo, produto: i.produto, qtd: i.qtd, func: i.func, funcCod: i.funcCod })),
  }));
}

/** Pedidos pendentes de lançamento ligados a uma OS (consumo na OS ou alteração dela). */
export function pendentesDaOS(numero: number, pend: PedidoV[]) {
  return pend.filter((p) => (p.tipo === 'consumo' && p.destino === 'maquina' && (p.osRef === numero || p.osNumero === numero))
    || (p.tipo === 'alteracao' && p.osNumero === numero));
}

// ---------- leitura ----------

/** Cadastros para o formulário (mudam só quando as rotinas rodam). */
export async function refConsumo(u: Usuario) {
  exigirPerfil(u, 'estoque', 'consumo');
  const [funcionarios, pecas, maquinas, estado] = await Promise.all([
    prisma.funcionario.findMany({ where: { ativo: true }, orderBy: { nome: 'asc' } }),
    prisma.peca.findMany({ orderBy: { cod: 'asc' } }),
    prisma.maquina.findMany({ where: { ativo: true } }),
    prisma.estadoSync.findUnique({ where: { id: 'estado' } }),
  ]);
  return {
    funcionarios: funcionarios.map((f) => [f.cod, f.nome] as const),
    pecas: pecas.map((p) => [p.cod, p.referencia, p.descricao, p.saldo, p.unidade] as const),
    maquinas: maquinas.map((m) => [m.cod, m.nome, m.abreviatura, m.grupo] as const),
    saldosAtualizadoEm: estado?.saldosAtualizadoEm?.toISOString() ?? null,
  };
}

/** Estado vivo do módulo (consultado a cada 10 s). */
export async function estadoConsumo(u: Usuario, agora: Date = new Date()) {
  exigirPerfil(u, 'estoque', 'consumo');
  const estoque = tem(u, 'estoque');
  const dia = hojeSP(agora);
  const [osAbertas, pendentesDb, hojeDb, estado, token] = await Promise.all([
    lerOsAbertas(),
    prisma.pedido.findMany({ where: { status: { in: PENDENTES } }, orderBy: { criadoEm: 'asc' } }),
    prisma.pedido.findMany({ where: { dia, tipo: 'consumo', ...(estoque ? {} : { funcCod: u.codFuncionario ?? -1 }) }, orderBy: { criadoEm: 'desc' } }),
    prisma.estadoSync.findUnique({ where: { id: 'estado' } }),
    tokenDoDia(dia),
  ]);
  const pendentes = pendentesDb.map(pedidoV);
  const reservado: Record<number, number> = {};
  for (const p of pendentes) { const q = qtdReservada(p); if (q) reservado[p.codigo] = Math.round(((reservado[p.codigo] ?? 0) + q) * 1000) / 1000; }
  const abrindoOS = pendentes
    .filter((p) => p.tipo === 'consumo' && p.destino === 'maquina' && p.dia === dia && !p.osRef && !p.osNumero && p.atendimento)
    .map((p) => ({ id: p.id, mesmaOsDe: p.mesmaOsDe, maquinaCod: p.maquinaCod, atendimento: p.atendimento, manutencao: p.manutencao, gravidade: p.gravidade, servico: p.servico, criadoEm: p.criadoEm }));
  const liberarAgora = !!token?.liberarAgora;
  const base = {
    dia, agora: agora.toISOString(),
    flags: { antes18: antes18(agora), conferencia: estoque && conferenciaAberta(agora, { liberarAgora, confLivre: u.confLivre }), liberarAgora },
    sync: { osAtualizadoEm: estado?.osAtualizadoEm?.toISOString() ?? null, saldosAtualizadoEm: estado?.saldosAtualizadoEm?.toISOString() ?? null },
    osAbertas, reservado, abrindoOS,
    pedidosHoje: hojeDb.map(pedidoV),
  };
  if (!estoque) return { ...base, pendentes: [], conferencias: [], fechamento: null };
  const [confs, fech] = await Promise.all([
    prisma.conferencia.findMany({ where: { dia } }),
    prisma.fechamento.findUnique({ where: { dia } }),
  ]);
  return {
    ...base,
    pendentes,
    conferencias: confs.map((c) => ({ chave: c.chave, os: c.os, codigo: c.codigo, porCod: c.porCod, porNome: c.porNome, em: c.em.toISOString(), tipoToken: c.tipoToken })),
    fechamento: fechamentoV(fech),
  };
}

// ---------- gravação ----------

async function serializavel<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (e) {
      const conflito = e instanceof Prisma.PrismaClientKnownRequestError && (e.code === 'P2034' || /could not serialize/i.test(e.message));
      if (!conflito || i >= 4) throw e;
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 80));
    }
  }
}

async function disponivelTx(tx: Tx, cod: number) {
  const [peca, itens, pend] = await Promise.all([
    tx.peca.findUnique({ where: { cod } }),
    tx.osItem.findMany({ where: { codigo: cod } }),
    tx.pedido.findMany({ where: { codigo: cod, status: { in: PENDENTES } } }),
  ]);
  return {
    peca,
    disponivel: detalheDisponivel({ saldos: { [cod]: peca?.saldo ?? 0 }, osAbertas: [{ itens: itens.map((i) => ({ ...i, func: i.func })) }], pedidos: pend.map((p) => ({ ...p, tipo: p.tipo as PedidoV['tipo'], status: p.status as PedidoV['status'], qtdAnterior: p.qtdAnterior == null ? null : Number(p.qtdAnterior), qtdNova: p.qtdNova == null ? null : Number(p.qtdNova) })), carrinho: [] }, cod).disponivel,
  };
}

/** Cada item do carrinho vira um pedido separado; um erro não impede os outros. */
export async function enviarCarrinho(u: Usuario, itens: ItemCarrinho[], agora: Date = new Date()) {
  exigirPerfil(u, 'estoque', 'consumo');
  if (!Array.isArray(itens) || !itens.length) throw new HttpErro(400, 'Carrinho vazio.');
  if (itens.length > 50) throw new HttpErro(400, 'Carrinho com itens demais.');
  if (!tem(u, 'estoque') && itens.some((i) => Number(i.funcCod) !== u.codFuncionario)) {
    throw new HttpErro(403, 'Seu usuário só pode retirar peças em nome próprio.');
  }
  const dia = hojeSP(agora);
  const carrinho = crypto.randomUUID();
  const ids: string[] = [];
  const erros: { idx: number; msg: string }[] = [];
  for (const [idx, it] of itens.entries()) {
    try {
      const id = await serializavel(async (tx) => {
        const codigo = Number(it.codigo), funcCod = Number(it.funcCod);
        const [func, { peca, disponivel }] = await Promise.all([
          tx.funcionario.findFirst({ where: { cod: funcCod, ativo: true } }),
          disponivelTx(tx, codigo),
        ]);
        const maq = it.destino === 'maquina' && it.maquinaCod ? await tx.maquina.findFirst({ where: { cod: Number(it.maquinaCod), ativo: true } }) : null;
        let res: ReturnType<typeof resolverMaquina> = { tipo: 'nova' };
        if (maq) {
          const os = await tx.osAberta.findMany({ select: { numero: true, cmaq: true, obs: true } });
          const hoje = (await tx.pedido.findMany({ where: { dia, tipo: 'consumo', destino: 'maquina', maquinaCod: maq.cod } })).map(pedidoV);
          res = resolverMaquina(maq.cod, os, hoje, dia);
        }
        const erro = validarItem(
          { ...it, qtd: Number(it.qtd) },
          { funcionarioOk: !!func, peca: peca ? { cod: peca.cod, unidade: peca.unidade } : null, disponivel, maquinaOk: !!maq, nova: res.tipo === 'nova' },
        );
        if (erro) throw new HttpErro(400, erro);
        const data: Prisma.PedidoUncheckedCreateInput = {
          tipo: 'consumo', dia, criadoEm: agora, criadoPor: u.id, status: 'Aguardando', carrinho,
          funcCod: func!.cod, funcNome: func!.nome, codigo: peca!.cod, produto: peca!.descricao, un: peca!.unidade,
          qtd: Math.round(Number(it.qtd) * 1000) / 1000, destino: it.destino, obs: String(it.obs ?? '').trim().slice(0, 120),
        };
        if (maq) {
          Object.assign(data, { maquinaCod: maq.cod, maquinaNome: maq.nome, maquinaAbrev: maq.abreviatura });
          if (res.tipo === 'os') data.osRef = res.osRef;
          else if (res.tipo === 'mesma') Object.assign(data, { mesmaOsDe: res.mesmaOsDe, atendimento: res.atendimento, manutencao: res.manutencao, gravidade: res.gravidade, servico: res.servico });
          else Object.assign(data, { atendimento: it.atendimento, manutencao: it.manutencao, gravidade: Number(it.gravidade), servico: Number(it.servico) });
        } else {
          Object.assign(data, { ciof: Number(it.destino), cr: CRS[it.destino] });
        }
        return (await tx.pedido.create({ data })).id;
      });
      ids.push(id);
    } catch (e) {
      if (!(e instanceof HttpErro)) throw e;
      erros.push({ idx, msg: e.message });
    }
  }
  return { ok: ids.length, ids, erros };
}

export async function alterarPedido(u: Usuario, id: string, d: { qtdNova: number; motivo: string; obs?: string }, agora: Date = new Date()) {
  exigirPerfil(u, 'estoque');
  if (!antes18(agora)) throw new HttpErro(409, 'Depois das 18h as OS são encerradas. Fale com o responsável.');
  return serializavel(async (tx) => {
    const p = await tx.pedido.findUnique({ where: { id } });
    if (!p) throw new HttpErro(404, 'Retirada não encontrada.');
    const { disponivel } = await disponivelTx(tx, p.codigo);
    const r = aplicarAlteracao(pedidoV(p), { qtdNova: Number(d.qtdNova), motivo: d.motivo, obs: d.obs ?? '' }, { agora: agora.toISOString(), disponivel });
    if (!r.ok) throw new HttpErro(400, r.erro);
    const a = r.atualizar;
    await tx.pedido.update({
      where: { id },
      data: {
        ...(a.qtd !== undefined ? { qtd: a.qtd } : {}),
        ...(a.status ? { status: a.status } : {}),
        historico: a.historico as unknown as Prisma.InputJsonValue,
        ...(a.alteracaoPendente ? { alteracaoPendente: a.alteracaoPendente as unknown as Prisma.InputJsonValue } : {}),
        versao: { increment: 1 },
      },
    });
    if (r.criarAlteracao) {
      await tx.pedido.create({ data: { ...(r.criarAlteracao as object), dia: hojeSP(agora), criadoEm: agora, criadoPor: u.id } as Prisma.PedidoUncheckedCreateInput });
    }
    return { ok: true, removido: a.status === 'Removido' };
  });
}

// ---------- conferência ----------

async function exigirConferencia(u: Usuario, token: string, agora: Date) {
  exigirPerfil(u, 'estoque');
  const dia = hojeSP(agora);
  const t = await tokenDoDia(dia);
  if (!conferenciaAberta(agora, { liberarAgora: !!t?.liberarAgora, confLivre: u.confLivre })) throw new HttpErro(409, 'A conferência começa às 18h10.');
  if (u.codFuncionario == null) throw new HttpErro(403, 'Seu usuário não tem código de funcionário para conferir.');
  const v = await validarToken(u, dia, token, agora);
  if (!v.ok) throw new HttpErro(403, v.msg);
  return { dia, tipo: v.tipo };
}

async function gruposDoDia() {
  const [osAbertas, pend] = await Promise.all([
    lerOsAbertas(),
    prisma.pedido.findMany({ where: { status: { in: PENDENTES } } }),
  ]);
  const pv = pend.map(pedidoV);
  return osAbertas.map((os): Grupo & { os: OsAbertaV } => ({ os, pend: pendentesDaOS(os.numero, pv) }));
}

/** Confirma ou desfaz a retirada de um item (chave {dia}_{OS}_{código}_{n}). */
export async function alternarConferencia(u: Usuario, chave: string, token: string, agora: Date = new Date()) {
  const { dia, tipo } = await exigirConferencia(u, token, agora);
  const grupos = await gruposDoDia();
  let achado: { os: OsAbertaV; item: ReturnType<typeof itensComChave>[number] } | null = null;
  for (const g of grupos) {
    const item = itensComChave(dia, g.os).find((i) => i.key === chave);
    if (item) { achado = { os: g.os, item }; break; }
  }
  if (!achado) throw new HttpErro(404, 'Item não encontrado nas OS abertas.');
  const fech = fechamentoV(await prisma.fechamento.findUnique({ where: { dia } }));
  if (jaLiberada(achado.os, fech)) throw new HttpErro(409, 'Esta OS já foi liberada para fechamento.');
  const existe = await prisma.conferencia.findUnique({ where: { chave } });
  if (existe) {
    await prisma.conferencia.delete({ where: { chave } });
    return { confirmado: false };
  }
  await prisma.conferencia.create({
    data: { chave, dia, os: achado.os.numero, codigo: achado.item.codigo, produto: achado.item.produto, qtd: achado.item.qtd, porCod: u.codFuncionario!, porNome: u.nome, em: agora, tipoToken: tipo },
  });
  return { confirmado: true };
}

/** Finalizar e liberar baixas: só OS 100% confirmadas e sem pendência; mantém as liberações anteriores do dia. */
export async function liberarBaixas(u: Usuario, token: string, agora: Date = new Date()) {
  const { dia } = await exigirConferencia(u, token, agora);
  const [grupos, confs, f] = await Promise.all([
    gruposDoDia(),
    prisma.conferencia.findMany({ where: { dia } }),
    prisma.fechamento.findUnique({ where: { dia } }),
  ]);
  const conf = new Map(confs.map((c) => [c.chave, c.porNome]));
  const ant = fechamentoV(f);
  const prontas = osParaLiberar(dia, grupos, conf, ant);
  if (!prontas.length) throw new HttpErro(400, 'Nenhuma OS nova com todos os itens confirmados.');
  const novo = mesclarLiberacao(ant, prontas, { dia, agora: agora.toISOString(), por: { c: u.codFuncionario!, n: u.nome } });
  const data = {
    status: novo.status, liberadoEm: agora, liberadoPor: novo.liberadoPor as Prisma.InputJsonValue,
    os: novo.os as unknown as Prisma.InputJsonValue, resultado: Prisma.DbNull, concluidoEm: null,
    historico: novo.historico as Prisma.InputJsonValue,
  };
  await prisma.fechamento.upsert({ where: { dia }, create: { dia, ...data }, update: data });
  return { liberadas: prontas.map((p) => p.numero), total: novo.os.length };
}

