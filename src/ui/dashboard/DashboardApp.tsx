'use client';
/* Dashboard Comercial: estrutura de referencia/dashboard-comercial/index.html, dados da API do app. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiErro } from '../api';
import { brl as brlF, dataHoraBR, pct, rotuloMes } from '@/lib/format';
import { atalho, type Atalho } from '@/lib/dashboard/calc';
import type { DadosDashboard } from '@/server/dashboard';
import * as C from './charts';

const brl = (v: number) => brlF(v).replace(/\u00a0/g, ' ');
const PRESETS: [Atalho, string][] = [['atual', 'Mês atual'], ['anterior', 'Mês anterior'], ['ano', 'Ano atual'], ['anoant', 'Ano anterior'], ['tudo', 'Tudo']];
const NAV: [string, string, React.ReactNode][] = [
  ['card-meta', 'Meta', <svg key="m" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="#fff" strokeWidth="2" /><circle cx="8" cy="8" r="2" fill="#fff" /></svg>],
  ['card-vendedor', 'Vendedores', <svg key="v" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="#fff" /><path d="M2 15c0-4 3-6 6-6s6 2 6 6z" fill="#fff" /></svg>],
  ['card-subgrupo', 'Subgrupos', <svg key="s" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="8" width="3" height="7" fill="#fff" /><rect x="6" y="3" width="3" height="12" fill="#fff" /><rect x="11" y="6" width="3" height="9" fill="#fff" /></svg>],
  ['card-taxa-subgrupo', 'Taxa por subgrupo', <svg key="t" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14L14 2M4 4h.01M12 12h.01" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></svg>],
  ['card-itens', 'Top 15 itens', <svg key="i" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l2 4.5 5 .5-3.7 3.3 1 4.9L8 11.8 3.7 14.2l1-4.9L1 6l5-.5z" fill="#fff" /></svg>],
];

export function DashboardApp() {
  const [d, setD] = useState<DadosDashboard | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [per, setPer] = useState<{ ini?: string; fim?: string }>({});
  const [nome, setNome] = useState('');
  const refs = {
    vend: useRef<HTMLDivElement>(null), donut: useRef<HTMLDivElement>(null), sub: useRef<HTMLDivElement>(null),
    taxa: useRef<HTMLDivElement>(null), itens: useRef<HTMLDivElement>(null),
    m0: useRef<HTMLDivElement>(null), m1: useRef<HTMLDivElement>(null), m2: useRef<HTMLDivElement>(null),
  };

  const carregar = useCallback(async (p: { ini?: string; fim?: string }) => {
    setStatus('loading');
    try {
      const q = new URLSearchParams();
      if (p.ini) q.set('ini', p.ini);
      if (p.fim) q.set('fim', p.fim);
      setD(await api<DadosDashboard>(`/api/dashboard?${q}`));
      setStatus('ok');
    } catch (x) { if (!(x instanceof ApiErro && (x.status === 401 || x.status === 428))) setStatus('error'); }
  }, []);

  useEffect(() => {
    api<{ usuario: { nome: string; perfis: string[] } }>('/api/me').then((r) => {
      if (!r.usuario.perfis.includes('comercial') && !r.usuario.perfis.includes('admin')) { location.href = '/'; return; }
      setNome(r.usuario.nome);
      carregar({});
    }).catch(() => {});
  }, [carregar]);

  const desenhar = useCallback(() => {
    const graficos = [refs.vend, refs.donut, refs.sub, refs.taxa, refs.itens].map((r) => r.current).filter(Boolean) as HTMLElement[];
    if (status === 'error') { graficos.forEach((el) => C.vazio(el, 'Não foi possível carregar os dados deste gráfico.')); return; }
    if (!d || status !== 'ok') return;
    if (refs.vend.current) C.vendedores(refs.vend.current, d.vendedores, d.meta.meta);
    if (refs.donut.current) C.donut(refs.donut.current, d.meta, d.ocupacao);
    if (refs.sub.current) C.subgrupos(refs.sub.current, d.subgrupos);
    if (refs.taxa.current) C.taxaSubgrupo(refs.taxa.current, d.taxas);
    if (refs.itens.current) C.itens(refs.itens.current, d.top15);
    [refs.m0, refs.m1, refs.m2].forEach((r, i) => {
      const it = d.top15[i];
      if (r.current) {
        if (it) C.anel(r.current, it.taxa, ['#2f6fe0', '#14b552', '#0b8f6a'][i], 110, [it.item, `Faturado ${brl(it.faturado)}`, `Pode faturar ${brl(it.capacidade)}`]);
        else r.current.replaceChildren();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, status]);

  useEffect(() => {
    desenhar();
    let t: ReturnType<typeof setTimeout>;
    const onR = () => { clearTimeout(t); t = setTimeout(desenhar, 150); };
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  }, [desenhar]);

  function aplicar(ini: string, fim: string) {
    if (ini > fim) [ini, fim] = [fim, ini];
    setPer({ ini, fim });
    carregar({ ini, fim });
  }

  async function sair() {
    await api('/api/auth/logout', {}).catch(() => {});
    location.href = '/dashboard/login';
  }

  const ok = status === 'ok' && d;
  const v = <T,>(fn: (x: DadosDashboard) => T, vazio: T | string = '—') => (ok ? fn(d!) : vazio);
  const ini = d?.periodo.ini ?? per.ini ?? '', fim = d?.periodo.fim ?? per.fim ?? '';
  const periodoTexto = d ? (ini === fim ? rotuloMes(ini) : `${rotuloMes(ini)} a ${rotuloMes(fim)}`) : '—';

  return (
    <div className="k3-wrap">
      <section className="k3-app">
        <aside className="k3-side">
          <div className="k3-brand"><svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><rect y="1" width="20" height="2.4" rx="1" fill="#fff" /><rect y="7" width="20" height="2.4" rx="1" fill="#fff" /><rect y="13" width="20" height="2.4" rx="1" fill="#fff" /></svg>Dashboard</div>
          <img className="k3-logo" src="/img/logo-k3-branco.png" alt="K3 Aluguel de Equipamentos" />
          <div className="k3-nome">{nome}</div>
          <nav className="k3-nav" aria-label="Seções">
            {NAV.map(([alvo, rot, ic]) => (
              <button key={alvo} type="button" onClick={() => document.getElementById(alvo)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{ic}{rot}</button>
            ))}
          </nav>
          <div className="k3-side-foot" aria-hidden="true"><span /><span style={{ width: '80%' }} /><span /><span style={{ width: '60%' }} /></div>
        </aside>

        <div className="k3-main">
          <div className="k3-top">
            <h1>Comercial K3 Locações</h1>
            <div className="k3-filtro">
              <label>De
                <select aria-label="Mês inicial" value={ini} onChange={(e) => aplicar(e.target.value, fim)}>
                  {(d?.meses ?? []).map((m) => <option key={m} value={m}>{rotuloMes(m)}</option>)}
                </select>
              </label>
              <label>Até
                <select aria-label="Mês final" value={fim} onChange={(e) => aplicar(ini, e.target.value)}>
                  {(d?.meses ?? []).map((m) => <option key={m} value={m}>{rotuloMes(m)}</option>)}
                </select>
              </label>
            </div>
            <button type="button" className="k3-btn k3-sair" onClick={sair}>Sair</button>
          </div>
          <div className="k3-presets">
            {PRESETS.map(([k, rot]) => {
              const par = atalho(k, d?.meses ?? []);
              return <button key={k} type="button" className="k3-btn k3-preset" aria-pressed={!!par && par[0] === ini && par[1] === fim} onClick={() => par && aplicar(par[0], par[1])}>{rot}</button>;
            })}
          </div>
          <p className="k3-resumo">
            Em <span>{periodoTexto}{d?.parcial ? ` (dados até o dia ${d.parcial.diasCobertos})` : ''}</span>, o faturamento foi de <b>{v((x) => brl(x.meta.faturado))}</b>, <b>{v((x) => pct(x.meta.percentual))}</b> da meta.
          </p>
          <p className="k3-nota">Atualizado em <span>{d?.atualizadoEm ? dataHoraBR(d.atualizadoEm) : '—'}</span></p>

          <div className="k3-grid">
            <div className="k3-card k3-s7" id="card-vendedor">
              <h3>Faturamento por vendedor</h3>
              <div className={`k3-chart${status === 'loading' ? ' dash-skeleton' : ''}`} ref={refs.vend}></div>
            </div>

            <div className="k3-card k3-s5" id="card-meta">
              <h3>Percentual atingido sobre a meta</h3>
              <div className="k3-meta-box">
                <div className="k3-donut-box">
                  <div className="k3-chart" style={{ minHeight: 200 }} ref={refs.donut}></div>
                  <div className="k3-donut-center"><span className="k3-big">{v((x) => pct(x.meta.percentual))}</span></div>
                </div>
                <div className="k3-legenda">
                  <div>Faturado<b>{v((x) => brl(x.meta.faturado))}</b></div>
                  <div className="k3-l3"><span>Meta do período ({v((x) => String(x.meta.meses))} {d?.meta.meses === 1 ? 'mês' : 'meses'})</span><b>{v((x) => brl(x.meta.meta))}</b></div>
                  <div className="k3-l3">Falta para a meta<b>{v((x) => brl(x.meta.falta))}</b></div>
                  <div className="k3-l2">Anel interno: taxa geral das máquinas<b>{v((x) => pct(x.ocupacao.taxa))}</b></div>
                </div>
              </div>
            </div>

            <div className="k3-card" id="card-subgrupo">
              <h3>Faturamento por subgrupo de máquinas</h3>
              <div className="k3-chart" style={{ minHeight: 340 }} ref={refs.sub}></div>
            </div>

            <div className="k3-card k3-s5" id="card-destaques">
              <h3>Taxa dos 3 itens de maior capacidade</h3>
              <p className="k3-desc">Faturado ÷ quanto o item pode faturar no período.</p>
              <div className="k3-mini-donuts">
                {[refs.m0, refs.m1, refs.m2].map((r, i) => (
                  <div className="k3-mini" key={i}>
                    <div className="k3-mini-ring"><div className="k3-chart" ref={r} /><b>{v((x) => (x.top15[i] ? pct(x.top15[i].taxa) : '—'))}</b></div>
                    <span>{v((x) => x.top15[i]?.item ?? '—')}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="k3-card k3-s7" id="card-taxa-subgrupo">
              <h3>Taxa de faturamento por subgrupo</h3>
              <p className="k3-desc">Faturado ÷ capacidade (máquinas em manutenção, para locação e em locação × valor mensal da tabela × meses). A linha marca 100%.</p>
              <div className="k3-chart" style={{ minHeight: 420 }} ref={refs.taxa}></div>
            </div>

            <div className="k3-card" id="card-itens">
              <h3>Top 15 itens com maior capacidade de retorno</h3>
              <p className="k3-desc">Ordenados pelo faturamento possível (quantidade × valor mensal). Barra clara = 100% do que o item pode faturar no período; barra verde = faturado.</p>
              <div className="k3-chart" style={{ minHeight: 460 }} ref={refs.itens}></div>
            </div>
          </div>

          <details id="notas">
            <summary>Como os números foram montados</summary>
            <ul>
              <li>Meta: R$ 650.000 por mês. Em um período de vários meses, a meta é R$ 650.000 × número de meses.</li>
              <li>Faturamento total: Total Geral do Resumo NF Saída por Período (somente receitas, considerando devoluções).</li>
              <li>Vendedores, subgrupos e itens: relatório Vendas por Marca/Vendedor/Subgrupo/Família/Cliente. Devoluções entram negativas, por isso um mês pode ter valor negativo.</li>
              <li>Quantidades: Auxílio ao Inventário dos locais 3 (manutenção), 14 (para locação) e 15 (em locação), saldo da última atualização, aplicado a todos os meses.</li>
              <li>Valor mensal: coluna Mensal (28d) da Tabela Comercial de 03/12/2026, sem descontos e sem seguro.</li>
              <li>Balancim fica fora da taxa por subgrupo: a tabela cobra conjuntos completos e o estoque registra as peças separadas, então não dá para contar quantos conjuntos existem.</li>
              <li>Ficaram sem valor por não estarem na tabela: plataformas articuladas de códigos 20039, 21340, 28776 e 32650, perfurador BFG520 (85335), placa VP18 (23009) e mangotes avulsos.</li>
            </ul>
          </details>
        </div>
      </section>
    </div>
  );
}
