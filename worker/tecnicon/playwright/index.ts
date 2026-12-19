/* Automação do Tecnicon com Playwright (Chromium headless), seguindo SPEC §7.
   Desligada por padrão: só é usada com TECNICON_MODE=real, e as escritas só com TECNICON_ALLOW_WRITES=true.
   Os caminhos de tela vêm do SPEC; os seletores em ./seletores.ts precisam ser validados nas telas reais. */
import { chromium, type Browser, type Page } from 'playwright';
import {
  ErroLoginTecnicon, ErroTecnicon, exigirCiofPermitido, LOCAL_PECAS,
  type DadosConsumoInterno, type DadosNovaOS, type ItemProduto, type OSTecnicon, type ProdutoOS, type TecniconAdapter,
} from '../adapter';
import { numBR } from '../../../src/lib/tecnicon/numero';
import { aceitarDialogos, alvo, DIALOGOS_PERMITIDOS, campoPorRotulo, lerTextoRelatorio, preencherConferindo } from './campos';
import { BOTOES, CAMPOS, EMPRESA, LOCAL_LOGIN, LOGIN, MENU, RELATORIO } from './seletores';

export interface ConfigTecnicon {
  url: string; usuario: string; senha: string; permitirEscrita: boolean;
  /** Ensaio: percorre as telas de escrita até antes de Salvar/confirmar e descarta. Exige permitirEscrita=false. */
  ensaio?: boolean;
  /** Chamado nos pontos de interesse de cada tela (sondagem). Falha aqui nunca derruba o fluxo. */
  capturar?: (nome: string, page: Page) => Promise<void>;
  /** Tempo máximo para o login terminar (padrão 30 s). */
  loginTimeoutMs?: number;
}

const brData = (iso: string) => iso.split('-').reverse().join('/');

export class PlaywrightTecnicon implements TecniconAdapter {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private dialogos: string[] = [];
  /** Falha de login nesta instância: não tenta de novo (cada tentativa pode contar para bloquear o usuário). */
  private falhaLogin: Error | null = null;
  /** Nome da máquina lido no formulário de OS (ensaio de criar OS), para o relatório da sondagem. */
  maquinaLida: string | null = null;

  constructor(private cfg: ConfigTecnicon) {
    if (!cfg.usuario || !cfg.senha) throw new ErroTecnicon('Credenciais do Tecnicon não configuradas (TECNICON_USUARIO/TECNICON_SENHA).');
    if (cfg.ensaio && cfg.permitirEscrita) throw new ErroTecnicon('Ensaio exige TECNICON_ALLOW_WRITES desligado (ensaio é para antes de liberar a escrita).');
  }

  private async cap(nome: string, p: Page) { await this.cfg.capturar?.(nome, p).catch(() => {}); }

  /** Tela do menu depois do login (sondagem). */
  async capturarMenu() { await this.cap('menu', await this.pagina()); }

  /** Fim do ensaio: captura, descarta (diálogo "salvar alterações?" é recusado) e avisa que nada foi salvo. */
  private async fimDoEnsaio(p: Page, fluxo: string): Promise<never> {
    await this.cap(`${fluxo}-antes-de-salvar`, p);
    await alvo(p, BOTOES.fechar).first().click({ timeout: 5000 }).catch(() => {});
    throw new ErroTecnicon(`Ensaio: ${fluxo} preenchido e descartado, nada foi salvo`);
  }

  /** Único ponto que clica Salvar/OK de gravação: em ensaio nunca chega aqui. */
  private async gravar(p: Page, botao: 'salvar' | 'ok') {
    if (this.cfg.ensaio) throw new ErroTecnicon('Ensaio: gravação bloqueada');
    if (botao === 'salvar') await alvo(p, BOTOES.salvar).first().click();
    else await p.getByRole('button', { name: 'OK' }).first().click();
  }

  private exigirEscrita(acao: string) {
    if (this.cfg.ensaio) return;
    if (!this.cfg.permitirEscrita) throw new ErroTecnicon(`Escrita no Tecnicon desligada (${acao}). Ligue TECNICON_ALLOW_WRITES=true só depois de validar as telas.`);
  }

