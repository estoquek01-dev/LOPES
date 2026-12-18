# CR das máquinas e relatórios reais — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Preencher a tabela máquina → CR a partir das regras do relatório de Centro de Resultado do Tecnicon e ajustar os parsers 2304/175 ao formato real dos relatórios que o usuário enviou.

**Architecture:** Regra pura `sugerirCr(nome, grupo)` em `src/lib/consumo/cr-regras.ts`; o seed grava as sugestões certas em `CrMaquina` (por `maquinaCod`) sem sobrescrever o que o admin já cadastrou; as dúvidas ficam sem CR (a OS dá Erro "CR não mapeado", que é o comportamento seguro) e vão numa lista para o usuário. Parsers continuam puros e com validação por total.

**Tech Stack:** TypeScript, Prisma, vitest (já existentes).

**Spec:** `SPEC.md` §7.2, §7.3 (CR 95 ou 107–126), §7.5. Plano anterior: `docs/superpowers/plans/2026-12-17-k3-app.md`.

## Global Constraints

- O repositório é PÚBLICO: **nenhum texto real** dos relatórios (clientes, vendedores, valores, inventário) entra no git. Fixtures novas são sintéticas, só imitando o layout. Os textos reais ficam fora do repo (`/tmp/k3-real/`).
- CR válido para OS: 95 ou 107–126 (`crValidoParaOS`).
- Nada de credenciais em código, seed ou log. Interface e mensagens em pt-BR.
- Re-rodar só os testes afetados enquanto corrige; no fim, `npx tsc --noEmit` e `npx vitest run` completos.

## Review Focus

1. Máquina cujo nome casa duas regras (ex.: "CORTADORA DE PISO MANUAL ELÉTR" no grupo combustão) → a regra mais específica vence, na ordem fixada abaixo.
2. Plataforma sem tamanho ou sem combustível no nome ("PLATAFORMA GENIE 16M", "PLATAFORMA ELEVATORIA", "PTA") → dúvida, sem CR gravado (nunca chutar 95 para PTA).
3. Seed rodado de novo depois de o admin mudar um CR → não sobrescreve.
4. 175 com um dia que só tem devolução (linha sem V/P) → o dia abre e o TOTAL DO DIA é aceito.
5. 2304 pedido para o local 16 mas o texto diz `LOCAL ESTOQUE: 3 A 3` → RelatorioInvalido (não grava estoque do local errado).

---

### Task 1: Regras de CR por máquina

**Files:** Create `src/lib/consumo/cr-regras.ts`, `tests/lib/consumo/cr-regras.test.ts`. Modify `prisma/seed-lib.ts` (+ teste em `tests/seed.test.ts`), `package.json` (script `cr:sugestao`), create `scripts/cr-sugestao.ts`.

**Interfaces — Produces:**
- `sugerirCr(nome: string, grupo: number): { cr: number; regra: string } | { cr: null; duvida: string }`
- `seedCr(prisma: PrismaClient): Promise<{ gravados: number; duvidas: { cod: number; nome: string; motivo: string }[] }>` — chamado ao final de `seedBase`.

Normalizar o nome: maiúsculas, sem acentos (`normalize('NFD').replace(/\p{M}/gu,'')`). Regras, **nesta ordem** (primeira que casa vence):

