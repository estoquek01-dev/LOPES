import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { preencherConferindo, aceitarDialogos, lerTextoRelatorio, campoPorRotulo } from '../../worker/tecnicon/playwright/campos';
import { PlaywrightTecnicon } from '../../worker/tecnicon/playwright';
import { ErroLoginTecnicon, ErroTecnicon } from '../../worker/tecnicon/adapter';
import { paginaTecnicon, SENHA_TESTE, USUARIO_TESTE } from './tecnicon-local';

/* Página local que imita as armadilhas do §7.4: CR pré-preenchido 40, Local 1, CIOF 994,
   e um confirm() "Deseja atualizar o estoque?". */
const FORM = `<!doctype html><html><body>
<label for="cr">Centro de Resultado</label><input id="cr" value="40">
<label for="local">Local</label><input id="local" value="1">
<label for="ciof">CIOF</label><input id="ciof" value="994">
<label for="teimoso">Teimoso</label><input id="teimoso" value="7" oninput="this.value='7'">
<button id="ok" onclick="document.body.dataset.r = confirm('Deseja atualizar o estoque?') ? 'sim' : 'nao'">OK</button>
<div id="mmRelatorio"></div>
<script>
  const sr = document.getElementById('mmRelatorio').attachShadow({ mode: 'open' });
  sr.innerHTML = '<textarea>LINHA 1\\nTOTAL GERAL: 1</textarea>';
</script></body></html>`;

describe('automação: campos e diálogos', () => {
  let b: Browser, p: Page;
  beforeAll(async () => { b = await chromium.launch(); p = await b.newPage(); await p.setContent(FORM); });
  afterAll(async () => { await b.close(); });

  it('limpa CR 40, Local 1 e CIOF 994 e confere o valor final', async () => {
    await preencherConferindo(campoPorRotulo(p, 'Centro de Resultado'), 119, 'CR');
    await preencherConferindo(campoPorRotulo(p, 'Local'), 16, 'Local');
    await preencherConferindo(campoPorRotulo(p, 'CIOF'), 1006, 'CIOF');
    expect(await p.inputValue('#cr')).toBe('119');
    expect(await p.inputValue('#local')).toBe('16');
    expect(await p.inputValue('#ciof')).toBe('1006');
  });

  it('campo que não aceita o valor → erro, nada é salvo', async () => {
    await expect(preencherConferindo(campoPorRotulo(p, 'Teimoso'), 16, 'Teimoso')).rejects.toThrow('Campo Teimoso ficou "7" em vez de "16"');
  });

  it('aceita os diálogos do navegador e guarda a mensagem', async () => {
    const msgs = aceitarDialogos(p);
    await p.click('#ok');
    expect(await p.evaluate(() => document.body.dataset.r)).toBe('sim');
    expect(msgs).toEqual(['Deseja atualizar o estoque?']);
  });

  it('lê o texto do relatório no shadow root de #mmRelatorio', async () => {
    expect(await lerTextoRelatorio(p)).toBe('LINHA 1\nTOTAL GERAL: 1');
  });
});

describe('automação: travas', () => {
  it('sem credenciais não inicia', () => {
    expect(() => new PlaywrightTecnicon({ url: 'https://exemplo.invalid', usuario: '', senha: '', permitirEscrita: false })).toThrow('Credenciais do Tecnicon não configuradas');
  });
  it('escritas recusadas sem TECNICON_ALLOW_WRITES, antes de abrir o navegador', async () => {
    const t = new PlaywrightTecnicon({ url: 'https://exemplo.invalid', usuario: 'u', senha: 's', permitirEscrita: false });
    await expect(t.criarOS({} as never)).rejects.toThrow('Escrita no Tecnicon desligada (criar OS)');
    await expect(t.fecharOS(1, 1)).rejects.toThrow('Escrita no Tecnicon desligada');
    await expect(t.consumoInterno({ ciof: 1001, cr: 94, obs: '', item: { codigo: 1, qtd: 1, funcCod: 1 } })).rejects.toThrow('Escrita no Tecnicon desligada');
    await expect(t.incluirProdutoOS(1, { codigo: 1, qtd: 1, funcCod: 1 })).rejects.toThrow('Escrita no Tecnicon desligada');
    await t.encerrar();
  });
});