  // ---------- sessão ----------
  private async pagina(): Promise<Page> {
    if (this.falhaLogin) throw this.falhaLogin;
    if (this.page && !this.page.isClosed()) {
      if (await this.page.locator(LOGIN.sessaoExpirada).count()) await this.login();
      return this.page;
    }
    this.browser ??= await chromium.launch({ headless: true });
    this.page = await this.browser.newPage();
    // Em ensaio ou com escrita desligada nenhum diálogo é aceito (ex.: "Deseja atualizar o estoque?" gravaria).
    const aceitar = this.cfg.permitirEscrita && !this.cfg.ensaio ? DIALOGOS_PERMITIDOS : [];
    aceitarDialogos(this.page, this.dialogos, aceitar);
    try { await this.login(); } catch (e) {
      this.falhaLogin = e instanceof Error ? e : new ErroTecnicon(String(e));
      // sem sessão válida: a próxima chamada recomeça do zero em vez de usar uma página sem login
      await this.page.close().catch(() => {});
      this.page = null;
      throw e;
    }
    return this.page;
  }

  private async login() {
    const p = this.page!;
    await p.goto(this.cfg.url, { waitUntil: 'domcontentloaded' });
    await p.locator(LOGIN.usuario).first().fill(this.cfg.usuario);
    const senha = p.locator(LOGIN.senha).first();
    await senha.fill(this.cfg.senha);
    await alvo(p, LOGIN.entrar).first().click();
    const empresa = p.locator(LOGIN.empresa).first();
    const limite = Date.now() + (this.cfg.loginTimeoutMs ?? 30_000);
    const entrou = (ms: number) => empresa.waitFor({ state: 'visible', timeout: Math.max(1, Math.min(ms, limite - Date.now())) }).then(() => true, () => false);
    // só mensagens visíveis contam (a página pode ter o texto de erro escondido no HTML)
    const erroVisivel = async () => (await p.locator(LOGIN.erro).filter({ visible: true }).count()) > 0;
    if (!(await entrou(5000))) {
      // mensagem de erro de login: não tentar de novo (cada tentativa conta para bloquear o usuário)
      if (await erroVisivel()) throw new ErroLoginTecnicon();
      // campo de senha cinza/carregando: clicar Entrar de novo (uma vez) — §7.1
      if (await senha.isVisible().catch(() => false)) await alvo(p, LOGIN.entrar).first().click();
      let ok = false;
      while (!ok && Date.now() < limite) {
        ok = await entrou(1000);
        if (!ok && await erroVisivel()) throw new ErroLoginTecnicon();
      }
      // Tecnicon lento: erro comum, NÃO é senha recusada (não pausa o worker)
      if (!ok) throw new ErroTecnicon('Login no Tecnicon não terminou em 30 s');
    }
    await empresa.click({ timeout: 30_000 });
    await p.locator(LOGIN.local).first().click({ timeout: 30_000 });
    void EMPRESA; void LOCAL_LOGIN;
  }

  private async menu(caminho: string[]) {
    const p = await this.pagina();
    for (const item of caminho) await p.getByText(item, { exact: true }).first().click();
    return p;
  }

  private async campo(rotulo: string, valor: string | number) {
    await preencherConferindo(campoPorRotulo(this.page!, rotulo), valor, rotulo);
  }

  // ---------- leitura ----------
  private async relatorio(codigo: string, params: (p: Page) => Promise<void>): Promise<string> {
    const p = await this.pagina();
    await p.getByText(MENU.mySystem, { exact: true }).first().click();
    const busca = p.getByPlaceholder('Pesquisar').first();
    await busca.fill(codigo);
    await busca.press('Enter');
    await p.getByText(codigo).first().click();
    let txt = '';
    try {
      await params(p);
      await this.cap(`relatorio-${codigo}-parametros`, p);
      await alvo(p, BOTOES.imprimir).first().click();
      await p.getByLabel('Tipo de Visualização').selectOption({ label: RELATORIO.tipoTexto }).catch(async () => {
        await p.getByText(RELATORIO.tipoTexto, { exact: true }).first().click();
      });
      await alvo(p, BOTOES.visualizar).first().click();
      for (let i = 0; i < 12 && !/TOTAL GERAL/.test(txt); i++) { await p.waitForTimeout(2500); txt = await lerTextoRelatorio(p, RELATORIO.host); }
      await this.cap(`relatorio-${codigo}-resultado`, p);
    } finally {
      // fecha o diálogo mesmo em erro, sem mascarar o erro original
      await alvo(p, BOTOES.fechar).first().click().catch(() => {});
    }
    if (!txt) throw new ErroTecnicon(`Relatório ${codigo} veio vazio`);
    return txt;
  }