| # | Condição no nome normalizado | CR |
|---|---|---|
| 1 | `TESOURA` | 107 |
| 2 | plataforma articulada (`ARTIC`, `ART.`, `GENIE`, `GEINE`, `HAUOLOTT`, ou `PTA`/`PLATAFORMA` com altura) com altura `(\d+)\s*(M\b|METROS)` e combustível (`DIESEL`, `ELETRIC`): 16 DIESEL→109, 18 DIESEL→110, 20 DIESEL→111, 26 DIESEL→112, 20 ELETRICA→125, 15 ELETRICA→126; **16 ELETRICA é dúvida** (revisão: o relatório de CR diz que o CR 108 "PTA 16M ELETRICA" não tem máquinas; motivo "plataforma 16m elétrica: CR 108 não tem máquinas no Tecnicon; confirmar"). Sem combustível no nome: grupo 1 (Elétricas) = ELETRICA, grupo 2 (Combustão) = DIESEL. Altura/combustível fora da tabela ou ainda sem combustível → **dúvida** |
| 3 | `PLATAFORMA`, `PTA` ou `GERAL PTA` sem altura → **dúvida** ("plataforma sem tamanho/combustível") |
| 4 | `ANDAIME` | 113 |
| 5 | `CONTAINER` | 114 |
| 6 | `COMPACTADOR`, `PLACA VIBRAT` | 115 |
| 7 | `ESCORA` | 116 |
| 8 | `PERFURADOR`, `PERFURATRIZ`, `ROMPEDOR`, `MARTELETE` | 117 |
| 9 | `BALANCIM` | 118 |
| 10 | `BANHEIRO` | 120 |
| 11 | `BETONEIRA` | 121 |
| 12 | `MOTOSERRA`, `MOTOPODA`, `ROCADEIRA` | 123 |
| 13 | `VIBRADOR CONCRETO`, `VIBRADOR DE CONCRETO` | 124 |
| 14 | `ELETRIC` no nome (ex.: cortadora manual elétrica) | 122 |
| 14a | (revisão) `LAVAJATO` sem `COMBUST` | 122 |
| 14b | (revisão) `CORTADORA` sem `ELETR` | 119 |
| 15 | grupo 2 (Combustão) | 119 |
| 16 | grupo 1 (Elétricas) | 122 |
| 17 | qualquer outro (grupos 3, 4, 6, 7) | 95 |

- [ ] **Step 1: testes** em `cr-regras.test.ts` (nomes reais do `ref.json`):
  `PTA002 - TESOURA ELETRICA 8M`→107; `PTA001 - ARTIC 16M DIESEL`→109; `PTA025 - ARTIC 18M DIESEL`→110; `PTA009 - ARTIC 20M DIESEL`→111; `PTA055 - ARTIC 26M DIESEL`→112; `PTA020 - ARTIC 20M ELETRICA`→125; `PTA004 - ARTIC 15M ELETRICA`→126; `PTA049 - ARTIC 15M ELÉTRICA`→126; (`GEINE ELETRICA 16 METROS`,1)→dúvida; (`PTA HAUOLOTT 20 METROS`,2)→111; (`PLATAFORMA GENIE 16M`,1)→dúvida; (`PLATAFORMA ELEVATORIA`,5)→dúvida; (`PTA`,5)→dúvida; `COMPACTADOR DE SOLO SP65`→115; `PLACA VIBRATÓRIA KAWASHIMA`→115; `ROMPEDOR 5 KG DEWALT`→117; `PERFURADOR DE SOLO CSM`→117; `BALANCIM`→118; `BETONEIRA 400L`→121; `MOTOSERRA BATERIA`→123; `ROÇADEIRA BAT`→123; `VIBRADOR CONCRETO 2400W VIBROM`→124; (`CORTADORA DE PISO MANUAL ELÉTR`,2)→122; (`GERADOR 8KVA`,2)→119; (`MOTOR VIBRADOR BUFFALO`,2)→119; (`ENCERADEIRA`,1)→122; (`CONTAINER MARITIMO DC 20 PES`,4)→114; (`ESCADA 10 METROS`,4)→95; (`DIAGONAL ANDAIME`,4)→113. E um teste sobre **todas** as máquinas do `ref.json`: toda sugestão tem `cr` com `crValidoParaOS(cr)` ou é dúvida; nenhuma plataforma (abreviatura começando com PTA, ou nome com PTA/PLATAFORMA/ARTIC/TESOURA) recebe 95/119/122 (`LAVAJATO STANLEY` grupo 5 → 122 e `CORTADORA VIBROMAK` grupo 4 → 119, `LAVAJATO A COMBUSTAO` grupo 2 → 119: regras adicionadas na revisão, pois o relatório de CR lista lavajato sob 122 e cortadoras sob 119; ficam antes dos fallbacks por grupo. Lavajato com COMBUST não entra em 122.).
