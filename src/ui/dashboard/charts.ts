/* Desenhos D3 do Dashboard Comercial, portados de referencia/dashboard-comercial/index.html
   (K3.anel, donut, vendedores, subgrupos, k3Barras, taxa-subgrupo, itens). */
import * as d3 from 'd3';
import { brl as brlF, curto, pct } from '@/lib/format';

const brl = (v: number) => brlF(v).replace(/\u00a0/g, ' ');
const num = (v: number) => pct(v).slice(0, -1);
type Sel = d3.Selection<SVGSVGElement, unknown, null, undefined>;

function tip(el: HTMLElement) {
  const t = document.createElement('div');
  t.className = 'k3-tip';
  el.appendChild(t);
  return {
    show(linhas: string[], ev: MouseEvent) {
      t.replaceChildren(...linhas.map((l) => { const d = document.createElement('div'); d.textContent = l; return d; }));
      t.style.display = 'block';
      const r = el.getBoundingClientRect();
      let x = ev.clientX - r.left + 12;
      const y = ev.clientY - r.top + 12;
      if (x + t.offsetWidth > el.clientWidth) x = Math.max(0, ev.clientX - r.left - t.offsetWidth - 12);
      t.style.left = `${x}px`; t.style.top = `${y}px`;
    },
    hide() { t.style.display = 'none'; },
  };
}

function largura(svg: Sel, textos: string[]) {
  let w = 0;
  const g = svg.append('g');
  textos.forEach((s) => { const t = g.append('text').text(s); w = Math.max(w, t.node()!.getComputedTextLength() || s.length * 7); });
  g.remove();
  return w;
}

let gid = 0;
function grad(svg: Sel, id: string, x2: number, y2: number, paradas: [number, string, number?][]) {
  const uid = `${id}-${++gid}`;
  const g = svg.append('defs').append('linearGradient').attr('id', uid).attr('x1', 0).attr('y1', 0).attr('x2', x2).attr('y2', y2);
  paradas.forEach(([o, c, op]) => g.append('stop').attr('offset', o).attr('stop-color', c).attr('stop-opacity', op ?? 1));
  return `url(#${uid})`;
}

export function vazio(el: HTMLElement, msg: string) {
  const p = document.createElement('div');
  p.className = 'k3-falha';
  p.textContent = msg;
  el.replaceChildren(p);
}

export function anel(el: HTMLElement, valor: number, cor2: string, tamanhoMax: number, linhas: string[]) {
  el.replaceChildren();
  const size = Math.min(el.clientWidth || 100, tamanhoMax), r = size / 2, esp = Math.max(8, size * 0.11);
  const svg = d3.select(el).append('svg').attr('width', size).attr('height', size).style('margin', '0 auto').attr('role', 'img').attr('aria-label', `Anel de ${num(valor)}%`);
  const fill = grad(svg, 'k3-anel', 1, 1, [[0, '#b9ff5e'], [1, cor2]]);
  const g = svg.append('g').attr('transform', `translate(${r},${r})`);
  const arc = d3.arc<{ startAngle: number; endAngle: number }>().innerRadius(r - esp).outerRadius(r).cornerRadius(esp / 2);
  g.append('path').attr('d', arc({ startAngle: 0, endAngle: 2 * Math.PI })).style('fill', 'rgba(255,255,255,.85)');
  g.append('path').attr('d', arc({ startAngle: 0, endAngle: 2 * Math.PI * Math.max(0, Math.min(1, valor / 100)) })).style('fill', fill);
  const t = tip(el);
  svg.on('mousemove', (ev: MouseEvent) => t.show(linhas, ev)).on('mouseleave', () => t.hide());
}

