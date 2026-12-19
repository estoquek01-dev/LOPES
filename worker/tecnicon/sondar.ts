/* Sondagem do Tecnicon real: só leitura (e, com --ensaio, escritas percorridas até antes de salvar e descartadas).
   Nunca toca no banco do app (não importa Prisma) e nunca grava credenciais nas capturas.
   Uso: npm run tecnicon:sondar -- [--passos a,b] [--saida pasta] [--ensaio [--maquina N] [--os N] [--produto N] [--qtd N] [--func N] [--cr N] [--ciof N]] */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErroLoginTecnicon, ErroTecnicon } from './adapter';
import { PlaywrightTecnicon, type ConfigTecnicon } from './playwright';
import { limpar, salvarCaptura } from './playwright/captura';

export const PASSOS_LEITURA = ['2304-16', '2304-3', '175', '2620', 'os-abertas', 'produtos-os'] as const;
export const PASSOS_ENSAIO = ['ensaio-criar-os', 'ensaio-incluir-produto', 'ensaio-consumo-interno', 'ensaio-fechar-os'] as const;

export interface DadosEnsaio { maquina?: number; os?: number; produto?: number; qtd?: number; func?: number; cr?: number; ciof?: number }
export interface OpcoesSondar {
  passos: string[];
  saida: string;
  ensaio?: boolean;
  dadosEnsaio?: DadosEnsaio;
  env?: Record<string, string | undefined>;
  agora?: Date;
}
export interface ResultadoPasso { passo: string; ok: boolean; mensagem: string }

const MSG_ENSAIO = /^Ensaio: .* preenchido e descartado, nada foi salvo$/;
const hojeSP = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(d);
const ymd = (d: Date) => hojeSP(d);

/** Pastas padrão: sondagem/AAAA-MM-DD_HHMM */
export function pastaPadrao(agora = new Date()) {
  const hm = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(agora).replace(':', '');
  return path.join('sondagem', `${hojeSP(agora)}_${hm}`);
}

function faltando(passo: string, d: DadosEnsaio): string[] {
  const exigidos: Record<string, Array<keyof DadosEnsaio>> = {
    'ensaio-criar-os': ['maquina'],
    'ensaio-incluir-produto': ['os', 'produto', 'qtd', 'func'],
    'ensaio-consumo-interno': ['produto', 'qtd', 'func'],
    'ensaio-fechar-os': ['os', 'func'],
  };
  return (exigidos[passo] ?? []).filter((k) => d[k] === undefined).map((k) => `--${k}`);
}