- [ ] **Step 2:** rodar, ver falhar. **Step 3:** implementar. **Step 4:** passar.
- [ ] **Step 5: seed.** `seedCr` grava `CrMaquina { maquinaCod, cr }` só para máquinas sem registro por `maquinaCod` (não mexe nos existentes, nem em registros por `grupo`); dúvidas não são gravadas. Teste em `tests/seed.test.ts`: depois do seed, `PTA001` tem CR 109; mudar para 95 e rodar o seed de novo mantém 95; "PLATAFORMA ELEVATORIA" não tem registro.
- [ ] **Step 6: script** `npm run cr:sugestao` → escreve CSV (`cod;abrev;nome;grupo;cr;regra_ou_duvida`) em stdout, usando `ref.json`. Sem banco.
- [ ] **Step 7: commit** `feat: CR por máquina a partir das regras do Tecnicon`.

### Task 2: Parser 175 no formato real

**Files:** Modify `src/lib/tecnicon/parsers/r175.ts`; create `tests/fixtures/175-formato-real.txt`; modify `tests/lib/parsers.test.ts`.

Formato real (o layout, nunca os dados): cabeçalho de página repetido (`K3 LOCADORA ... FOLHA: n/N`, `RESUMO NF DE SAIDA  PERIODO: dd/mm/aaaa A dd/mm/aaaa`, linha de colunas `DATA NF ESP SER CODIGO NOME DO CLIENTE TIPO VALOR TOTAL CIOF DESCRICAO CIOF CARTEIRA`); linha de nota `dd/mm/aaaa  <NF> FAT 01  <cod> <nome até 40 col> V  <valor>  <ciof> <descr ciof>  <carteira>`; devolução **sem TIPO e sem SER** com valor negativo; `TOTAL DO DIA:`; no fim `TOTAL A VISTA:`, `TOTAL A PRAZO:`, `TOTAL GERAL:`.

- [ ] **Step 1: fixture sintética** com 3 dias e 2 folhas; um dia que só tem uma devolução (`-1.500,00`); o nome de um cliente colado no V (`... IMOBILIAR V`); valores inventados; soma dos dias = TOTAL GERAL.
- [ ] **Step 2: teste** `parse175(fixture)` → 3 dias com valores esperados, `totalGeral` certo; a fixture antiga continua passando.
- [ ] **Step 3:** abrir o dia com `/^(\d\d\/\d\d\/\d{4})\s+\d+\s/` (data + número da NF no começo da linha), sem exigir V/P. Atualizar o comentário apontando a divergência do §7.5. **Step 4:** passar. **Step 5: commit.**

### Task 3: Parser 2304 no formato real

**Files:** Modify `src/lib/tecnicon/parsers/r2304.ts`, `worker/rotinas/estoque.ts`, `worker/rotinas/dashboard.ts`, `worker/tecnicon/mock.ts` (se preciso); create `tests/fixtures/2304-formato-real.txt`; modify `tests/lib/parsers.test.ts` e testes de worker que montam 2304.

**Interface — Produces:** `parse2304(txt: string, opts?: { local?: number }): { itens: Item2304[]; totalGeral: number; local: number | null }`.