export function donut(el: HTMLElement, m: { percentual: number; faturado: number; meta: number }, oc: { taxa: number } | null) {
  const size = Math.min(el.clientWidth || 220, 290), R = size / 2;
  el.replaceChildren();
  const svg = d3.select(el).append('svg').attr('width', size).attr('height', size).style('margin', '0 auto').attr('role', 'img')
    .attr('aria-label', `Anéis concêntricos: ${num(m.percentual)}% da meta${oc ? ` e ${num(oc.taxa)}% de taxa geral das máquinas` : ''}`);
  const gMeta = grad(svg, 'k3-g-meta', 1, 1, [[0, '#b9ff5e'], [0.6, '#14b552'], [1, '#0e9a62']]);
  const gOc = grad(svg, 'k3-g-oc', 1, 1, [[0, '#14b552'], [1, '#2f6fe0']]);
  const g = svg.append('g').attr('transform', `translate(${R},${R})`);
  const aneis = [
    { r1: R, r2: R * 0.84, v: m.percentual, fill: m.percentual >= 100 ? '#b9ff5e' : gMeta },
    { r1: R * 0.76, r2: R * 0.66, v: oc ? oc.taxa : 0, fill: gOc },
    { r1: R * 0.58, r2: R * 0.54, v: 0, fill: 'none' },
  ];
  for (const a of aneis) {
    const arc = d3.arc<{ startAngle: number; endAngle: number }>().innerRadius(a.r2).outerRadius(a.r1).cornerRadius((a.r1 - a.r2) / 2);
    g.append('path').attr('d', arc({ startAngle: 0, endAngle: 2 * Math.PI })).style('fill', 'rgba(255,255,255,.14)');
    if (a.v > 0) g.append('path').attr('d', arc({ startAngle: 0, endAngle: 2 * Math.PI * Math.min(1, a.v / 100) })).style('fill', a.fill);
  }
  const t = tip(el);
  svg.on('mousemove', (ev: MouseEvent) => t.show([`Meta: ${num(m.percentual)}%`, `Faturado ${brl(m.faturado)}`, `Meta ${brl(m.meta)}`, ...(oc ? [`Taxa geral das máquinas ${num(oc.taxa)}%`] : [])], ev))
    .on('mouseleave', () => t.hide());
}