  relatorio2304(local: number, dividirPorGrupo: boolean) {
    return this.relatorio('2304', async (p) => {
      await this.campo('Local Inicial', local);
      await this.campo('Local Final', local);
      const div = p.getByLabel('Dividir por Grupo/Subgrupo');
      if ((await div.isChecked()) !== dividirPorGrupo) await div.click();
      // Local 16 (peças, dividirPorGrupo=false) grava estoque: parâmetro ausente aborta.
      // Locais do dashboard (dividirPorGrupo=true) somam capacidade: linhas com saldo zero são inofensivas, então seguem sem abortar.
      const estrito = !dividirPorGrupo;
      const ajustar = async (rotulo: string, opcao: string) => {
        try { await p.getByLabel(rotulo, { exact: true }).selectOption({ label: opcao }); }
        catch (e) {
          if (!estrito) return;
          const msg = e instanceof Error ? e.message : String(e);
          throw new ErroTecnicon(`Parâmetro "${rotulo}" não encontrado na tela do 2304: ${msg}`, { cause: e });
        }
      };
      await ajustar('Estoque', 'Positivo');
      await ajustar('Ordem dos Produtos', 'Código');
    });
  }

  relatorio175(ini: string, fim: string) {
    return this.relatorio('175', async (p) => {
      await this.campo('Data Inicial', brData(ini));
      await this.campo('Data Final', brData(fim));
      for (const l of ['Somente Receitas', 'Considerar Devoluções']) { const c = p.getByLabel(l); if (!(await c.isChecked())) await c.click(); }
    });
  }

  relatorio2620(ini: string, fim: string) {
    return this.relatorio('2620', async (p) => {
      await this.campo('Data Inicial', brData(ini));
      await this.campo('Data Final', brData(fim));
      const c = p.getByLabel('Visualizar Preço Dia');
      if (!(await c.isChecked())) await c.click();
    });
  }