- [ ] **Step 1: fixture sintética** imitando o real: título `RELATORIO DE AUXILIO AO BALANCO - DATA BALANÇO: ...`, linhas de filtro (`TODOS PRODUTOS GRUPO: ...`, `LOCALIZACAO: 0 A ZZZZZZZ  ORDENADO POR: LOCALIZACAO ESTOQUE:AMBOS`, `LOCAL ESTOQUE: 3 A 3  STATUS DO PRODUTO: TODOS`), cabeçalho de colunas, cabeçalho de página repetido no meio, linhas em branco, itens com `0,000` e com saldo, coluna LOCALIZACAO às vezes preenchida, um item **sem referência**, e itens cuja referência e descrição estão em posições diferentes das do cabeçalho (desalinhadas, como no PDF). Produtos inventados. `TOTAL GERAL: N` sem separador de milhar.
- [ ] **Step 2: testes:** itens com `referencia`/`descricao` corretos inclusive nas linhas desalinhadas e na sem referência; `local` = 3; `parse2304(fixture, { local: 3 })` passa; `parse2304(fixture, { local: 16 })` lança `RelatorioInvalido` com mensagem `Relatório 2304: local 3 no relatório, esperado 16`; fixture antiga (`LOCAL: 16 - ...`) continua passando com `{ local: 16 }`; texto sem linha de local passa com qualquer `local` (não dá para conferir).
- [ ] **Step 3: implementar.** Local: `/LOCAL ESTOQUE:\s*(\d+)\s+A\s+(\d+)/` (se início ≠ fim → erro "faixa de locais") ou `/^\s*LOCAL:\s*(\d+)\b/`. Referência/descrição: dividir o trecho entre código e quantidade (`m[2]`) por `/\s{2,}/`; com 2+ partes → referência = 1ª, descrição = resto juntado por espaço; com 1 parte → se o cabeçalho foi visto e há texto não-branco em `[colRef, colDesc)` da linha, fatiar por posição como hoje; senão referência = '' e descrição = a parte. Ignorar a linha de cabeçalho repetida.
- [ ] **Step 4:** `estoque.ts` chama `parse2304(txt, { local: LOCAL_PECAS })`; `dashboard.ts` passa `{ local }`. Ajustar fixtures/mocks dos testes de worker se necessário (sem enfraquecer asserts).
- [ ] **Step 5:** passar. **Step 6: commit.**

### Task 4: 2620 no formato real (só teste) e verificação local com os textos reais

**Files:** create `tests/fixtures/2620-formato-real.txt`; modify `tests/lib/parsers.test.ts`; create `tests/real/relatorios-reais.test.ts`; modify `README.md` (seção Pendências/Testes).

- [ ] **Step 1: fixture sintética 2620** imitando o real: cabeçalho com `MARCA: 0 A ... CLASSIFICACAO ...`, `VENDEDOR: 0 A 99999999 FILIAL: 0 A 999 SUB-GRUPO: ...` repetido por página; hierarquia `MARCA:` → `VENDEDOR:` → `SUB-GRUPO:` → `FAMILIA:` → linhas `<cod cliente> <nome cliente> dd/mm/aaaa <NF> <cod> <REFERENCIA> <descrição> <qtde 1,00> <valor>`; `TOTAL DA FAMILIA`, `TOTAL DO SUB-GRUPO`, `TOTAL DO VENDEDOR`, `TOTAL DA MARCA`; o mesmo vendedor reaparecendo sob a segunda MARCA; uma linha negativa; uma linha só com quantidade `40,000` e sem valor (deve ser ignorada sem erro); `TOTAL GERAL` **sem dois-pontos**. Nomes de clientes/vendedores inventados.
- [ ] **Step 2: teste** do 2620 com essa fixture (porVendedor/porSubgrupo/total). Se falhar, corrigir o parser minimamente.
- [ ] **Step 3: teste local opcional** `tests/real/relatorios-reais.test.ts`: `describe.skipIf(!process.env.K3_REAL_DIR)`; lê `*175*.layout.txt`, `*2620*.layout.txt` e os três `*2304*.layout.txt` do diretório (casar pelo nome ou pelo conteúdo `LOCAL ESTOQUE: n`), roda os parsers com `{ local }` e verifica: sem exceção; 2304 com `itens.length === totalGeral` e nenhuma referência contendo 2+ espaços seguidos; 175/2620 com total > 0. Nenhum valor real escrito no teste.
- [ ] **Step 4:** rodar `K3_REAL_DIR=/tmp/k3-real npx vitest run tests/real` (nomes: os arquivos têm o prefixo do upload — ver `ls /tmp/k3-real`) e o suite sem a variável (o teste fica pulado).
- [ ] **Step 5: README:** como rodar o teste com textos reais (fora do repo) e atualizar Pendências: CR por regra + lista de dúvidas; relatório real lido do PDF, falta confirmar o texto da tela do Tecnicon (textarea) e um 2304 do local 16.
- [ ] **Step 6:** `npx tsc --noEmit` + `npx vitest run` completos. **Commit.**