export function vendedores(el: HTMLElement, rows: { vendedor: string; valor: number }[], meta: number) {
  el.replaceChildren();
  if (!rows.length) { vazio(el, 'Sem faturamento de vendedores no período.'); return; }
  const max = d3.max(rows, (r) => r.valor)!;
  const teto = max <= meta ? meta : Math.ceil(max / 1e6) * 1e6;
  const W = el.clientWidth || 600;
  const svg = d3.select(el).append('svg').attr('width', W).attr('role', 'img').attr('aria-label', `Linha com o faturamento de cada vendedor no período, teto ${curto(teto)}`);
  const area = grad(svg, 'k3-g-area', 0, 1, [[0, '#b9ff5e', 0.95], [1, '#14b552', 0.15]]);
  const y = d3.scaleLinear().domain([Math.min(0, d3.min(rows, (r) => r.valor)!), teto]);
  const ticks = y.ticks(5);
  const ml = largura(svg, ticks.map(curto)) + 12;
  const nomes = rows.map((r) => r.vendedor);
  const larguraNome = largura(svg, nomes);
  const passo = (W - ml - 20) / Math.max(1, nomes.length);
  const girar = larguraNome + 8 > passo;
  const mb = girar ? larguraNome * 0.6 + 24 : 28;
  const H = 290 + (girar ? mb - 28 : 0);
  svg.attr('height', H);
  const x = d3.scalePoint<string>().domain(nomes).range([ml + 16, W - 30]).padding(0.3);
  y.range([H - mb, 24]);
  svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(-(W - ml - 10)).tickFormat((v) => curto(Number(v))))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('text').attr('x', -8));
  const ax = svg.append('g').attr('transform', `translate(0,${H - mb})`).call(d3.axisBottom(x).tickSize(0)).call((g) => g.select('.domain').remove());
  ax.selectAll('text').attr('dy', '1em');
  if (girar) ax.selectAll('text').attr('text-anchor', 'end').attr('transform', 'rotate(-35)').attr('dx', '-0.4em');
  const y0 = y(Math.max(0, y.domain()[0]));
  svg.append('path').datum(rows).attr('d', d3.area<{ vendedor: string; valor: number }>().x((r) => x(r.vendedor)!).y0(y0).y1((r) => y(r.valor))).style('fill', area);
  svg.append('path').datum(rows).attr('d', d3.line<{ vendedor: string; valor: number }>().x((r) => x(r.vendedor)!).y((r) => y(r.valor))).style('fill', 'none').style('stroke', '#b9ff5e').style('stroke-width', 2);
  svg.append('line').attr('x1', ml).attr('x2', W - 10).attr('y1', y(meta)).attr('y2', y(meta)).style('stroke', '#fff').style('stroke-dasharray', '5 4').style('opacity', 0.8);
  svg.append('text').attr('class', 'k3-val').attr('x', W - 12).attr('y', y(meta) - 6).attr('text-anchor', 'end').text(`Meta do período ${curto(meta)}`);
  const t = tip(el);
  const pts = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x(r.vendedor)},${y(r.valor)})`);
  pts.append('circle').attr('r', 5.5).style('fill', '#fff').style('stroke', '#2f6fe0').style('stroke-width', 2.5);
  pts.append('text').attr('class', 'k3-val').attr('y', -11).attr('text-anchor', 'middle').text((r) => curto(r.valor));
  pts.append('circle').attr('r', 14).style('fill', 'transparent')
    .on('mousemove', (ev: MouseEvent, r) => t.show([r.vendedor, brl(r.valor), `${num((r.valor / meta) * 100)}% da meta do período`], ev))
    .on('mouseleave', () => t.hide());
}

export function subgrupos(el: HTMLElement, rows: { subgrupo: string; valor: number; maquina: boolean }[]) {
  el.replaceChildren();
  if (!rows.length) { vazio(el, 'Sem faturamento no período.'); return; }
  const max = d3.max(rows, (r) => r.valor)!;
  const teto = max <= 0 ? 1 : max <= 1e6 ? Math.ceil(max / 1e5) * 1e5 : Math.ceil(max / 1e6) * 1e6;
  const W = el.clientWidth || 800;
  const svg = d3.select(el).append('svg').attr('width', W).attr('role', 'img').attr('aria-label', 'Colunas com o faturamento de cada subgrupo no período');
  const col = grad(svg, 'k3-g-col', 0, 1, [[0, '#b9ff5e'], [1, '#0f9e47']]);
  const y = d3.scaleLinear().domain([Math.min(0, d3.min(rows, (r) => r.valor)!), teto]);
  const ticks = y.ticks(5);
  const ml = largura(svg, ticks.map(curto)) + 12;
  const lnome = largura(svg, rows.map((r) => r.subgrupo));
  const mb = lnome * 0.72 + 16;
  const H = 260 + mb;
  svg.attr('height', H);
  y.range([H - mb, 20]);
  const x = d3.scaleBand<string>().domain(rows.map((r) => r.subgrupo)).range([ml, W - 10]).padding(0.3);
  svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(-(W - ml - 10)).tickFormat((v) => curto(Number(v))))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('text').attr('x', -8));
  const ax = svg.append('g').attr('transform', `translate(0,${H - mb})`).call(d3.axisBottom(x).tickSize(0)).call((g) => g.select('.domain').remove());
  ax.selectAll('text').attr('text-anchor', 'end').attr('transform', 'rotate(-45)').attr('dx', '-0.5em').attr('dy', '0.6em');
  const t = tip(el);
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x(r.subgrupo)!).attr('width', x.bandwidth())
    .attr('y', (r) => y(Math.max(0, r.valor))).attr('height', (r) => Math.abs(y(r.valor) - y(0)))
    .style('fill', (r) => (r.maquina ? col : 'rgba(255,255,255,.35)'))
    .on('mousemove', (ev: MouseEvent, r) => t.show([r.subgrupo, brl(r.valor)], ev)).on('mouseleave', () => t.hide());
  if (x.bandwidth() >= 34) {
    svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'k3-val')
      .attr('x', (r) => x(r.subgrupo)! + x.bandwidth() / 2).attr('y', (r) => y(Math.max(0, r.valor)) - 5).attr('text-anchor', 'middle').text((r) => curto(r.valor));
  }
}

type Cfg<R> = {
  id: string; aria: string; nome: (r: R) => string; rotulo: (r: R) => string; fim: (r: R) => number; max: number; ref: number | null;
  tick: (v: number) => string;
  barras: (svg: Sel, x: d3.ScaleLinear<number, number>, y: d3.ScaleBand<string>, t: ReturnType<typeof tip>, fill: string) => void;
};
function barras<R>(el: HTMLElement, rows: R[], cfg: Cfg<R>) {
  el.replaceChildren();
  const W = el.clientWidth || 700;
  const svg = d3.select(el).append('svg').attr('width', W).attr('role', 'img').attr('aria-label', cfg.aria);
  const fill = grad(svg, `k3-g-bar-${cfg.id}`, 1, 0, [[0, '#0f9e47'], [1, '#b9ff5e']]);
  const ml = Math.min(W * 0.45, largura(svg, rows.map(cfg.nome)) + 12);
  const mr = largura(svg, rows.map(cfg.rotulo)) + 10;
  const linha = 28, H = rows.length * linha + 34;
  svg.attr('height', H);
  const x = d3.scaleLinear().domain([0, cfg.max]).range([ml, W - mr]);
  const y = d3.scaleBand<string>().domain(rows.map(cfg.nome)).range([10, H - 24]).padding(0.25);
  svg.append('g').attr('transform', `translate(0,${H - 24})`)
    .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - ml - mr) / 90))).tickSize(-(H - 34)).tickFormat((v) => cfg.tick(Number(v))))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('text').attr('y', 8));
  svg.append('g').selectAll('text').data(rows).join('text').attr('x', ml - 8).attr('y', (r) => y(cfg.nome(r))! + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(cfg.nome);
  const t = tip(el);
  cfg.barras(svg, x, y, t, fill);
  svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'k3-val')
    .attr('x', (r) => x(Math.min(cfg.max, cfg.fim(r))) + 6).attr('y', (r) => y(cfg.nome(r))! + y.bandwidth() / 2).attr('dy', '0.35em').text(cfg.rotulo);
  if (cfg.ref != null) svg.append('line').attr('x1', x(cfg.ref)).attr('x2', x(cfg.ref)).attr('y1', 6).attr('y2', H - 24).style('stroke', '#fff').style('stroke-dasharray', '5 4').style('opacity', 0.8);
}

export function taxaSubgrupo(el: HTMLElement, rows: { subgrupo: string; faturado: number; capacidade: number; taxa: number }[]) {
  if (!rows.length) { vazio(el, 'Sem capacidade cadastrada.'); return; }
  const max = Math.max(100, d3.max(rows, (r) => r.taxa) ?? 0);
  barras(el, rows, {
    id: 'taxa', aria: 'Barras com a taxa de faturamento de cada subgrupo sobre sua capacidade',
    nome: (r) => r.subgrupo, rotulo: (r) => `${num(r.taxa)}%`, fim: (r) => Math.max(0, r.taxa), max, ref: 100, tick: (v) => `${v}%`,
    barras: (svg, x, y, t, fill) => {
      svg.append('g').selectAll('rect').data(rows).join('rect')
        .attr('x', x(0)).attr('y', (r) => y(r.subgrupo)!).attr('height', y.bandwidth()).attr('rx', 2).attr('width', (r) => Math.max(0, x(Math.max(0, r.taxa)) - x(0)))
        .style('fill', fill)
        .on('mousemove', (ev: MouseEvent, r) => t.show([r.subgrupo, `Taxa ${num(r.taxa)}%`, `Faturado ${brl(r.faturado)}`, `Pode faturar ${brl(r.capacidade)}`], ev))
        .on('mouseleave', () => t.hide());
    },
  });
}

export function itens(el: HTMLElement, rows: { item: string; quantidade: number; capacidade: number; faturado: number; taxa: number }[]) {
  if (!rows.length) { vazio(el, 'Sem itens com capacidade cadastrada.'); return; }
  const max = d3.max(rows, (r) => Math.max(r.capacidade, r.faturado)) || 1;
  barras(el, rows, {
    id: 'itens', aria: 'Barras com a capacidade e o faturado dos 15 itens de maior capacidade de retorno',
    nome: (r) => r.item, rotulo: (r) => `${num(r.taxa)}% · ${curto(r.faturado)}`, fim: (r) => Math.max(r.capacidade, r.faturado), max, ref: null, tick: curto,
    barras: (svg, x, y, t, fill) => {
      const g = svg.append('g').selectAll('g').data(rows).join('g');
      g.append('rect').attr('x', x(0)).attr('y', (r) => y(r.item)!).attr('height', y.bandwidth()).attr('rx', 2).attr('width', (r) => x(r.capacidade) - x(0)).style('fill', 'rgba(255,255,255,.22)');
      g.append('rect').attr('x', x(0)).attr('y', (r) => y(r.item)! + y.bandwidth() * 0.2).attr('height', y.bandwidth() * 0.6).attr('rx', 2).attr('width', (r) => Math.max(0, x(Math.max(0, r.faturado)) - x(0))).style('fill', fill);
      g.append('rect').attr('x', x(0)).attr('y', (r) => y(r.item)!).attr('height', y.bandwidth()).attr('width', (r) => x(Math.max(r.capacidade, r.faturado)) - x(0)).style('fill', 'transparent')
        .on('mousemove', (ev: MouseEvent, r) => t.show([r.item, `${r.quantidade} unidades`, `Faturado ${brl(r.faturado)}`, `Pode faturar ${brl(r.capacidade)}`, `Taxa ${num(r.taxa)}%`], ev))
        .on('mouseleave', () => t.hide());
    },
  });
}
