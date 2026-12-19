import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { PlaywrightTecnicon } from '../../worker/tecnicon/playwright';
import { htmlSanitizado } from '../../worker/tecnicon/playwright/captura';
import { opcoesDosArgs, sondar, PASSOS_LEITURA } from '../../worker/tecnicon/sondar';
import { paginaTecnicon, SENHA_TESTE, USUARIO_TESTE } from './tecnicon-local';

const dirs: string[] = [];
const tmp = () => { const d = mkdtempSync(path.join(tmpdir(), 'k3-sondagem-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe('sondagem: HTML sem credenciais', () => {
  it('o HTML salvo não tem a senha nem o usuário digitados', async () => {
    const b = await chromium.launch();
    const p = await b.newPage();
    await p.setContent(`<input id="usuario" name="usuario"><input type="password" id="s"><input id="outro"><p>Bem-vindo, ${USUARIO_TESTE}!</p><textarea id="t"></textarea>`);
    await p.fill('#usuario', USUARIO_TESTE);
    await p.fill('#s', SENHA_TESTE);
    await p.fill('#outro', 'valor comum');
    await p.fill('#t', `texto com ${SENHA_TESTE}`);
    const html = await htmlSanitizado(p, [USUARIO_TESTE, SENHA_TESTE]);
    await b.close();
    expect(html).not.toContain(SENHA_TESTE);
    expect(html).not.toContain(USUARIO_TESTE);
    expect(html).toContain('valor comum');
  });
});

describe('ensaio (página local)', () => {
  const dados = { cmaq: 206, maquinaNome: '', cr: 126, tarefa: 48 as const, funcCod: 38, obs: 'ENSAIO', gravidade: 1, urgencia: 2 as const, tendencia: 1 };
  const cfg = (extra = {}) => ({ url: paginaTecnicon('ok'), usuario: USUARIO_TESTE, senha: SENHA_TESTE, permitirEscrita: false, ensaio: true, ...extra });

  it('criar OS em ensaio preenche, captura, não clica Salvar e lança o erro de ensaio', async () => {
    const capturas: string[] = [];
    let salvou: unknown = 'n/d', cr = '', maq = '';
    const t = new PlaywrightTecnicon(cfg({
      capturar: async (nome: string, page: import('playwright').Page) => {
        capturas.push(nome);
        cr = await page.inputValue('#cr'); maq = await page.inputValue('#maq');
      },
    }));
    const e = await t.criarOS(dados).catch((x) => x);
    expect(e.message).toBe('Ensaio: criar-os preenchido e descartado, nada foi salvo');
    expect(capturas).toEqual(['criar-os-antes-de-salvar']);
    expect(cr).toBe('126');
    expect(maq).toBe('PLATAFORMA TESTE 16');
    // salvou conta cliques em Salvar e confirmações de "salvar alterações": tem de ser 0
    const pg = (t as unknown as { page: import('playwright').Page }).page;
    salvou = await pg.evaluate(() => (window as unknown as { salvou?: number }).salvou ?? 0);
    expect(salvou).toBe(0);
    expect(await pg.inputValue('#nos')).toBe('');
    await t.encerrar();
  }, 60_000);

  it('ensaio com escrita ligada é recusado', () => {
    expect(() => new PlaywrightTecnicon(cfg({ permitirEscrita: true }))).toThrow('Ensaio exige TECNICON_ALLOW_WRITES desligado');
  });
});

describe('sondar()', () => {
  const env = (extra = {}) => ({ TECNICON_URL: paginaTecnicon('ok'), TECNICON_USUARIO: USUARIO_TESTE, TECNICON_SENHA: SENHA_TESTE, ...extra });

  it('ensaio-criar-os grava capturas e relatorio.md sem credenciais', async () => {
    const saida = tmp();
    const { resultados } = await sondar({ passos: ['ensaio-criar-os'], saida, ensaio: true, dadosEnsaio: { maquina: 206 }, env: env() });
    expect(resultados).toEqual([{ passo: 'ensaio-criar-os', ok: true, mensagem: 'Ensaio: criar-os preenchido e descartado, nada foi salvo' }]);
    const arquivos = readdirSync(saida);
    expect(arquivos).toContain('relatorio.md');
    expect(arquivos.some((a) => a.endsWith('criar-os-antes-de-salvar.png'))).toBe(true);
    const html = arquivos.find((a) => a.endsWith('criar-os-antes-de-salvar.html'))!;
    for (const a of ['relatorio.md', html]) {
      const c = readFileSync(path.join(saida, a), 'utf8');
      expect(c).not.toContain(SENHA_TESTE);
      expect(c).not.toContain(USUARIO_TESTE);
    }
    expect(readFileSync(path.join(saida, 'relatorio.md'), 'utf8')).toContain('## ensaio-criar-os — OK');
  }, 60_000);

  it('recusa ensaio com TECNICON_ALLOW_WRITES=true e passos de ensaio sem --ensaio', async () => {
    await expect(sondar({ passos: ['ensaio-criar-os'], saida: tmp(), ensaio: true, dadosEnsaio: { maquina: 1 }, env: env({ TECNICON_ALLOW_WRITES: 'true' }) })).rejects.toThrow('Ensaio recusado: TECNICON_ALLOW_WRITES está true');
    await expect(sondar({ passos: ['ensaio-criar-os'], saida: tmp(), env: env() })).rejects.toThrow('Passos de ensaio só rodam com --ensaio');
  });

  it('login recusado: para tudo e registra no relatório, sem senha', async () => {
    const saida = tmp();
    const { resultados } = await sondar({ passos: ['os-abertas', '175'], saida, env: env({ TECNICON_URL: paginaTecnicon('recusa') }) });
    expect(resultados).toHaveLength(1);
    expect(resultados[0].ok).toBe(false);
    expect(resultados[0].mensagem).toContain('Login no Tecnicon recusado');
    expect(readFileSync(path.join(saida, 'relatorio.md'), 'utf8')).not.toContain(SENHA_TESTE);
  }, 60_000);
});

describe('CLI: argumentos', () => {
  it('padrão: todos os passos de leitura em sondagem/AAAA-MM-DD_HHMM', () => {
    const o = opcoesDosArgs([], new Date('2026-12-19T15:30:00Z'));
    expect(o.passos).toEqual([...PASSOS_LEITURA]);
    expect(o.saida).toBe(path.join('sondagem', '2026-12-19_1230'));
    expect(o.ensaio).toBe(false);
  });
  it('--passos e --saida; --ensaio sozinho roda só os ensaios com dados', () => {
    expect(opcoesDosArgs(['--passos', '175,2620', '--saida', '/x']).passos).toEqual(['175', '2620']);
    const o = opcoesDosArgs(['--ensaio', '--maquina', '206', '--os', '10', '--func', '38']);
    expect(o.passos).toEqual(['ensaio-criar-os', 'ensaio-fechar-os']);
    expect(o.dadosEnsaio).toMatchObject({ maquina: 206, os: 10, func: 38 });
  });
  it('opção desconhecida ou número inválido → erro', () => {
    expect(() => opcoesDosArgs(['--senha', 'x'])).toThrow('Opção desconhecida: --senha');
    expect(() => opcoesDosArgs(['--ensaio', '--os', 'abc'])).toThrow('--os precisa de um número');
  });
});