---

## Adendo 2026-12-18 (respostas do usuário + 2304 do local 16)

Decisões do usuário: **plataformas elétricas de 16 m → CR 126**; **todas as outras dúvidas → CR 95**. Leitura do 2304 real do local 16: o parser atual lê sem erro (itens = TOTAL GERAL, local 16 detectado), mas o PDF veio com `ESTOQUE:AMBOS`, ou seja, ~95% das linhas com saldo 0; a automação pede "Positivo", mas o `selectOption` falha em silêncio (`.catch(() => {})`), e aí a tela de consumo listaria milhares de peças sem saldo.

### Task 5: CRs decididos pelo usuário

**Files:** `src/lib/consumo/cr-regras.ts`, `tests/lib/consumo/cr-regras.test.ts`, `tests/seed.test.ts`, README.

- [ ] **Step 1: testes:** (`GEINE ELETRICA 16 METROS`,1)→126; (`PLATAFORMA GENIE 16M`,1)→126; (`PLATAFORMA ART. GENIE 16M`,1)→126; (`PLATAFORMA ELEVATORIA`,5)→95; (`PLATAFORMA`,5)→95; (`PTA`,5)→95; (`PTA011`,5)→95; (`GERAL PTAs`,5)→95. Teste de todas as máquinas do `ref.json`: nenhuma dúvida; todas com `crValidoParaOS`. A regra/motivo dessas entradas diz "decisão do usuário (18/12/2026)".
- [ ] **Step 2:** falhar; **Step 3:** implementar: `16|ELETRICA → 126`; plataforma sem altura ou sem combustível ou fora da tabela → 95 com regra `plataforma genérica: CR 95 (decisão do usuário)`. Manter o tipo `SugestaoCr` com dúvida (pode voltar a ser usado), mas nenhuma regra atual a produz. **Step 4:** passar.
- [ ] **Step 5:** seed: o teste de "PLATAFORMA ELEVATORIA sem registro" passa a esperar CR 95; continua valendo "não sobrescreve o que o admin mudou". README Pendências: tirar as dúvidas de CR.

### Task 6: Estoque de peças só com saldo positivo

**Files:** `worker/rotinas/estoque.ts`, `worker/tecnicon/playwright/index.ts`, `tests/worker/estoque.test.ts`, `tests/fixtures/2304-formato-real.txt` só se precisar.

- [ ] **Step 1: teste** em `estoque.test.ts`: relatório (sintético) com itens de saldo 0 e > 0 → `Peca` recebe só os de saldo > 0; uma peça que estava no banco e agora vem com 0 é removida (some da tela, como no relatório "Positivo"); `detalhes.itens` = nº de linhas do relatório e o resumo continua "N peças com saldo".
- [ ] **Step 2:** falhar; **Step 3:** em `verificarEstoque`, depois do `parse2304` (validação pelo total segue sobre todas as linhas), filtrar `qtd > 0` antes de calcular entraram/saíram e gravar. **Step 4:** passar.
- [ ] **Step 5:** em `playwright/index.ts` (linhas ~97–98), o `selectOption` de "Estoque = Positivo" e "Ordem = Código" não pode falhar em silêncio: trocar o `.catch(() => {})` por um aviso registrado no resumo/log da rotina **ou** deixar o erro subir — escolher: deixar subir com mensagem clara (`Parâmetro "Estoque" não encontrado na tela do 2304`), porque relatório com parâmetro errado não deve ser gravado. Ajustar o teste de automação local (`tests/worker/playwright-campos.test.ts`) se ele cobrir essa tela; se não cobrir, não criar infraestrutura nova.
- [ ] **Step 6:** `npx tsc --noEmit`, `npx vitest run`, `K3_REAL_DIR=/tmp/k3-real npx vitest run tests/real` (agora com 4 arquivos 2304, inclusive o local 16).
