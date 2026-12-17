import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { preencherConferindo, aceitarDialogos, lerTextoRelatorio, campoPorRotulo } from '../../worker/tecnicon/playwright/campos';
import { PlaywrightTecnicon } from '../../worker/tecnicon/playwright';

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