export async function sondar(o: OpcoesSondar): Promise<{ resultados: ResultadoPasso[]; relatorio: string }> {
  const env = o.env ?? process.env;
  const d = o.dadosEnsaio ?? {};
  const agora = o.agora ?? new Date();
  const ensaioPedido = o.passos.filter((p) => (PASSOS_ENSAIO as readonly string[]).includes(p));
  const desconhecidos = o.passos.filter((p) => !(PASSOS_LEITURA as readonly string[]).includes(p) && !ensaioPedido.includes(p));
  if (desconhecidos.length) throw new ErroTecnicon(`Passo desconhecido: ${desconhecidos.join(', ')}. Válidos: ${[...PASSOS_LEITURA, ...PASSOS_ENSAIO].join(', ')}`);
  if (ensaioPedido.length && !o.ensaio) throw new ErroTecnicon('Passos de ensaio só rodam com --ensaio');
  if (o.ensaio && env.TECNICON_ALLOW_WRITES === 'true') throw new ErroTecnicon('Ensaio recusado: TECNICON_ALLOW_WRITES está true. Desligue a escrita (false) antes de ensaiar.');

  const usuario = env.TECNICON_USUARIO ?? '', senha = env.TECNICON_SENHA ?? '';
  const segredos = [usuario, senha];
  let passoAtual = 'login';
  const anotacoes: string[] = [];
  const cfg: ConfigTecnicon = {
    url: env.TECNICON_URL ?? 'https://tecnicon.k3locacoes.com.br/Tecnicon/Portal',
    usuario, senha,
    permitirEscrita: false,
    ensaio: !!o.ensaio,
    capturar: async (nome, page) => {
      const c = await salvarCaptura(page, o.saida, `${passoAtual}__${nome}`, segredos);
      anotacoes.push(`- captura \`${c.arquivo}.png\` / \`.html\``, ...c.contagens.map((x) => `  - ${x.nome}: ${x.qtd}`));
    },
  };
  const tec = new PlaywrightTecnicon(cfg);
  await mkdir(o.saida, { recursive: true });

  const resultados: ResultadoPasso[] = [];
  const secoes: string[] = [];
  let osParaProdutos = d.os;
  const hoje = ymd(agora);
  const ini = `${hoje.slice(0, 7)}-01`;

  const executar = async (passo: string): Promise<string | void> => {
    const txt = async (r: Promise<string>) => { const t = await r; await writeFile(path.join(o.saida, `${passo}.txt`), limpar(t, segredos)); return `${t.length} caracteres lidos`; };
    const json = async (nome: string, v: unknown) => writeFile(path.join(o.saida, `${nome}.json`), limpar(JSON.stringify(v, null, 2), segredos));
    switch (passo) {
      case '2304-16': return txt(tec.relatorio2304(16, false));
      case '2304-3': return txt(tec.relatorio2304(3, true));
      case '175': return txt(tec.relatorio175(ini, hoje));
      case '2620': return txt(tec.relatorio2620(ini, hoje));
      case 'os-abertas': { const r = await tec.osAbertas(); osParaProdutos ??= r[0]?.numero; await json(passo, r); return `${r.length} OS abertas lidas`; }
      case 'produtos-os': {
        if (osParaProdutos === undefined) {
          const r = await tec.osAbertas();
          osParaProdutos = r[0]?.numero;
        }
        if (osParaProdutos === undefined) throw new ErroTecnicon('Nenhuma OS aberta para consultar produtos (use --os N)');
        const r = await tec.produtosDaOS(osParaProdutos);
        await json(passo, r);
        return `${r.length} produtos lidos na OS ${osParaProdutos}`;
      }
      case 'ensaio-criar-os':
        return tec.criarOS({ cmaq: d.maquina!, maquinaNome: '', cr: d.cr ?? 95, tarefa: 48, funcCod: d.func ?? 38, obs: 'ENSAIO - NAO SALVAR', gravidade: 1, urgencia: 2, tendencia: 1 }).then(() => { throw new ErroTecnicon('Ensaio terminou sem parar antes de salvar'); });
      case 'ensaio-incluir-produto': return tec.incluirProdutoOS(d.os!, { codigo: d.produto!, qtd: d.qtd!, funcCod: d.func! }).then(() => { throw new ErroTecnicon('Ensaio terminou sem parar antes de salvar'); });
      case 'ensaio-consumo-interno': return tec.consumoInterno({ ciof: d.ciof ?? 1001, cr: d.cr ?? 95, obs: 'ENSAIO - NAO SALVAR', item: { codigo: d.produto!, qtd: d.qtd!, funcCod: d.func! } }).then(() => { throw new ErroTecnicon('Ensaio terminou sem parar antes de salvar'); });
      case 'ensaio-fechar-os': return tec.fecharOS(d.os!, d.func!).then(() => { throw new ErroTecnicon('Ensaio terminou sem parar antes de salvar'); });
    }
  };

  try {
    passoAtual = 'menu';
    try { await tec.capturarMenu(); secoes.push(`## login e menu — OK`, ...anotacoes.splice(0), ''); }
    catch (e) {
      const m = limpar(e instanceof Error ? e.message : String(e), segredos);
      secoes.push(`## login e menu — falhou: ${m}`, '');
      resultados.push({ passo: 'login', ok: false, mensagem: m });
      // qualquer falha no primeiro login/menu aborta tudo: sem mais passos e sem novas tentativas de login
      return fechar(o, resultados, secoes, agora);
    }
    for (const passo of o.passos) {
      passoAtual = passo;
      const falta = faltando(passo, d);
      if (falta.length) { const m = `faltou ${falta.join(', ')}`; resultados.push({ passo, ok: false, mensagem: m }); secoes.push(`## ${passo} — falhou: ${m}`, ''); continue; }
      let r: ResultadoPasso;
      try {
        const msg = (await executar(passo)) ?? '';
        r = { passo, ok: true, mensagem: msg };
      } catch (e) {
        const m = limpar(e instanceof Error ? e.message : String(e), segredos).split('\n')[0].slice(0, 300);
        r = MSG_ENSAIO.test(m) ? { passo, ok: true, mensagem: m } : { passo, ok: false, mensagem: m };
        if (e instanceof ErroLoginTecnicon) { resultados.push(r); secoes.push(`## ${passo} — falhou: ${m}`, ...anotacoes.splice(0), ''); break; }
      }
      // ensaio: cada passo começa numa sessão nova (uma tela travada ou diálogo pendente não contamina o próximo)
      if ((PASSOS_ENSAIO as readonly string[]).includes(passo)) await tec.encerrar();
      if (passo === 'ensaio-criar-os' && tec.maquinaLida) anotacoes.push(`- máquina lida no formulário: ${limpar(tec.maquinaLida, segredos)}`);
      resultados.push(r);
      secoes.push(`## ${passo} — ${r.ok ? 'OK' : 'falhou'}: ${r.mensagem}`, ...anotacoes.splice(0), '');
    }
  } finally {
    await tec.encerrar();
  }
  return fechar(o, resultados, secoes, agora);
}