  async osAbertas(): Promise<OSTecnicon[]> {
    const p = await this.menu(MENU.osManutencao);
    await this.campo(CAMPOS.status, 'A');
    await alvo(p, BOTOES.consultar).first().click();
    await p.waitForTimeout(2000);
    await this.cap('os-abertas', p);
    // A VALIDAR: leitura da grade (cabeçalhos esperados: Nº O.S., Cód. Máquina, Máquina, Data, Hora, Tarefa, Gravidade, Observação, Funcionário)
    return p.$$eval('table tr', (trs) => trs.slice(1).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent ?? '').trim()))
      .filter((c) => c.length >= 9 && /^\d+$/.test(c[0]))
      .map((c) => ({ numero: Number(c[0]), cmaq: Number(c[1]), maquina: c[2], data: c[3], hora: c[4], tarefa: c[5], gravidade: c[6], obs: c[7], funcionario: c[8] })));
  }

  private async abrirOS(numero: number) {
    const p = await this.menu(MENU.osManutencao);
    await this.campo(CAMPOS.numeroOS, numero);
    await alvo(p, BOTOES.consultar).first().click();
    await p.getByRole('cell', { name: String(numero), exact: true }).first().click();
    return p;
  }

  async produtosDaOS(numero: number): Promise<ProdutoOS[]> {
    const p = await this.abrirOS(numero);
    await alvo(p, BOTOES.opcoes).first().click();
    await alvo(p, BOTOES.produtos).first().click();
    await alvo(p, BOTOES.acoes).first().click();
    await alvo(p, BOTOES.verCustos).first().click();
    await this.cap(`produtos-os-${numero}`, p);
    // "Ver Custos dos Produtos da OS": Cód. Produto, Descrição, Quantidade, Valor Unit., Valor Total; linha Totais
    const linhas = await p.$$eval('table tr', (trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent ?? '').trim())));
    const itens = linhas.filter((c) => c.length >= 5 && /^\d+$/.test(c[0]));
    await alvo(p, BOTOES.fechar).first().click().catch(() => {});
    return itens.map((c) => ({ codigo: Number(c[0]), produto: c[1], qtd: numBR(c[2]), valorUnit: numBR(c[3]), valorTotal: numBR(c[4]), func: c[5] ?? '', funcCod: c[6] && /^\d+$/.test(c[6]) ? Number(c[6]) : null }));
  }

  // ---------- escrita ----------
  async criarOS(d: DadosNovaOS): Promise<number> {
    this.exigirEscrita('criar OS');
    const p = await this.menu(MENU.osManutencao);
    await alvo(p, BOTOES.incluir).first().click();
    await this.campo(CAMPOS.codMaquina, d.cmaq);
    // nunca seguir sem conferir o nome da máquina digitada
    const nomeCampo = campoPorRotulo(p, 'Máquina');
    if (!(await nomeCampo.waitFor({ state: 'attached', timeout: 5000 }).then(() => true, () => false))) {
      throw new ErroTecnicon('Campo "Máquina" não encontrado na tela de OS; não dá para conferir o nome');
    }
    const nome = (await nomeCampo.inputValue()).trim();
    this.maquinaLida = nome || null;
    if (!nome) throw new ErroTecnicon(`Campo "Máquina" ficou vazio para o código ${d.cmaq}; não dá para conferir o nome`);
    if (d.maquinaNome && !nome.toUpperCase().includes(d.maquinaNome.toUpperCase().slice(0, 10))) throw new ErroTecnicon(`Máquina ${d.cmaq} no Tecnicon é "${nome}"`);
    await this.campo(CAMPOS.cr, d.cr);                 // CR vem pré-preenchido (ex. 40): limpar e conferir
    await this.campo(CAMPOS.codTarefa, d.tarefa);
    await this.campo(CAMPOS.codFuncionario, d.funcCod);
    await this.campo(CAMPOS.observacao, d.obs);
    await this.campo(CAMPOS.gravidade, d.gravidade);
    await this.campo(CAMPOS.urgencia, d.urgencia);
    await this.campo(CAMPOS.tendencia, d.tendencia);
    if (this.cfg.ensaio) return this.fimDoEnsaio(p, 'criar-os');
    await this.gravar(p, 'salvar');
    const n = Number((await campoPorRotulo(p, CAMPOS.numeroOS).inputValue()).trim());
    if (!n) throw new ErroTecnicon('Número da OS não apareceu após salvar');
    return n;
  }

  async incluirProdutoOS(numero: number, it: ItemProduto) {
    this.exigirEscrita('incluir produto na OS');
    const p = await this.abrirOS(numero);
    await alvo(p, BOTOES.opcoes).first().click();
    await alvo(p, BOTOES.produtos).first().click();
    await alvo(p, BOTOES.incluir).first().click();
    await this.campo(CAMPOS.codProduto, it.codigo);
    await this.campo(CAMPOS.quantidade, String(it.qtd).replace('.', ','));
    await this.campo(CAMPOS.local, LOCAL_PECAS);        // Local vem 1: limpar e digitar 16
    await this.campo(CAMPOS.codFuncionario, it.funcCod);
    await this.campo(CAMPOS.dataConsumo, new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date()));
    if (this.cfg.ensaio) return this.fimDoEnsaio(p, 'incluir-produto');
    await this.gravar(p, 'salvar');
    await alvo(p, BOTOES.fechar).first().click();
    await this.gravar(p, 'salvar');
  }

  async alterarProdutoOS(numero: number, codigo: number, qtdAnterior: number, qtdNova: number) {
    this.exigirEscrita('alterar produto da OS');
    void numero; void codigo; void qtdAnterior; void qtdNova;
    throw new ErroTecnicon('Alteração de produto da OS ainda não mapeada no Tecnicon; faça manualmente e marque o pedido.');
  }

  async consumoInterno(d: DadosConsumoInterno) {
    this.exigirEscrita('consumo interno');
    exigirCiofPermitido(d.ciof);
    const p = await this.menu(MENU.consumoInterno);
    this.dialogos.length = 0;
    await alvo(p, BOTOES.incluir).first().click();
    await this.campo(CAMPOS.ciof, d.ciof);
    await this.campo(CAMPOS.cr, d.cr);
    await this.campo(CAMPOS.observacao, d.obs);
    // Itens só existem depois de gravar o cabeçalho: o ensaio para aqui.
    if (this.cfg.ensaio) return this.fimDoEnsaio(p, 'consumo-interno-cabecalho');
    await this.gravar(p, 'salvar');
    await alvo(p, BOTOES.itensConsumo).first().click();
    await alvo(p, BOTOES.incluir).first().click();
    await this.campo(CAMPOS.local, LOCAL_PECAS);
    await this.campo(CAMPOS.codProduto, d.item.codigo);
    await this.campo(CAMPOS.codFuncionario, d.item.funcCod);
    await this.campo(CAMPOS.cr, d.cr);
    await this.campo(CAMPOS.quantidade, String(d.item.qtd).replace('.', ','));
    await this.campo(CAMPOS.ciof, d.ciof);              // CIOF vem 994: limpar e digitar o certo
    await this.gravar(p, 'salvar');
    await alvo(p, BOTOES.fechar).first().click();      // "Deseja atualizar o estoque?" e o aviso de NF são aceitos
    await p.waitForTimeout(2000);
    const msg = this.dialogos.find((m) => /sequencial/i.test(m)) ?? '';
    const m = msg.match(/sequencial:\s*(\d+).*?N[º°o]\s*(\d+)/i);
    if (!m) throw new ErroTecnicon('Nota do consumo interno não confirmada pelo Tecnicon');
    return { nfSequencial: m[1], nf: m[2] };
  }

  async alterarConsumoInterno(nfSequencial: string, codigo: number, qtdNova: number) {
    this.exigirEscrita('alterar consumo interno');
    void nfSequencial; void codigo; void qtdNova;
    throw new ErroTecnicon('Alteração de consumo interno ainda não mapeada no Tecnicon; faça manualmente e marque o pedido.');
  }

  async fecharOS(numero: number, funcCod: number) {
    this.exigirEscrita('fechar OS');
    const p = await this.abrirOS(numero);
    // Nunca fechar por "Alterar": usar Ações → Fechamento da OS Manutenção (abrir de novo uma vez se não abrir)
    for (let i = 0; i < 2; i++) {
      await alvo(p, BOTOES.acoes).first().click();
      await alvo(p, BOTOES.fechamentoOS).first().click();
      if (await campoPorRotulo(p, CAMPOS.codFuncionario).isVisible().catch(() => false)) break;
    }
    const nOS = Number((await campoPorRotulo(p, CAMPOS.numeroOS).inputValue()).trim());
    if (nOS !== numero) throw new ErroTecnicon(`Tela de fechamento abriu a OS ${nOS}, esperado ${numero}`);
    await this.campo(CAMPOS.codFuncionario, funcCod);
    if (this.cfg.ensaio) return this.fimDoEnsaio(p, 'fechar-os');
    this.dialogos.length = 0;
    await this.gravar(p, 'ok');
    await p.waitForTimeout(1500);
    if (!this.dialogos.some((m) => /Fechamento da OS realizado com Sucesso/i.test(m)) && !(await p.getByText(/Fechamento da OS realizado com Sucesso/i).count())) {
      throw new ErroTecnicon('Tecnicon não confirmou o fechamento da OS');
    }
  }

  async encerrar() {
    await this.browser?.close().catch(() => {});
    this.browser = null;
    this.page = null;
  }
}
