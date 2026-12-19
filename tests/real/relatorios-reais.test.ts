import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse175 } from '@/lib/tecnicon/parsers/r175';
import { parse2304 } from '@/lib/tecnicon/parsers/r2304';
import { parse2620 } from '@/lib/tecnicon/parsers/r2620';

/**
 * Teste local opcional com os textos reais (confidenciais, fora do repositório).
 * Uso: K3_REAL_DIR=/caminho/dos/textos npx vitest run tests/real
 * O diretório tem os `*.layout.txt` extraídos dos PDFs dos relatórios.
 */
const dir = process.env.K3_REAL_DIR;

describe.skipIf(!dir)('relatórios reais (K3_REAL_DIR)', () => {
  const arquivos = () => fs.readdirSync(dir!).filter((f) => f.endsWith('.layout.txt')).map((f) => ({ f, txt: fs.readFileSync(path.join(dir!, f), 'utf8') }));
  const ler = (re: RegExp) => arquivos().filter((a) => re.test(a.txt));

  it('175: lê e confere o total', () => {
    const [a] = ler(/RESUMO NF DE SAIDA/);
    expect(a, 'texto do 175 não encontrado').toBeTruthy();
    const r = parse175(a.txt);
    expect(r.dias.length).toBeGreaterThan(0);
    expect(r.totalGeral).toBeGreaterThan(0);
  });

  it('2620: lê e confere os subtotais', () => {
    const [a] = ler(/VENDAS POR MARCA\/VENDEDOR/);
    expect(a, 'texto do 2620 não encontrado').toBeTruthy();
    const r = parse2620(a.txt);
    expect(r.linhas.length).toBeGreaterThan(0);
    expect(r.totalGeral).toBeGreaterThan(0);
  });

  it('2304: cada local lido confere itens = TOTAL GERAL e referências sem espaços duplos', () => {
    const as = ler(/AUXILIO AO BALAN/);
    expect(as.length).toBeGreaterThanOrEqual(3);
    const locais = new Set<number>();
    for (const a of as) {
      const m = a.txt.match(/LOCAL ESTOQUE:\s*(\d+)\s+A\s+\d+/);
      expect(m, `${a.f}: linha de local`).toBeTruthy();
      const local = Number(m![1]);
      locais.add(local);
      const r = parse2304(a.txt, { local });
      expect(r.local).toBe(local);
      expect(r.itens.length).toBe(r.totalGeral);
      for (const it of r.itens) {
        expect(it.referencia, `item ${it.cod}`).not.toMatch(/\s{2,}/);
        // (descrição só de pontuação, como ".", existe no real e é aceita)
        expect(it.descricao.length === 0 || it.descricao.length >= 3 || !/[A-Za-z0-9]/.test(it.descricao), `item ${it.cod}: descrição "${it.descricao}"`).toBe(true);
      }
      // Referência curta (≤2) não pode ter “comido” o início da descrição na linha original.
      for (const it of r.itens.filter((x) => x.referencia && x.referencia.length <= 2)) {
        const linha = a.txt.split('\n').find((l) => new RegExp(`^\\s+${it.cod}\\s`).test(l)) ?? '';
        expect(linha.includes(`${it.referencia}${it.descricao.slice(0, 1)}`), `item ${it.cod}: referência "${it.referencia}" colada na descrição`).toBe(false);
      }
      console.log(`2304 local ${local}: ${r.itens.length} itens, ${r.itens.filter((x) => !x.referencia).length} sem referência`);
    }
    expect(locais.size).toBe(as.length);
  });
});