async function fechar(o: OpcoesSondar, resultados: ResultadoPasso[], secoes: string[], agora: Date) {
  const cab = [
    '# Sondagem do Tecnicon', '',
    `Data: ${hojeSP(agora)} (America/Sao_Paulo) — ${o.ensaio ? 'com ensaio (nada é salvo no Tecnicon)' : 'somente leitura'}.`,
    'ATENÇÃO: esta pasta tem dados internos da K3. Não publique (nem no GitHub).', '',
    'Contagem 0 em um seletor/campo = a tela não tem esse elemento do jeito esperado (ajustar em `seletores.ts`).', '',
  ];
  const relatorio = [...cab, ...secoes].join('\n');
  await writeFile(path.join(o.saida, 'relatorio.md'), relatorio);
  return { resultados, relatorio };
}

/** Lê `--chave valor` e `--flag`. */
export function lerArgs(argv: string[]) {
  const a: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (!t.startsWith('--')) throw new ErroTecnicon(`Argumento inesperado: ${t}`);
    const k = t.slice(2), prox = argv[i + 1];
    if (prox !== undefined && !prox.startsWith('--')) { a[k] = prox; i++; } else a[k] = true;
  }
  return a;
}

export function opcoesDosArgs(argv: string[], agora = new Date()): OpcoesSondar {
  const a = lerArgs(argv);
  const conhecidos = ['passos', 'saida', 'ensaio', 'maquina', 'os', 'produto', 'qtd', 'func', 'cr', 'ciof'];
  const estranho = Object.keys(a).find((k) => !conhecidos.includes(k));
  if (estranho) throw new ErroTecnicon(`Opção desconhecida: --${estranho}`);
  const num = (k: string) => {
    const v = a[k];
    if (v === undefined) return undefined;
    const n = Number(String(v).replace(',', '.'));
    if (v === true || !Number.isFinite(n)) throw new ErroTecnicon(`--${k} precisa de um número`);
    return n;
  };
  const ensaio = a.ensaio === true;
  const dadosEnsaio: DadosEnsaio = { maquina: num('maquina'), os: num('os'), produto: num('produto'), qtd: num('qtd'), func: num('func'), cr: num('cr'), ciof: num('ciof') };
  let passos: string[];
  if (typeof a.passos === 'string') passos = a.passos.split(',').map((s) => s.trim()).filter(Boolean);
  else if (ensaio) passos = PASSOS_ENSAIO.filter((p) => faltando(p, dadosEnsaio).length === 0);
  else passos = [...PASSOS_LEITURA];
  return { passos, saida: typeof a.saida === 'string' ? a.saida : pastaPadrao(agora), ensaio, dadosEnsaio, agora };
}

const principal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (principal) {
  try {
    const o = opcoesDosArgs(process.argv.slice(2));
    if (!o.passos.length) throw new ErroTecnicon('Nenhum passo para rodar: com --ensaio informe os dados (ex.: --maquina 206) ou use --passos');
    console.log(`[sondagem] saída: ${o.saida}`);
    const { resultados } = await sondar(o);
    for (const r of resultados) console.log(`[sondagem] ${r.ok ? 'OK    ' : 'FALHOU'} ${r.passo}: ${r.mensagem}`);
    console.log(`[sondagem] relatório: ${path.join(o.saida, 'relatorio.md')}`);
    process.exit(resultados.every((r) => r.ok) ? 0 : 2);
  } catch (e) {
    console.error(`[sondagem] ${limpar(e instanceof Error ? e.message : String(e), [process.env.TECNICON_USUARIO ?? '', process.env.TECNICON_SENHA ?? ''])}`);
    process.exit(1);
  }
}