describe('automação: diálogos permitidos e recusados', () => {
  let b: Browser, p: Page;
  beforeAll(async () => {
    b = await chromium.launch(); p = await b.newPage();
    await p.setContent(`<button id="a" onclick="document.body.dataset.a = confirm('Processamento concluído com sucesso') ? 'sim' : 'nao'">a</button>
      <button id="x" onclick="document.body.dataset.x = confirm('Deseja excluir o registro?') ? 'sim' : 'nao'">x</button>`);
  });
  afterAll(async () => { await b.close(); });

  it('aceita o texto permitido e recusa (e registra) o desconhecido', async () => {
    const registro: string[] = [], recusados: string[] = [];
    aceitarDialogos(p, registro, [/Processamento conclu/i], recusados);
    await p.click('#a');
    await p.click('#x');
    expect(await p.evaluate(() => document.body.dataset.a)).toBe('sim');
    expect(await p.evaluate(() => document.body.dataset.x)).toBe('nao');
    expect(registro).toEqual(['Processamento concluído com sucesso', 'Deseja excluir o registro?']);
    expect(recusados).toEqual(['Deseja excluir o registro?']);
  });

  it('por padrão "Deseja excluir" nunca é aceito', async () => {
    const p2 = await b.newPage();
    await p2.setContent(`<button id="x" onclick="document.body.dataset.x = confirm('Deseja excluir a OS 10?') ? 'sim' : 'nao'">x</button>`);
    aceitarDialogos(p2);
    await p2.click('#x');
    expect(await p2.evaluate(() => document.body.dataset.x)).toBe('nao');
    await p2.close();
  });
});

describe('automação: login e tela de OS (página local)', () => {
  const cfg = (url: string, extra = {}) => ({ url, usuario: USUARIO_TESTE, senha: SENHA_TESTE, permitirEscrita: true, ...extra });

  it('login recusado → ErroLoginTecnicon rápido, sem usuário/senha na mensagem', async () => {
    const t = new PlaywrightTecnicon(cfg(paginaTecnicon('recusa')));
    const ini = Date.now();
    const e = await t.osAbertas().catch((x) => x);
    expect(e).toBeInstanceOf(ErroLoginTecnicon);
    expect(e.message).toBe('Login no Tecnicon recusado: verifique TECNICON_USUARIO/TECNICON_SENHA');
    expect(e.message).not.toContain(USUARIO_TESTE);
    expect(e.message).not.toContain(SENHA_TESTE);
    expect(Date.now() - ini).toBeLessThan(15_000);
    await t.encerrar();
  }, 30_000);

  const dados = { cmaq: 206, maquinaNome: 'PLATAFORMA TESTE 16', cr: 126, tarefa: 48 as const, funcCod: 38, obs: 'teste', gravidade: 1, urgencia: 2 as const, tendencia: 1 };

  it('criar OS sem o campo Máquina → erro claro, nada salvo', async () => {
    const t = new PlaywrightTecnicon(cfg(paginaTecnicon('ok', { semCampoMaquina: true })));
    await expect(t.criarOS(dados)).rejects.toThrow('Campo "Máquina" não encontrado na tela de OS; não dá para conferir o nome');
    await t.encerrar();
  }, 60_000);

  it('criar OS com nome de máquina diferente → erro', async () => {
    const t = new PlaywrightTecnicon(cfg(paginaTecnicon('ok')));
    await expect(t.criarOS({ ...dados, maquinaNome: 'EMPILHADEIRA OUTRA' })).rejects.toThrow('Máquina 206 no Tecnicon é "PLATAFORMA TESTE 16"');
    await t.encerrar();
  }, 60_000);

  it('ErroLoginTecnicon é um ErroTecnicon', () => { expect(new ErroLoginTecnicon()).toBeInstanceOf(ErroTecnicon); });
});
