'use client';
/* Tela de Consumo de Peças: porta o DOM e o comportamento de referencia/consumo-pecas/index.html. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiErro } from '../api';
import { brl, dataBR, hora, qf } from '@/lib/format';
import { itensComChave, jaLiberada, statusConf } from '@/lib/consumo/conferencia';
import { validarItem } from '@/lib/consumo/pedido';
import {
  CRS, DEST_NOME, DESTINOS, GRAV, GRAV_CHIP, MOTIVOS, SERV, maqNome,
  type Destino, type FechamentoV, type ItemCarrinho, type OsAbertaV, type PedidoV,
} from '@/lib/consumo/tipos';

type Peca = [number, string, string, number, string];
type Maq = [number, string, string, number];
type Ref = { funcionarios: [number, string][]; pecas: Peca[]; maquinas: Maq[]; saldosAtualizadoEm: string | null };
type Abrindo = { id: string; mesmaOsDe: string | null; maquinaCod: number | null; atendimento: string | null; manutencao: string | null; gravidade: number | null; servico: number | null; criadoEm: string };
type Conf = { chave: string; os: number; codigo: number; porCod: number; porNome: string; em: string; tipoToken: string };
type Estado = {
  dia: string; agora: string;
  flags: { antes18: boolean; conferencia: boolean; liberarAgora: boolean };
  sync: { osAtualizadoEm: string | null; saldosAtualizadoEm: string | null };
  osAbertas: OsAbertaV[]; reservado: Record<number, number>; abrindoOS: Abrindo[];
  pedidosHoje: PedidoV[]; pendentes: PedidoV[]; conferencias: Conf[]; fechamento: FechamentoV | null;
};
type Me = { login: string; nome: string; cod: number | null; perfis: string[]; confLivre: boolean };
type CartItem = ItemCarrinho & { id: string; produto: string; un: string; funcNome: string; maqTxt: string };
type Toast = { id: number; m: string; k?: 'ok' | 'bad' };
type Form = { func: number | null; cod: string; qtd: string; dest: Destino | null; maqTxt: string; maq: Maq | null; at: string | null; man: string | null; grav: number | null; serv: number | null; obs: string };

const FORM0: Omit<Form, 'func'> = { cod: '', qtd: '1', dest: null, maqTxt: '', maq: null, at: null, man: null, grav: null, serv: null, obs: '' };
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const maqRotulo = (m: Maq) => maqNome(m[1], m[2]);

function Chips<T extends string | number>({ opcoes, valor, onChange, grav }: { opcoes: { v: T; rotulo: string }[]; valor: T | null; onChange: (v: T) => void; grav?: boolean }) {
  return (
    <div className={'chips' + (grav ? ' g' : '')}>
      {opcoes.map((o) => (
        <button key={String(o.v)} type="button" data-v={String(o.v)} className={valor === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.rotulo}</button>
      ))}
    </div>
  );
}

export function ConsumoApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [ref, setRef] = useState<Ref | null>(null);
  const [est, setEst] = useState<Estado | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [tab, setTab] = useState<'retirar' | 'os'>('retirar');
  const [f, setF] = useState<Form>({ func: null, ...FORM0 });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [token, setToken] = useState('');
  const [alt, setAlt] = useState<PedidoV | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  const [ocupados, setOcupados] = useState<Set<string>>(new Set());
  const codRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<HTMLInputElement>(null);
  const saldosEm = useRef<string | null>(null);

  const toast = useCallback((m: string, k?: 'ok' | 'bad') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, m, k }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const carregarRef = useCallback(async () => { const r = await api<Ref>('/api/consumo/ref'); setRef(r); saldosEm.current = r.saldosAtualizadoEm; }, []);
  const carregarEstado = useCallback(async () => {
    try {
      const e = await api<Estado>('/api/consumo/estado');
      setEst(e); setErroCarga(null);
      if (e.sync.saldosAtualizadoEm !== saldosEm.current) carregarRef().catch(() => {});
    } catch (x) { if (x instanceof ApiErro && x.status !== 401 && x.status !== 428) setErroCarga(x.message); }
  }, [carregarRef]);

  useEffect(() => {
    api<{ usuario: Me & { trocarSenha: boolean } }>('/api/me').then((r) => {
      if (r.usuario.trocarSenha) { location.href = '/login'; return; }
      if (!r.usuario.perfis.includes('estoque') && !r.usuario.perfis.includes('consumo')) { location.href = '/'; return; }
      setMe(r.usuario);
      setF((x) => ({ ...x, func: r.usuario.cod }));
      carregarRef().then(carregarEstado).catch(() => setErroCarga('Não foi possível carregar a base do Tecnicon.'));
    }).catch(() => {});
  }, [carregarRef, carregarEstado]);

  useEffect(() => {
    if (!me) return;
    const t = setInterval(carregarEstado, 10000);
    return () => clearInterval(t);
  }, [me, carregarEstado]);

  const ehEstoque = !!me?.perfis.includes('estoque');
  const idx = useMemo(() => ({
    pec: new Map((ref?.pecas ?? []).map((p) => [p[0], p])),
    maq: new Map((ref?.maquinas ?? []).map((m) => [m[0], m])),
    fun: new Map((ref?.funcionarios ?? []).map((x) => [x[0], x])),
  }), [ref]);

  // ---------- saldos ----------
  const emOSAberta = (cod: number) => r3((est?.osAbertas ?? []).reduce((s, o) => s + o.itens.filter((i) => i.codigo === cod).reduce((t, i) => t + i.qtd, 0), 0));
  const reservadoAqui = (cod: number) => r3((est?.reservado[cod] ?? 0) + cart.filter((c) => c.codigo === cod).reduce((s, c) => s + c.qtd, 0));
  const disponivel = (cod: number) => r3((idx.pec.get(cod)?.[3] ?? 0) - emOSAberta(cod) - reservadoAqui(cod));
  const osDaMaquina = (c: number) => est?.osAbertas.find((o) => o.cmaq === c);
  const pendenteDaMaquina = (c: number) => {
    const db = (est?.abrindoOS ?? []).filter((p) => p.maquinaCod === c).sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1))[0];
    if (db) return { atendimento: db.atendimento!, manutencao: db.manutencao!, gravidade: db.gravidade!, servico: db.servico! };
    const c0 = cart.find((x) => x.destino === 'maquina' && x.maquinaCod === c && x.atendimento);
    return c0 ? { atendimento: c0.atendimento!, manutencao: c0.manutencao!, gravidade: c0.gravidade!, servico: c0.servico! } : null;
  };

  function findMaq(txt: string): Maq | null {
    txt = txt.trim();
    if (!txt) return null;
    const n = txt.match(/^(\d+)/);
    if (n && idx.maq.has(Number(n[1]))) return idx.maq.get(Number(n[1]))!;
    const u = txt.toUpperCase();
    const byAb = (ref?.maquinas ?? []).filter((m) => (m[2] || '').toUpperCase() === u);
    if (byAb.length) return byAb[0];
    const byName = (ref?.maquinas ?? []).filter((m) => m[1].toUpperCase() === u);
    return byName.length === 1 ? byName[0] : null;
  }

  // ---------- formulário ----------
  const peca = f.cod.trim() ? idx.pec.get(Number(f.cod.trim())) ?? null : null;
  const osMaq = f.dest === 'maquina' && f.maq ? osDaMaquina(f.maq[0]) : undefined;
  const pendMaq = f.dest === 'maquina' && f.maq && !osMaq ? pendenteDaMaquina(f.maq[0]) : null;
  const nova = f.dest === 'maquina' && !!f.maq && !osMaq && !pendMaq;
  let resumo = '';
  if (f.dest && f.dest !== 'maquina') resumo = `Consumo interno · ${DEST_NOME[f.dest]} · CIOF ${f.dest} · CR ${CRS[f.dest]}`;
  else if (f.dest === 'maquina' && f.maq && nova && f.man && f.at) resumo = `Nova OS: ${f.man} ${f.at === 'Externo' ? 'externa' : 'interna'} ${maqRotulo(f.maq)}`;

  function adicionar(e: React.FormEvent) {
    e.preventDefault();
    const q = Number(String(f.qtd).replace(',', '.'));
    const func = f.func != null ? idx.fun.get(f.func) : undefined;
    const err = validarItem(
      { funcCod: f.func ?? undefined, codigo: peca?.[0], qtd: q, destino: f.dest ?? undefined, obs: f.obs, maquinaCod: f.maq?.[0], atendimento: f.at ?? undefined, manutencao: f.man ?? undefined, gravidade: f.grav ?? undefined, servico: f.serv ?? undefined },
      { funcionarioOk: !!func, peca: peca ? { cod: peca[0], unidade: peca[4] } : null, disponivel: peca ? disponivel(peca[0]) : 0, maquinaOk: !!f.maq, nova },
    );
    if (err) { toast(err, 'bad'); return; }
    const it: CartItem = {
      id: Math.random().toString(36).slice(2), funcCod: func![0], funcNome: func![1], codigo: peca![0], produto: peca![2], un: peca![4],
      qtd: r3(q), destino: f.dest!, obs: f.obs.trim(), maqTxt: f.maq ? maqRotulo(f.maq) : '',
    };
    if (f.dest === 'maquina') {
      it.maquinaCod = f.maq![0];
      const herda = pendMaq ?? (nova ? { atendimento: f.at!, manutencao: f.man!, gravidade: f.grav!, servico: f.serv! } : null);
      if (herda) Object.assign(it, herda);
    }
    setCart((c) => [...c, it]);
    toast(`Adicionado ao carrinho: ${qf(q)} × ${peca![2]}`, 'ok');
    setF((x) => ({ ...x, cod: '', qtd: '1', obs: '' }));
    codRef.current?.focus();
  }

  async function enviarCarrinho() {
    if (!cart.length) { toast('Carrinho vazio.', 'bad'); return; }
    setEnviando(true);
    try {
      const r = await api<{ ok: number; erros: { idx: number; msg: string }[] }>('/api/consumo/pedidos', {
        itens: cart.map(({ id, produto, un, funcNome, maqTxt, ...i }) => i),
      });
      r.erros.forEach((e) => toast(`Erro no item ${cart[e.idx]?.produto}: ${e.msg}`, 'bad'));
      if (r.ok) toast(`${r.ok} retirada(s) enviada(s)`, 'ok');
      setCart([]);
      await carregarEstado();
    } catch (x) { toast(x instanceof ApiErro ? x.message : 'Erro ao enviar.', 'bad'); }
    setEnviando(false);
  }

  function qtdPasso(d: number) {
    const v = Number(String(f.qtd).replace(',', '.')) || 0;
    let n = r3(v + d);
    if (n <= 0) n = v > 0 && v < 1 ? v : 1;
    setF((x) => ({ ...x, qtd: String(n) }));
  }

  async function sair() {
    await api('/api/auth/logout', {}).catch(() => {});
    location.href = '/login';
  }

  // ---------- OS abertas / conferência ----------
  const conf = useMemo(() => new Map((est?.conferencias ?? []).map((c) => [c.chave, c])), [est]);
  const confMode = !!est?.flags.conferencia;
  const pend = (est?.pendentes ?? []).filter((p) => p.tipo === 'consumo');
  const grupos = useMemo(() => {
    if (!est) return [];
    const g: { os: OsAbertaV | null; nova?: PedidoV; pend: PedidoV[] }[] = est.osAbertas.map((o) => ({
      os: o,
      pend: (est.pendentes ?? []).filter((p) => (p.tipo === 'consumo' && p.destino === 'maquina' && (p.osRef === o.numero || p.osNumero === o.numero)) || (p.tipo === 'alteracao' && p.osNumero === o.numero)),
    }));
    const novas = new Map<number, PedidoV[]>();
    (est.pendentes ?? []).filter((p) => p.tipo === 'consumo' && p.destino === 'maquina' && !p.osRef && !p.osNumero)
      .forEach((p) => novas.set(p.maquinaCod!, [...(novas.get(p.maquinaCod!) ?? []), p]));
    novas.forEach((ps) => g.push({ os: null, nova: ps[0], pend: ps }));
    return g;
  }, [est]);
  const nNovas = grupos.filter((g) => !g.os).length;

  async function toggleConf(chave: string) {
    if (!token) { toast('Digite o token de confirmação.', 'bad'); tokenRef.current?.focus(); return; }
    setOcupados((s) => new Set(s).add(chave));
    try { await api('/api/consumo/conferencia', { chave, token }); await carregarEstado(); }
    catch (x) { toast(x instanceof ApiErro ? x.message : 'Erro.', 'bad'); }
    setOcupados((s) => { const n = new Set(s); n.delete(chave); return n; });
  }

  const prontas = est ? grupos.filter((g) => g.os && statusConf(est.dia, g, conf).ok && !jaLiberada(g.os, est.fechamento)) : [];

  function abrirFinalizar() {
    if (!prontas.length) return;
    if (!/^\d{6}$/.test(token)) { toast('Token inválido para finalizar. Solicite o token ao responsável.', 'bad'); tokenRef.current?.focus(); return; }
    setFinalizando(true);
  }
  async function liberar() {
    try {
      const r = await api<{ liberadas: number[] }>('/api/consumo/liberar', { token });
      toast(`Baixas liberadas: ${r.liberadas.length} OS`, 'ok');
      setFinalizando(false);
      await carregarEstado();
    } catch (x) { toast(x instanceof ApiErro ? x.message : 'Erro.', 'bad'); }
  }

  // ---------- render ----------
  if (!me) return <div id="toast" />;

  const podeAlterar = (p: PedidoV) => ehEstoque && !!est?.flags.antes18 && !['Removido', 'Cancelado', 'Erro'].includes(p.status) && !p.alteracaoPendente;
  const destNome = (p: Pick<PedidoV, 'destino' | 'maquinaNome' | 'maquinaAbrev'>) => p.destino === 'maquina' ? maqNome(p.maquinaNome ?? '', p.maquinaAbrev) : DEST_NOME[p.destino] ?? p.destino;

  const linhaPedido = (p: PedidoV) => {
    const os = p.osNumero ? `OS ${p.osNumero}` : p.osRef ? `OS ${p.osRef}` : p.destino === 'maquina' ? 'OS a abrir' : 'Consumo interno';
    const st = p.alteracaoPendente && p.status === 'Lançado' ? 'Aguardando' : p.status;
    return (
      <div className="it" key={p.id}>
        <div className="t">{qf(p.qtd)} {p.un} · {p.produto}</div>
        <div className="m">
          {hora(p.criadoEm)} · {p.funcNome} · {destNome(p)} · {os}{p.nf ? ` · NF ${p.nf}` : ''}
          {p.erro ? <> · <span style={{ color: 'var(--bad)' }}>{p.erro}</span></> : null}
          {p.alteracaoPendente ? ` · alteração pedida: ${qf(p.alteracaoPendente.qtd)}` : ''}
        </div>
        <div className="a">
          <span className={`bd ${st}`}>{st}</span>
          {podeAlterar(p) ? <button className="btn sm" type="button" onClick={() => setAlt(p)}>Alterar</button> : null}
        </div>
      </div>
    );
  };

  const fe = est?.fechamento ?? null;

  return (
    <>
      <header className="top"><div className="top-in">
        <img src="/img/logo-k3.png" alt="K3 Locações" />
        <h1>Consumo de Peças</h1>
        <nav className="tabs">
          <button type="button" className={tab === 'retirar' ? 'on' : ''} onClick={() => setTab('retirar')}>Retirar peças</button>
          {ehEstoque ? (
            <button type="button" className={tab === 'os' ? 'on' : ''} onClick={() => setTab('os')}>
              OS abertas {(est?.osAbertas.length ?? 0) + nNovas ? <span className="n">{(est?.osAbertas.length ?? 0) + nNovas}</span> : null}
            </button>
          ) : null}
        </nav>
        <div className="sp" />
        <div className="sync">
          OS atualizadas <b>{dataBR(est?.sync.osAtualizadoEm) || '—'}</b>
          {est?.sync.saldosAtualizadoEm ? <><br />Estoque atualizado <b>{dataBR(est.sync.saldosAtualizadoEm)}</b></> : null}
        </div>
        <div className="usr">
          <span>Olá, <b>{me.nome}</b></span>
          {me.perfis.includes('comercial') ? <a href="/dashboard"><button type="button">Dashboard</button></a> : null}
          {me.perfis.includes('admin') ? <a href="/admin"><button type="button">Admin</button></a> : null}
          <button type="button" onClick={sair}>Sair</button>
        </div>
      </div></header>

      <main>
        {erroCarga ? <div className="note bad" style={{ marginBottom: 16 }}>{erroCarga}</div> : null}

        {tab === 'retirar' || !ehEstoque ? (
          <section>
            <div className="grid">
              <div className="card">
                <h2>Retirar peças</h2>
                <p className="sub">Adicione os itens ao carrinho e envie. O lançamento no Tecnicon é feito pelo sistema.</p>
                <form className="f" autoComplete="off" onSubmit={adicionar}>
                  <label className="l full">Quem está retirando *
                    <select className="i" value={f.func ?? ''} disabled={!ehEstoque} onChange={(e) => setF((x) => ({ ...x, func: e.target.value ? Number(e.target.value) : null }))} required>
                      <option value="">Escolha seu nome</option>
                      {(ref?.funcionarios ?? []).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                    </select>
                  </label>
                  <label className="l">Código da peça *
                    <input ref={codRef} className="i big" list="dlPec" inputMode="numeric" placeholder="Ex.: 85397" value={f.cod} onChange={(e) => setF((x) => ({ ...x, cod: e.target.value }))} required />
                  </label>
                  <div className="l">Quantidade *
                    <div className="qtd">
                      <button className="btn" type="button" aria-label="Diminuir quantidade" onClick={() => qtdPasso(-1)}>−</button>
                      <input className="i big" type="number" min="0.001" step="any" value={f.qtd} aria-label="Quantidade" onChange={(e) => setF((x) => ({ ...x, qtd: e.target.value }))} required />
                      <button className="btn" type="button" aria-label="Aumentar quantidade" onClick={() => qtdPasso(1)}>+</button>
                    </div>
                  </div>
                  <div className="full ro" data-testid="peca-info">
                    {!f.cod.trim() ? 'Digite o código para ver o nome e o saldo.'
                      : !peca ? <span style={{ color: 'var(--bad)' }}>Código não encontrado no estoque de peças (local 16) ou sem saldo.</span>
                      : (() => {
                        const d = disponivel(peca[0]), eo = emOSAberta(peca[0]), ra = reservadoAqui(peca[0]);
                        return <>
                          <b>{peca[2]}</b> <span className="muted">· {peca[4]}{peca[1] ? ` · ref. ${peca[1]}` : ''}</span><br />
                          Disponível: <b style={{ color: d > 0 ? 'var(--ok)' : 'var(--bad)' }}>{qf(d)} {peca[4]}</b>
                          {eo ? <span className="muted"> ({qf(eo)} em OS abertas, ainda não baixados)</span> : null}
                          {ra ? <span className="muted"> ({qf(ra)} já pedidos/no carrinho)</span> : null}
                        </>;
                      })()}
                  </div>
                  <div className="l full">Destino *
                    <Chips opcoes={DESTINOS} valor={f.dest} onChange={(v) => setF((x) => ({ ...x, dest: v }))} />
                  </div>
                  {f.dest === 'maquina' ? (
                    <div className="full box">
                      <div className="f">
                        <label className="l full">Máquina *
                          <input className="i" list="dlMaq" placeholder="Código, patrimônio ou nome (ex.: PTA047, 347)" value={f.maqTxt}
                            onChange={(e) => { const v = e.target.value; const m = /^\d+ - /.test(v) ? findMaq(v) : null; setF((x) => ({ ...x, maqTxt: v, maq: m })); }}
                            onBlur={(e) => { const m = findMaq(e.target.value); setF((x) => ({ ...x, maq: m, maqTxt: m ? `${m[0]} - ${maqRotulo(m)}` : x.maqTxt })); }} />
                        </label>
                        <div className="full">
                          {!f.maq ? (f.maqTxt.trim() ? <div className="note bad">Máquina não encontrada. Use o código ou escolha da lista.</div> : null)
                            : osMaq ? <div className="note ok">Esta máquina já tem a <b>OS {osMaq.numero}</b> aberta ({osMaq.obs}). A peça entra nessa OS.</div>
                            : pendMaq ? <div className="note ok">Já existe uma OS sendo aberta para esta máquina hoje ({pendMaq.manutencao} {pendMaq.atendimento === 'Externo' ? 'externa' : 'interna'}, {GRAV[pendMaq.gravidade]}). A peça entra nela.</div>
                            : <div className="note info">Sem OS aberta para esta máquina: uma nova OS será criada no Tecnicon.</div>}
                        </div>
                        {nova ? (
                          <div className="full">
                            <div className="f">
                              <div className="l">Atendimento *<Chips opcoes={[{ v: 'Interno', rotulo: 'Interno' }, { v: 'Externo', rotulo: 'Externo' }]} valor={f.at} onChange={(v) => setF((x) => ({ ...x, at: v }))} /></div>
                              <div className="l">Manutenção *<Chips opcoes={[{ v: 'Corretiva', rotulo: 'Corretiva' }, { v: 'Preventiva', rotulo: 'Preventiva' }]} valor={f.man} onChange={(v) => setF((x) => ({ ...x, man: v, serv: v === 'Preventiva' && !x.serv ? 58 : x.serv }))} /></div>
                              <div className="l full">Gravidade *<Chips grav opcoes={[1, 2, 3, 4].map((v) => ({ v, rotulo: GRAV_CHIP[v] }))} valor={f.grav} onChange={(v) => setF((x) => ({ ...x, grav: v }))} /></div>
                              <div className="l full">Tipo de serviço *<Chips opcoes={[1, 2, 3, 58].map((v) => ({ v, rotulo: SERV[v] }))} valor={f.serv} onChange={(v) => setF((x) => ({ ...x, serv: v }))} /></div>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  <label className="l full">Observação (opcional)
                    <input className="i" maxLength={120} placeholder="Ex.: cliente, defeito encontrado" value={f.obs} onChange={(e) => setF((x) => ({ ...x, obs: e.target.value }))} />
                  </label>
                  <div className="full foot">
                    <span className="hint">{resumo}</span>
                    <button className="btn p lg" type="submit">➕ Adicionar ao carrinho</button>
                  </div>
                </form>
                {cart.length ? (
                  <div className="cart">
                    <h3>🛒 Carrinho <span className="cn">{cart.length}</span></h3>
                    <div>
                      {cart.map((it, i) => (
                        <div className="ci" key={it.id}>
                          <div className="cit"><b>{qf(it.qtd)} {it.un}</b> · {it.produto}
                            <div className="cid">{it.funcNome} · {it.destino === 'maquina' ? it.maqTxt : DEST_NOME[it.destino]}{it.obs ? ` · ${it.obs}` : ''}</div>
                          </div>
                          <button className="btn sm" type="button" aria-label="Remover do carrinho" onClick={() => { setCart((c) => c.filter((_, j) => j !== i)); toast('Item removido do carrinho.', 'ok'); }}>✕</button>
                        </div>
                      ))}
                    </div>
                    <div className="foot" style={{ marginTop: 12 }}>
                      <button className="btn sm" type="button" onClick={() => { setCart([]); toast('Carrinho limpo.', 'ok'); }}>Limpar carrinho</button>
                      <button className="btn p lg" type="button" disabled={enviando} onClick={enviarCarrinho}>{enviando ? 'Enviando…' : 'Enviar todas as retiradas'}</button>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="card">
                <h2>Retiradas de hoje</h2>
                <p className="sub">{est?.flags.antes18 !== false ? 'Pode alterar ou remover itens até as 18h.' : 'Após as 18h as OS são encerradas; alterações só com o responsável.'}</p>
                <div className="list">
                  {est?.pedidosHoje.length ? est.pedidosHoje.map(linhaPedido) : <div className="empty">Nenhuma retirada hoje.</div>}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section>
            <div className="kpis">
              <div className="kpi"><div className="k">OS abertas</div><div className="v">{est?.osAbertas.length ?? 0}</div><div className="s">{nNovas ? `+ ${nNovas} sendo aberta(s)` : ''}</div></div>
              <div className="kpi"><div className="k">Valor em aberto</div><div className="v">{brl((est?.osAbertas ?? []).reduce((s, o) => s + o.valor, 0))}</div><div className="s">Soma das OS abertas no Tecnicon</div></div>
              <div className="kpi"><div className="k">Itens aguardando lançamento</div><div className="v">{pend.length}</div><div className="s">Enviados aqui, ainda não lançados</div></div>
            </div>
            <div>
              {!confMode
                ? <div className="note info" style={{ marginBottom: 14 }}>As OS ficam abertas até as <b>18h</b> para alterações ou remoções de itens. Às <b>18h10</b> começa a conferência do estoque: cada item é confirmado e só as OS com todos os itens confirmados são fechadas.</div>
                : <div className="note warn" style={{ marginBottom: 14 }}><b>Conferência do estoque.</b> Confirme cada item que foi realmente retirado. Uma OS só é fechada se <b>todos</b> os itens estiverem confirmados; as outras continuam abertas. <b>É necessário o token de confirmação</b> para confirmar ou finalizar.</div>}
              {fe?.status === 'Liberado' ? <div className="note info" style={{ marginBottom: 14 }}>Baixas liberadas às {hora(fe.liberadoEm)} por {fe.liberadoPor?.n}: OS {fe.os.map((o) => o.numero).join(', ')}. O sistema fecha no Tecnicon na próxima rodada.</div> : null}
              {fe?.status === 'Concluído' ? (() => {
                const r = fe.resultado ?? {};
                const fech = Object.keys(r).filter((k) => r[k]?.fechada), nf = Object.keys(r).filter((k) => !r[k]?.fechada);
                return <div className="note ok" style={{ marginBottom: 14 }}>Fechamento concluído às {hora(fe.concluidoEm ?? fe.liberadoEm)}{fech.length ? `: OS ${fech.join(', ')} fechada(s)` : ''}.{nf.length ? ` Não fechadas: ${nf.map((k) => `OS ${k} (${r[k]?.motivo ?? ''})`).join(', ')}.` : ''}</div>;
              })() : null}
            </div>
            {confMode ? (() => {
              let totI = 0, totC = 0;
              grupos.forEach((g) => { const sc = statusConf(est!.dia, g, conf); totI += sc.t; totC += sc.n; });
              return (
                <div className="conf-bar">
                  <label className="l">Quem está conferindo *
                    <select className="i" disabled value={me.cod ?? ''}><option value={me.cod ?? ''}>{me.nome}</option></select>
                  </label>
                  <label className="l" style={{ minWidth: 180, flex: 0 }}>Token de confirmação *
                    <input ref={tokenRef} className="i token-f" placeholder="000000" maxLength={6} autoComplete="off" inputMode="numeric" pattern="[0-9]*" value={token} onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                    <span className="hint" style={{ fontWeight: 400 }}>Solicite o token ao responsável</span>
                  </label>
                  <div className="hint" style={{ flex: 2, minWidth: 240 }}>{totC} de {totI} itens confirmados · {prontas.length} OS pronta(s) para fechar</div>
                </div>
              );
            })() : null}
            <div>
              {!grupos.length ? <div className="card empty">Nenhuma OS aberta no momento.</div> : grupos.map((g) => {
                const o = g.os, nv = g.nova, sc = confMode ? statusConf(est!.dia, g, conf) : null, jaLib = jaLiberada(o, fe);
                const tag = !sc ? null : jaLib ? <span className="bd Pronta">Liberada para fechamento</span> : sc.ok ? <span className="bd Pronta">Pronta para fechar</span> : <span className="bd Falta">{sc.motivo}</span>;
                const itens = o ? (confMode ? itensComChave(est!.dia, o) : o.itens.map((i, n) => ({ ...i, key: String(n) }))) : [];
                return (
                  <div className="os" key={o ? `os${o.numero}` : `nv${nv!.maquinaCod}`}>
                    <div className="os-h">
                      {o ? (
                        <>
                          <div>
                            <div className="n">OS {o.numero} {tag}</div>
                            <div className="d">{o.maquina} · aberta {o.data} {o.hora} · {o.tarefa}{o.gravidade ? ` · ${o.gravidade}` : ''}</div>
                            <div className="d">{o.obs}{o.funcionario ? ` · ${o.funcionario}` : ''}</div>
                          </div>
                          <div className="vv"><div className="hint">Valor da OS</div><b>{brl(o.valor)}</b>{sc && sc.t ? <div className="hint">{sc.n}/{sc.t} confirmados</div> : null}</div>
                        </>
                      ) : (
                        <div>
                          <div className="n">Nova OS <span className="bd Aguardando">sendo aberta</span> {tag}</div>
                          <div className="d">{maqNome(nv!.maquinaNome ?? '', nv!.maquinaAbrev)} · {nv!.manutencao} {nv!.atendimento === 'Externo' ? 'externa' : 'interna'} · {GRAV[nv!.gravidade ?? 0] ?? ''} · {SERV[nv!.servico ?? 0] ?? ''}</div>
                        </div>
                      )}
                    </div>
                    {itens.length || g.pend.length ? (
                      <table>
                        <thead><tr><th>Código</th><th>Peça</th><th className="r">Qtd</th><th>Retirado por</th><th>Situação</th><th /></tr></thead>
                        <tbody>
                          {itens.map((i) => {
                            const c = confMode ? conf.get(i.key) : undefined;
                            return (
                              <tr key={i.key}>
                                <td>{i.codigo}</td><td>{i.produto}</td><td className="r">{qf(i.qtd)}</td><td>{i.func}</td>
                                <td>{!confMode ? <span className="bd Lançado">Lançado</span> : c ? <><span className="bd Conf">Retirada confirmada</span><div className="hint">{c.porNome} · {hora(c.em)}</div></> : <span className="bd Aguardando">A confirmar</span>}</td>
                                <td className="r">{confMode && !jaLib ? (c
                                  ? <button className="btn sm" type="button" disabled={ocupados.has(i.key)} onClick={() => toggleConf(i.key)}>Desfazer</button>
                                  : <button className="btn sm ok" type="button" disabled={ocupados.has(i.key)} onClick={() => toggleConf(i.key)}>Confirmar retirada</button>) : null}</td>
                              </tr>
                            );
                          })}
                          {g.pend.map((p) => (
                            <tr key={p.id}>
                              <td>{p.codigo}</td><td>{p.produto}{p.tipo === 'alteracao' ? ` (alteração: ${qf(p.qtdAnterior ?? 0)} → ${qf(p.qtdNova ?? 0)})` : ''}</td><td className="r">{qf(p.qtd)}</td><td>{p.funcNome}</td>
                              <td><span className={`bd ${p.status}`}>{p.status}</span>{confMode ? <div className="hint">Ainda não lançado no Tecnicon</div> : null}</td>
                              <td className="r">{p.tipo === 'consumo' && podeAlterar(p) ? <button className="btn sm" type="button" onClick={() => setAlt(p)}>Alterar</button> : null}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : <div className="hint" style={{ padding: '0 16px 14px' }}>Sem itens registrados.</div>}
                  </div>
                );
              })}
            </div>
            {confMode ? (
              <div className="fin">
                <span className="hint">{prontas.length ? `${prontas.length} OS com todos os itens confirmados. As que têm item não confirmado continuam abertas.` : 'Nenhuma OS nova com todos os itens confirmados.'}</span>
                <button className="btn ok lg" type="button" disabled={!prontas.length} onClick={abrirFinalizar}>Finalizar e liberar baixas confirmadas{prontas.length ? ` (${prontas.length})` : ''}</button>
              </div>
            ) : null}
          </section>
        )}
      </main>

      <datalist id="dlPec">{(ref?.pecas ?? []).map((p) => <option key={p[0]} value={p[0]}>{p[2]}</option>)}</datalist>
      <datalist id="dlMaq">{(ref?.maquinas ?? []).map((m) => <option key={m[0]} value={`${m[0]} - ${maqRotulo(m)}`} />)}</datalist>
      <div id="toast">{toasts.map((t) => <div key={t.id} className={`tt ${t.k ?? ''}`} role="status">{t.m}</div>)}</div>

      {alt ? <ModalAlterar p={alt} disp={disponivel(alt.codigo)} destNome={destNome(alt)} onFechar={() => setAlt(null)} onSalvo={async (msg) => { toast(msg, 'ok'); setAlt(null); await carregarEstado(); }} toast={toast} /> : null}
      {finalizando ? (
        <div className="modal-w" onMouseDown={(e) => { if (e.target === e.currentTarget) setFinalizando(false); }}>
          <div className="modal">
            <h3>Finalizar e liberar baixas</h3>
            <p className="sub">Estas OS têm todos os itens confirmados e serão fechadas no Tecnicon pelo sistema. As demais continuam abertas.</p>
            <div className="list">{prontas.map((g) => (
              <div className="it" key={g.os!.numero}><div className="t">OS {g.os!.numero} · {g.os!.maquina}</div><div className="m">{g.os!.itens.length} item(ns) · {brl(g.os!.valor)}</div></div>
            ))}</div>
            <div className="foot" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
              <button className="btn" type="button" onClick={() => setFinalizando(false)}>Cancelar</button>
              <button className="btn ok" type="button" onClick={liberar}>Liberar {prontas.length} OS</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ModalAlterar({ p, disp, destNome, onFechar, onSalvo, toast }: { p: PedidoV; disp: number; destNome: string; onFechar: () => void; onSalvo: (m: string) => void; toast: (m: string, k?: 'ok' | 'bad') => void }) {
  const [q, setQ] = useState(String(p.qtd));
  const [mot, setMot] = useState('');
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    const qn = Number(q.replace(',', '.'));
    if (!mot) { toast('Informe o motivo.', 'bad'); return; }
    if (!(qn >= 0) || qn === p.qtd) { toast('Informe uma quantidade diferente.', 'bad'); return; }
    if (qn > p.qtd && qn - p.qtd > disp) { toast('Saldo insuficiente para aumentar.', 'bad'); return; }
    setSalvando(true);
    try { await api('/api/consumo/alterar', { id: p.id, qtdNova: qn, motivo: mot, obs }); onSalvo(qn === 0 ? 'Item removido' : 'Alteração registrada'); }
    catch (x) { toast(`Erro: ${x instanceof ApiErro ? x.message : x}`, 'bad'); }
    setSalvando(false);
  }
  return (
    <div className="modal-w" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal">
        <h3>Alterar retirada</h3>
        <p className="sub">{p.produto} · {qf(p.qtd)} {p.un} · {destNome}</p>
        <div className="f">
          <label className="l">Nova quantidade<input className="i" type="number" min="0" step="any" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label className="l">Motivo *<select className="i" value={mot} onChange={(e) => setMot(e.target.value)}><option value="" />{MOTIVOS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="l full">Observação<input className="i" maxLength={120} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
          <p className="hint full" style={{ margin: 0 }}>Quantidade 0 remove o item.{p.status === 'Lançado' ? ' Como já foi lançado no Tecnicon, a alteração será feita lá pelo sistema.' : ''}</p>
        </div>
        <div className="foot" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
          <button className="btn" type="button" onClick={onFechar}>Cancelar</button>
          <button className="btn p" type="button" disabled={salvando} onClick={salvar}>Salvar</button>
        </div>
      </div>
    </div>
  );
}
