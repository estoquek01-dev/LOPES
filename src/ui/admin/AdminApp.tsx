'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiErro } from '../api';
import { dataBR, dataHoraBR } from '@/lib/format';

type U = { id: number; login: string; nome: string; codFuncionario: number | null; perfis: string[]; confLivre: boolean; ativo: boolean; temSenha: boolean; trocarSenha: boolean; ultimoLogin: string | null };
type Cr = { id: number; maquinaCod: number | null; grupo: number | null; cr: number };
type Ex = { id: number; rotina: string; inicio: string; fim: string | null; status: string; resumo: string };
type Estado = { dia: string; usuarios: U[]; cr: Cr[]; execucoes: Ex[]; token: { token: string; porUsuario: Record<string, string>; liberarAgora: boolean; geradoPor: string; geradoEm: string } | null };
const PERFIS = ['estoque', 'consumo', 'comercial', 'admin'];
const VAZIO = { id: undefined as number | undefined, login: '', nome: '', cod: '', perfis: ['consumo'], confLivre: false, ativo: true };

export function AdminApp() {
  const [e, setE] = useState<Estado | null>(null);
  const [msg, setMsg] = useState<{ t: string; k: 'ok' | 'bad' } | null>(null);
  const [form, setForm] = useState(VAZIO);
  const [crF, setCrF] = useState({ tipo: 'maquinaCod', valor: '', cr: '' });
  const [segredo, setSegredo] = useState<string | null>(null);

  const carregar = useCallback(async () => { try { setE(await api<Estado>('/api/admin/estado')); } catch (x) { if (x instanceof ApiErro && x.status === 403) location.href = '/'; } }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const acao = async (a: string, body: object, ok?: string) => {
    try { const r = await api<Record<string, unknown>>(`/api/admin/${a}`, body); if (ok) setMsg({ t: ok, k: 'ok' }); await carregar(); return r; }
    catch (x) { setMsg({ t: x instanceof ApiErro ? x.message : 'Erro.', k: 'bad' }); return null; }
  };

  if (!e) return null;
  const estoquistas = e.usuarios.filter((u) => u.perfis.includes('estoque') && u.codFuncionario != null);
  return (
    <>
      <header className="top"><div className="top-in">
        <img src="/img/logo-k3.png" alt="K3 Locações" />
        <h1>Administração</h1>
        <div className="sp" />
        <div className="usr"><a href="/consumo"><button type="button">Consumo</button></a><a href="/dashboard"><button type="button">Dashboard</button></a></div>
      </div></header>
      <main>
        {msg ? <div className={`note ${msg.k === 'ok' ? 'ok' : 'bad'}`} style={{ marginBottom: 14 }}>{msg.t}</div> : null}
        {segredo ? <div className="note warn" style={{ marginBottom: 14 }}>Senha temporária (mostrada só agora; o usuário troca no primeiro acesso): <b style={{ fontSize: 18, letterSpacing: '.06em' }}>{segredo}</b> <button className="btn sm" onClick={() => setSegredo(null)}>Ocultar</button></div> : null}
        <div className="grid">
          <div className="card">
            <h2>Token de confirmação · {e.dia.split('-').reverse().join('/')}</h2>
            <p className="sub">{e.token ? `Gerado por ${e.token.geradoPor} às ${dataBR(e.token.geradoEm).slice(6)}.` : 'Nenhum token gerado hoje.'}</p>
            <div className="foot">
              <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '.2em' }}>{e.token?.token ?? '——————'}</span>
              <button className="btn p" onClick={() => acao('gerar-token', {}, 'Token do dia gerado.')}>Gerar token do dia</button>
            </div>
            <h3 style={{ margin: '18px 0 8px', fontSize: 15 }}>Tokens por usuário</h3>
            <div className="list">
              {estoquistas.map((u) => (
                <div className="it" key={u.id}>
                  <div className="t">{u.nome}</div>
                  <div className="m">cód. {u.codFuncionario}{e.token?.porUsuario?.[String(u.codFuncionario)] ? ` · token pessoal ${e.token.porUsuario[String(u.codFuncionario)]}` : ''}</div>
                  <div className="a"><button className="btn sm" onClick={() => acao('token-usuario', { cod: u.codFuncionario }, 'Token pessoal gerado.')}>Gerar token pessoal</button></div>
                </div>
              ))}
            </div>
            <div className="foot" style={{ marginTop: 14 }}>
              <span className="hint">{e.token?.liberarAgora ? 'Conferência liberada antes das 18h10 hoje.' : 'Conferência abre às 18h10.'}</span>
              <button className="btn" onClick={() => acao('liberar-agora', { valor: !e.token?.liberarAgora }, 'Atualizado.')}>{e.token?.liberarAgora ? 'Voltar ao horário normal' : 'Liberar conferência agora'}</button>
            </div>
          </div>

          <div className="card">
            <h2>Centro de Resultado das OS</h2>
            <p className="sub">CR usado ao abrir OS: por máquina (prioridade) ou por grupo. Só 95 ou de 107 a 126. Sem CR mapeado, o pedido fica em erro.</p>
            <form className="f" onSubmit={(ev) => { ev.preventDefault(); acao('cr', { [crF.tipo]: Number(crF.valor), cr: Number(crF.cr) }, 'CR salvo.'); }}>
              <label className="l">Por<select className="i" value={crF.tipo} onChange={(x) => setCrF({ ...crF, tipo: x.target.value })}><option value="maquinaCod">Máquina (código)</option><option value="grupo">Grupo</option></select></label>
              <label className="l">Código<input className="i" inputMode="numeric" value={crF.valor} onChange={(x) => setCrF({ ...crF, valor: x.target.value })} /></label>
              <label className="l">CR<input className="i" inputMode="numeric" value={crF.cr} onChange={(x) => setCrF({ ...crF, cr: x.target.value })} /></label>
              <div className="l" style={{ justifyContent: 'flex-end' }}><button className="btn p" type="submit">Salvar CR</button></div>
            </form>
            <div className="list" style={{ marginTop: 12 }}>
              {e.cr.map((c) => (
                <div className="it" key={c.id}><div className="t">{c.maquinaCod ? `Máquina ${c.maquinaCod}` : `Grupo ${c.grupo}`} → CR {c.cr}</div><div className="a"><button className="btn sm" onClick={() => acao('cr-remover', { id: c.id }, 'Removido.')}>Remover</button></div></div>
              ))}
            </div>
          </div>
        </div>

        <div className="card" style={{ marginTop: 20 }}>
          <h2>Usuários</h2>
          <form className="f" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))', marginBottom: 14 }} onSubmit={async (ev) => {
            ev.preventDefault();
            if (await acao('usuario', { ...form, cod: form.cod === '' ? null : Number(form.cod) }, 'Usuário salvo.')) setForm(VAZIO);
          }}>
            <label className="l">Login<input className="i" value={form.login} onChange={(x) => setForm({ ...form, login: x.target.value })} placeholder="nome.sobrenome" /></label>
            <label className="l">Nome<input className="i" value={form.nome} onChange={(x) => setForm({ ...form, nome: x.target.value })} /></label>
            <label className="l">Cód. Tecnicon<input className="i" value={form.cod} onChange={(x) => setForm({ ...form, cod: x.target.value })} /></label>
            <div className="l">Perfis<div className="chips">{PERFIS.map((p) => (
              <button key={p} type="button" className={form.perfis.includes(p) ? 'on' : ''} onClick={() => setForm({ ...form, perfis: form.perfis.includes(p) ? form.perfis.filter((x) => x !== p) : [...form.perfis, p] })}>{p}</button>
            ))}</div></div>
            <label className="l"><span><input type="checkbox" checked={form.confLivre} onChange={(x) => setForm({ ...form, confLivre: x.target.checked })} /> Conferência a qualquer hora</span></label>
            <label className="l"><span><input type="checkbox" checked={form.ativo} onChange={(x) => setForm({ ...form, ativo: x.target.checked })} /> Ativo</span></label>
            <div className="l" style={{ gridColumn: 'span 2', flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              {form.id ? <button className="btn" type="button" onClick={() => setForm(VAZIO)}>Cancelar</button> : null}
              <button className="btn p" type="submit">{form.id ? 'Salvar alterações' : 'Criar usuário'}</button>
            </div>
          </form>
          <div className="list">
            {e.usuarios.map((u) => (
              <div className="it" key={u.id}>
                <div className="t">{u.nome} <span className="muted">· {u.login}</span></div>
                <div className="m">cód. {u.codFuncionario ?? '—'} · {u.perfis.join(', ')}{u.confLivre ? ' · conferência a qualquer hora' : ''}{!u.ativo ? ' · INATIVO' : ''}{!u.temSenha ? ' · sem senha' : u.trocarSenha ? ' · troca pendente' : ''}{u.ultimoLogin ? ` · último acesso ${dataBR(u.ultimoLogin)}` : ''}</div>
                <div className="a" style={{ flexDirection: 'row' }}>
                  <button className="btn sm" onClick={() => setForm({ id: u.id, login: u.login, nome: u.nome, cod: u.codFuncionario == null ? '' : String(u.codFuncionario), perfis: u.perfis, confLivre: u.confLivre, ativo: u.ativo })}>Editar</button>
                  <button className="btn sm" onClick={async () => { const r = await acao('senha', { id: u.id }); if (r) setSegredo(String(r.senhaTemporaria)); }}>Gerar senha temporária</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ marginTop: 20 }}>
          <h2>Rotinas (últimas 100 execuções)</h2>
          <div className="list">
            {e.execucoes.length ? e.execucoes.map((x) => (
              <div className="it" key={x.id}>
                <div className="t">{x.rotina} <span className="muted">· {dataHoraBR(x.inicio)}</span></div>
                <div className="m">{x.resumo}</div>
                <div className="a"><span className={`bd ${x.status === 'OK' ? 'Lançado' : x.status === 'Erro' ? 'Erro' : 'Processando'}`}>{x.status}</span></div>
              </div>
            )) : <div className="empty">Nenhuma execução registrada.</div>}
          </div>
        </div>
      </main>
    </>
  );
}
