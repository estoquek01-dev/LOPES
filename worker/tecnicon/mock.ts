import { ErroTecnicon, exigirCiofPermitido, type DadosConsumoInterno, type DadosNovaOS, type ItemProduto, type OSTecnicon, type ProdutoOS, type TecniconAdapter } from './adapter';

interface OsMock extends OSTecnicon { status: 'A' | 'F'; produtos: ProdutoOS[]; fechadaPor?: number; cr: number; dados: DadosNovaOS }

/** Tecnicon simulado em memória, para testes e desenvolvimento. */
export class MockTecnicon implements TecniconAdapter {
  os = new Map<number, OsMock>();
  consumos: { nfSequencial: string; nf: string; d: DadosConsumoInterno; qtd: number }[] = [];
  chamadas: string[] = [];
  relatorios: { r2304: Record<string, string>; r175?: string; r2620?: string | ((ini: string, fim: string) => string) } = { r2304: {} };
  produtosCadastro = new Map<number, string>();
  funcionarios = new Map<number, string>();
  falhar: Partial<Record<keyof TecniconAdapter, (...a: unknown[]) => string | null>> = {};
  private proxOS = 5000;
  private proxNF = 100;

  private talvezFalhe(m: keyof TecniconAdapter, ...a: unknown[]) {
    const f = this.falhar[m]?.(...a);
    if (f) throw new ErroTecnicon(f);
  }

  abrirOS(numero: number, cmaq: number, produtos: Omit<ProdutoOS, 'valorUnit' | 'valorTotal'>[] = [], maquina = `MAQ ${cmaq}`) {
    this.os.set(numero, {
      numero, cmaq, maquina, data: '17/12/2026', hora: '08:00', tarefa: 'CORRETIVA INTERNA', gravidade: 'LEVE 72HRS', obs: '', funcionario: '', status: 'A', cr: 0,
      dados: {} as DadosNovaOS, produtos: produtos.map((p) => ({ ...p, valorUnit: 10, valorTotal: 10 * p.qtd })),
    });
  }

  async relatorio2304(local: number, dividir: boolean) { this.chamadas.push(`2304:${local}:${dividir}`); this.talvezFalhe('relatorio2304', local); return this.relatorios.r2304[String(local)] ?? ''; }
  async relatorio175(ini: string, fim: string) { this.chamadas.push(`175:${ini}:${fim}`); return this.relatorios.r175 ?? ''; }
  async relatorio2620(ini: string, fim: string) {
    this.chamadas.push(`2620:${ini}:${fim}`);
    const r = this.relatorios.r2620;
    return typeof r === 'function' ? r(ini, fim) : r ?? '';
  }

  async osAbertas() {
    this.talvezFalhe('osAbertas');
    return [...this.os.values()].filter((o) => o.status === 'A').map(({ status, produtos, fechadaPor, cr, dados, ...o }) => o);
  }
  async produtosDaOS(numero: number) {
    this.talvezFalhe('produtosDaOS', numero);
    const o = this.os.get(numero);
    if (!o) throw new ErroTecnicon(`OS ${numero} não encontrada`);
    return o.produtos.map((p) => ({ ...p }));
  }

  async criarOS(d: DadosNovaOS) {
    this.talvezFalhe('criarOS', d);
    if ([...this.os.values()].some((o) => o.status === 'A' && o.cmaq === d.cmaq)) throw new ErroTecnicon(`Máquina ${d.cmaq} já tem OS aberta`);
    const numero = this.proxOS++;
    this.os.set(numero, {
      numero, cmaq: d.cmaq, maquina: d.maquinaNome, data: '17/12/2026', hora: '12:00', tarefa: String(d.tarefa), gravidade: String(d.gravidade),
      obs: d.obs, funcionario: this.funcionarios.get(d.funcCod) ?? String(d.funcCod), status: 'A', produtos: [], cr: d.cr, dados: d,
    });
    this.chamadas.push(`criarOS:${numero}:${d.cmaq}`);
    return numero;
  }
  async incluirProdutoOS(numero: number, it: ItemProduto) {
    this.talvezFalhe('incluirProdutoOS', numero, it);
    const o = this.os.get(numero);
    if (!o || o.status !== 'A') throw new ErroTecnicon(`OS ${numero} não está aberta`);
    o.produtos.push({ codigo: it.codigo, produto: this.produtosCadastro.get(it.codigo) ?? `PRODUTO ${it.codigo}`, qtd: it.qtd, func: this.funcionarios.get(it.funcCod) ?? '', funcCod: it.funcCod, valorUnit: 10, valorTotal: 10 * it.qtd });
    this.chamadas.push(`incluir:${numero}:${it.codigo}:${it.qtd}`);
  }
  async alterarProdutoOS(numero: number, codigo: number, qtdAnterior: number, qtdNova: number) {
    this.talvezFalhe('alterarProdutoOS', numero, codigo);
    const o = this.os.get(numero);
    if (!o || o.status !== 'A') throw new ErroTecnicon(`OS ${numero} não está aberta`);
    const i = o.produtos.findIndex((p) => p.codigo === codigo && p.qtd === qtdAnterior);
    if (i < 0) throw new ErroTecnicon(`Produto ${codigo} (qtd ${qtdAnterior}) não encontrado na OS ${numero}`);
    if (qtdNova === 0) o.produtos.splice(i, 1);
    else o.produtos[i] = { ...o.produtos[i], qtd: qtdNova, valorTotal: o.produtos[i].valorUnit * qtdNova };
    this.chamadas.push(`alterar:${numero}:${codigo}:${qtdNova}`);
  }
  async consumoInterno(d: DadosConsumoInterno) {
    exigirCiofPermitido(d.ciof);
    this.talvezFalhe('consumoInterno', d);
    const nfSequencial = String(this.proxNF + 9000), nf = String(this.proxNF++);
    this.consumos.push({ nfSequencial, nf, d, qtd: d.item.qtd });
    this.chamadas.push(`consumo:${d.ciof}:${d.cr}:${d.item.codigo}`);
    return { nf, nfSequencial };
  }
  async alterarConsumoInterno(nfSequencial: string, codigo: number, qtdNova: number) {
    this.talvezFalhe('alterarConsumoInterno', nfSequencial, codigo);
    const c = this.consumos.find((x) => x.nfSequencial === nfSequencial && x.d.item.codigo === codigo);
    if (!c) throw new ErroTecnicon(`Consumo ${nfSequencial} não encontrado`);
    c.qtd = qtdNova;
    this.chamadas.push(`alterarConsumo:${nfSequencial}:${codigo}:${qtdNova}`);
  }
  async fecharOS(numero: number, funcCod: number) {
    this.talvezFalhe('fecharOS', numero);
    const o = this.os.get(numero);
    if (!o || o.status !== 'A') throw new ErroTecnicon(`OS ${numero} não está aberta`);
    o.status = 'F';
    o.fechadaPor = funcCod;
    this.chamadas.push(`fechar:${numero}:${funcCod}`);
  }
  async encerrar() {}
}
