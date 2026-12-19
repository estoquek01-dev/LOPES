# K3 Locações — App de Operações (Consumo de Peças + Dashboard Comercial)

Especificação para o Claude Code. Este documento descreve **exatamente** o resultado que já funciona em produção de teste (dois protótipos e cinco rotinas agendadas que operam o ERP Tecnicon). O objetivo é reconstruir tudo isso num app próprio, com o mesmo visual, as mesmas regras e os mesmos cuidados.

> **Como usar:** coloque esta pasta na raiz do repositório. O `CLAUDE.md` aponta para cá. A pasta `referencia/` tem o código-fonte dos dois protótipos: **eles são o alvo visual e de comportamento**. Em caso de dúvida entre este texto e o protótipo, o comportamento do protótipo vale, salvo onde este documento diz que algo foi um atalho do protótipo e deve ser feito de outro jeito.

---

## 0. Índice

1. Visão geral e arquitetura
2. Identidade visual (dois temas)
3. Usuários, perfis e autenticação
4. Módulo **Consumo de Peças**
5. Módulo **Dashboard Comercial**
6. Modelo de dados
7. Integração com o Tecnicon (regras de tela, códigos e armadilhas)
8. Rotinas agendadas (jobs)
9. Regras invioláveis
10. Critérios de aceite
11. Pendências e decisões em aberto
12. Arquivos de referência

---

## 1. Visão geral e arquitetura

A K3 Locações aluga equipamentos (plataformas elevatórias, compactadores, cortadoras, andaimes etc.). O ERP é o **Tecnicon** (web, `https://tecnicon.k3locacoes.com.br/Tecnicon/Portal`, empresa **31 – K3 LOCADORA**). O app tem dois módulos:

| Módulo | Quem usa | O que faz |
|---|---|---|
| **Consumo de Peças** | mecânicos (retiram peças) e estoquistas (conferem) | Registra retiradas de peças do estoque do **local 16**, num carrinho; o sistema lança no Tecnicon (OS de manutenção por máquina ou consumo interno); às 18h10 o estoquista confere item a item com token; só OS 100% conferidas são fechadas. |
| **Dashboard Comercial** | equipe comercial | Faturamento x meta (R$ 650.000/mês), por vendedor, por subgrupo, taxa de faturamento sobre a capacidade da frota, top 15 itens. Dados dos relatórios do Tecnicon. |

### Arquitetura sugerida (o Claude Code pode adaptar, mantendo as responsabilidades)

```
[Web app (SPA/SSR)] ──HTTP──> [API do app] ──> [Banco Postgres]
                                   │
                                   └──> [Fila de jobs + agendador] ──> [Worker de integração Tecnicon]
                                                                          (API do Tecnicon, se existir;
                                                                           senão automação de navegador headless)
```

- **Stack padrão se o usuário não definir outra:** TypeScript em tudo; Next.js (App Router) + React; Postgres (via Prisma ou Drizzle); auth com sessão em cookie httpOnly; agendador com `node-cron`/BullMQ; worker de integração com **Playwright** (Chromium headless) enquanto não houver API do Tecnicon. Gráficos com **D3 v7** (o protótipo usa D3; manter o mesmo desenho).
- **Fuso horário de tudo:** `America/Sao_Paulo`. Datas de negócio (`dia`) são a data local, formato `AAAA-MM-DD`.
- **Tempo real:** a tela do estoquista e a do mecânico precisam ver mudanças sem recarregar (status do pedido, confirmações, OS abertas). Use SSE/WebSocket ou polling de 10–15 s.
- **Mobile first** na tela de retirada: é usada no celular, na oficina.

---

## 2. Identidade visual

O app tem **dois temas**, um por módulo, exatamente como os protótipos. Fonte, cores e componentes abaixo vêm do código em `referencia/`.

### 2.1 Tema "Consumo de Peças" (claro, laranja e preto)

- Fonte: **Outfit** (Google Fonts, pesos 400/500/600/700/800). Base 15 px.
- Tokens:

```css
--bg:#F5F5F5; --card:#fff; --ink:#0D0D0D; --ink2:#4a4a4a; --mute:#8a8a8a; --line:#e6e6e6;
--acc:#FF6600;  /* laranja K3 */   --acc2:#fff0e5;
--ok:#14804a; --okb:#e2f5ea; --info:#1d5fbf; --infob:#e3edfb;
--warn:#a35a00; --warnb:#fff1dc; --bad:#c22a3a; --badb:#fde6e8; --muteb:#f0f0f0;
```

- **Topo:** faixa preta `#000` fixa (sticky), borda inferior laranja de 4 px; logo K3 laranja (30 px de altura), título "Consumo de Peças"; abas como botões escuros (aba ativa `#1c1c1c` com sublinhado laranja interno de 3 px; contador laranja em pílula na aba "OS abertas"); à direita "OS atualizadas dd/mm hh:mm" e "Estoque atualizado dd/mm hh:mm"; caixa "Olá, NOME" + botão "Sair".
- **Conteúdo:** largura máx. 1200 px; grade 2 colunas (1,25fr / 1fr), vira 1 coluna abaixo de 860 px.
- **Cards** brancos, raio 14 px, borda `--line`, sombra mínima.
- **Inputs:** raio 9 px, borda `#d8d8d8`, foco com contorno `#ffc199` e borda laranja. Código da peça e quantidade em fonte grande (20 px, 600, espaçamento .06em).
- **Chips** (seleção única) em pílula; selecionado = preto. Chips de gravidade coloridos quando selecionados: 1 `#2E9E6B`, 2 `#d99a00`, 3 `#e2561a`, 4 `#c22a3a`.
- **Botões:** primário laranja; `ok` verde; tamanhos `sm`/`lg`.
- **Badges de status:** Aguardando (âmbar), Processando (azul), Lançado (verde), Erro (vermelho), Removido/Cancelado (cinza), "Retirada confirmada" (verde), "Pronta para fechar" (preto), "Faltam N…" (âmbar).
- **Carrinho:** caixa com borda laranja de 2 px e fundo `--acc2`, título "🛒 Carrinho" com contador em pílula laranja.
- **Toasts** no canto superior direito (preto; verde para sucesso; vermelho para erro), 3,8 s.
- **Login:** tela cheia preta `#0D0D0D`, card branco centralizado (380 px), borda superior laranja de 5 px, **logo laranja** (sem inverter cores).
- **Favicon:** "K3" laranja sobre quadrado preto arredondado (`referencia/consumo-pecas/img/favicon.png`).

### 2.2 Tema "Dashboard Comercial" (escuro, verde e lima)

- Tokens:

```css
--k3-bg:#0c5236; --k3-side:#093f29; --k3-card:#0f6142; --k3-line:rgba(255,255,255,.14);
--k3-fg:#fff; --k3-muted:rgba(255,255,255,.72);
--k3-lime:#b9ff5e; --k3-green:#14b552; --k3-blue:#2f6fe0;
```

- Fonte sans-serif do sistema para texto; serifada leve para números grandes (percentual no centro do anel, 2rem, `tabular-nums`).
- **Layout:** barra lateral de 200 px (`--k3-side`) com ícone "hambúrguer" + "Dashboard", **logo K3 branca** (até 168 px), navegação por âncoras (Meta, Vendedores, Subgrupos, Taxa por subgrupo, Top 15 itens) com ícones SVG brancos e divisórias finas; rodapé decorativo de barrinhas brancas. Área principal com título "Comercial K3 Locações", filtro de período em pílula ("De" / "Até", selects de mês), botões de atalho em pílula (Mês atual, Mês anterior, Ano atual, Ano anterior, Tudo; o ativo fica lima com texto `#063a22`).
- Grade de 12 colunas, gap 22 px; cards `--k3-card`, raio 8 px. Abaixo de 980 px tudo vira 1 coluna e a lateral vira barra horizontal.
- **Tooltips** escuros (`#062f1e`) seguindo o mouse.
- **Gradientes:** lima→verde (`#b9ff5e`→`#14b552`/`#0f9e47`), verde→azul (`#14b552`→`#2f6fe0`).
- **Login do dashboard:** fundo com gradiente radial verde, card `--k3-card` 380 px, inputs em pílula escura, botão primário com gradiente verde→lima.

### 2.3 Formatação

- Moeda `R$ 1.234,56` (pt-BR). Formato curto nos eixos: `R$ 1,2 mi`, `R$ 650 mil`, `R$ 800`.
- Percentual com 1 casa (`48,7%`). Quantidades até 3 casas, sem zeros à direita.
- Datas `dd/mm` e `dd/mm hh:mm`; meses `dez/2026`.

---

## 3. Usuários, perfis e autenticação

### 3.1 Perfis

| Perfil | Módulos | Pode |
|---|---|---|
| `estoque` | Consumo | Retirar peças para **qualquer** retirador; ver aba **OS abertas**; **alterar/remover** retiradas (até 18h); **confirmar retiradas** e **finalizar** (com token). |
| `consumo` | Consumo | Só retirar peças **em nome próprio** (campo "Quem está retirando" travado); vê só a aba "Retirar peças" e só as próprias retiradas do dia; sem botão Alterar. |
| `comercial` | Dashboard | Ver o dashboard. |
| `admin` | Todos | Gerar token do dia e tokens por usuário, liberar a conferência antecipada, gerenciar usuários, ver logs das rotinas. |

Um usuário pode ter mais de um perfil (ex.: Tainã é estoque e comercial).

### 3.2 Usuários atuais (login → nome no Tecnicon, código do funcionário)

| Login | Nome | Cód. Tecnicon | Perfis |
|---|---|---|---|
| taina.bloss | TAINÃ BLOSS | 567 | estoque, comercial, admin |
| junior.muller | JUNIOR AUGUSTO MULLER | 390 | estoque, comercial |
| matheus.escobar | MATHEUS ESCOBAR DA SILVA SOARES | 41 | estoque, comercial, **conferência a qualquer hora** |
| gustavo.escher | GUSTAVO ARIEL ESCHER | 16 | estoque, comercial |
| gustavo.santos | GUSTAVO CARVALHO DOS SANTOS | 406 | consumo |
| juliano.grando | JULIANO RIBEIRO GRANDO | 32 | consumo |
| jocemar.lima | JOCEMAR DE LIMA | 35 | consumo |
| yasir.rivas | YASIR OGUN CARRENO RIVAS | 52 | consumo |
| lucas.uzeika | LUCAS FISCHER UZEIKA | 307 | consumo |
| william.minks | CRISTIAN WILLIAM MINKS | 38 | consumo |
| marlon.goncalves | MARLON JEAN GONÇALVES | 34 | consumo |
| (a definir) | CLEITON ROHR | (buscar no Tecnicon) | comercial |

- **As senhas do protótipo não fazem parte deste documento.** No app, crie cada usuário com senha inicial aleatória e troca obrigatória no primeiro acesso (ou reset por admin).
- Senhas com **argon2id ou bcrypt no servidor**. O protótipo validava hash SHA-256 no navegador: isso foi um atalho do protótipo, **não repita**.
- Sessão em cookie httpOnly + SameSite=Lax; expira em 12 h de inatividade; botão "Sair".
- **Toda permissão é checada no servidor** (o protótipo só escondia botões).
- Lista "quem pode conferir" = usuários com perfil `estoque` (hoje: cód. 41, 390, 16, 567). Os demais cargos com acesso à conferência são esses quatro; não existe "lista de estoquistas" separada.

### 3.3 Token de confirmação (conferência)

- Token numérico de **6 dígitos**, **um por dia** (`tokens/AAAA-MM-DD`), gerado por um admin num botão "Gerar token do dia" (no protótipo era pedido ao Claude na conversa).
- Opcional: **token por usuário** no mesmo dia (`porUsuario: {cod: token}`), que só vale quando aquele usuário é quem está conferindo. O token geral continua valendo para todos.
- O campo do token aceita só dígitos (máx. 6), teclado numérico no celular.
- Sem o token correto: "Confirmar retirada" e "Finalizar e liberar baixas" são recusados (mensagem: "Token inválido para este usuário. Solicite o token correto ao responsável.").
- Validação **no servidor**; registre quem confirmou, quando e com qual tipo de token (geral/pessoal). Limite de tentativas (ex.: 5 erros → bloqueio de 10 min).
- **Liberar conferência agora** (admin): flag `liberarAgora` no token do dia → a conferência abre antes das 18h10 para todos, só naquele dia.
- **Conferência a qualquer hora** por usuário: flag `confLivre` (hoje só `matheus.escobar`). O token continua exigido.

---

## 4. Módulo Consumo de Peças

Duas abas: **Retirar peças** e **OS abertas** (esta só para perfil `estoque`).

### 4.1 Aba "Retirar peças"

Coluna esquerda: card **"Retirar peças"** (subtítulo: "Adicione os itens ao carrinho e envie. O lançamento no Tecnicon é feito pelo sistema."). Coluna direita: card **"Retiradas de hoje"**.

**Formulário (um item por vez, vai para o carrinho):**

1. **Quem está retirando \*** — select com todos os funcionários ativos (ordem alfabética). Perfil `consumo`: fixo no próprio nome, desabilitado. Perfil `estoque`: começa no próprio nome, pode trocar.
2. **Código da peça \*** — input numérico grande com autocompletar (código + descrição). Ao digitar, mostra abaixo (caixa tracejada):
   - "**DESCRIÇÃO** · UN · ref. REFERÊNCIA"
   - "Disponível: **N UN**" em verde (>0) ou vermelho (≤0)
   - nota cinza: "(X em OS abertas, ainda não baixados)" e/ou "(Y já pedidos/no carrinho)".
   - Código inexistente: "Código não encontrado no estoque de peças (local 16) ou sem saldo." (vermelho).
3. **Quantidade \*** — botões **−** e **+** grandes (52 px) ao redor do input; mínimo > 0; aceita fração (até 3 casas).
4. **Destino \*** — chips: **Máquina**, **Consumíveis**, **EPI**, **Manut. veículos**. (Não existe destino "Ferramentas / CIOF 1005": foi removido e **não pode** ser oferecido.)
5. Se **Máquina**: caixa com input **Máquina \*** (autocompletar por código, abreviatura de patrimônio como `PTA047`, ou nome; ao escolher, normaliza para "CÓD - NOME (ABREV)"). Depois:
   - Se a máquina **já tem OS aberta** no Tecnicon → nota verde: "Esta máquina já tem a **OS N** aberta (obs). A peça entra nessa OS."
   - Se **já existe um pedido de hoje abrindo OS** para essa máquina (ainda sem número) → nota verde: "Já existe uma OS sendo aberta para esta máquina hoje (Corretiva interna, Leve 72h). A peça entra nela." e herda atendimento/manutenção/gravidade/serviço desse pedido (`mesmaOSde`).
   - Senão → nota azul "Sem OS aberta para esta máquina: uma nova OS será criada no Tecnicon." e aparecem os chips obrigatórios: **Atendimento** (Interno/Externo), **Manutenção** (Corretiva/Preventiva), **Gravidade** (Leve · 72h / Média · 48h / Grave · 24h / Gravíssimo · 8h), **Tipo de serviço** (Mecânico / Elétrico / Hidráulico / Revisão). Escolher "Preventiva" pré-seleciona "Revisão".
6. **Observação (opcional)** — até 120 caracteres.
7. Rodapé: resumo à esquerda ("Consumo interno · EPI · CIOF 1006 · CR 5" ou "Nova OS: Corretiva interna PTA047") e botão **"➕ Adicionar ao carrinho"**.

**Validações** (toast vermelho, não adiciona): funcionário escolhido; código válido; quantidade > 0; quantidade ≤ disponível; destino escolhido; máquina escolhida; para OS nova, os quatro campos.

**Carrinho** (aparece quando tem item): lista "**QTD UN** · DESCRIÇÃO" com linha cinza "RETIRADOR · DESTINO · OBS" e botão ✕ por item; botões "Limpar carrinho" e **"Enviar todas as retiradas"**. Cada item vira **um pedido separado** (mesmo horário). Se um item falhar, os outros seguem; toast "N retirada(s) enviada(s)".

**Saldo disponível (regra de negócio importante):**

```
disponível(cod) = saldo do relatório 2304 (local 16)
                − soma das qtds desse código em itens de OS ABERTAS no Tecnicon
                − soma das qtds em pedidos "Aguardando"/"Processando"
                − soma das qtds no carrinho atual
```

O Tecnicon **só baixa o estoque quando a OS é fechada**. Por isso o saldo do relatório ainda inclui o que está em OS aberta, e o app precisa descontar. O saldo gravado pela rotina é o **do relatório, sem desconto**; o desconto é feito só na tela e na validação.

**Retiradas de hoje:** lista do dia, mais recente em cima. Cada linha: "QTD UN · DESCRIÇÃO", "hh:mm · RETIRADOR · DESTINO · OS N | OS a abrir | Consumo interno · NF N · (erro em vermelho) · alteração pedida: N", badge de status e botão **Alterar** (só `estoque`, só antes das 18h, não em Removido/Cancelado/Erro, nem com alteração pendente). Perfil `consumo` vê só as próprias. Subtítulo: "Pode alterar ou remover itens até as 18h." / depois das 18h: "Após as 18h as OS são encerradas; alterações só com o responsável."

**Modal Alterar:** "Alterar retirada" · produto, qtd, destino. Campos: **Nova quantidade** (0 = remover), **Motivo \*** (Devolução de peça / Erro de preenchimento / Peça errada / Outro), **Observação**. Regras:
- Pedido ainda "Aguardando" → altera o próprio pedido (qtd 0 → status "Removido"), registra no `historico`.
- Pedido já "Lançado" → marca `alteracaoPendente` e cria um pedido `tipo:"alteracao"` para a rotina corrigir no Tecnicon.
- Aumentar a quantidade exige saldo disponível.

### 4.2 Aba "OS abertas" (perfil `estoque`)

**KPIs** (3 cards): **OS abertas** (com "+ N sendo aberta(s)"), **Valor em aberto** (soma do valor das OS no Tecnicon), **Itens aguardando lançamento**.

**Aviso** no topo:
- Antes da conferência (azul): "As OS ficam abertas até as **18h** para alterações ou remoções de itens. Às **18h10** começa a conferência do estoque: cada item é confirmado e só as OS com todos os itens confirmados são fechadas."
- Na conferência (âmbar): "**Conferência do estoque.** Confirme cada item que foi realmente retirado. Uma OS só é fechada se **todos** os itens estiverem confirmados; as outras continuam abertas. **É necessário o token de confirmação** para confirmar ou finalizar."
- Depois de liberar (azul): "Baixas liberadas às hh:mm por NOME: OS a, b. O sistema fecha no Tecnicon na próxima rodada."
- Depois do fechamento (verde): "Fechamento concluído às hh:mm: OS x fechada(s). Não fechadas: OS y (motivo)."

**Lista de OS** (cards): cabeçalho "OS N" + badge de situação, "MÁQUINA · aberta dd/mm hh:mm · TAREFA · GRAVIDADE", "OBS · FUNCIONÁRIO", e à direita "Valor da OS **R$**" + "x/y confirmados". Tabela: Código | Peça | Qtd | Retirado por | Situação | ação. Pedidos ainda não lançados aparecem na OS com o badge do status (e "Ainda não lançado no Tecnicon" na conferência). OS sendo aberta aparece como "Nova OS · sendo aberta" com máquina, manutenção/atendimento, gravidade, serviço.

**Conferência** (a partir das **18h10**, ou antes se `liberarAgora`/`confLivre`):
- Barra no topo: **Quem está conferindo** (fixo no usuário logado, desabilitado), **Token de confirmação \*** ("Solicite o token ao responsável"), resumo "X de Y itens confirmados · N OS pronta(s) para fechar".
- Cada item lançado tem **Confirmar retirada** (verde) ou, se confirmado, badge "Retirada confirmada" + "NOME · hh:mm" e botão **Desfazer**.
- Situação da OS: "OS ainda não aberta no Tecnicon" · "Tem item aguardando lançamento" · "OS sem itens" · "Faltam N item(ns) a confirmar" · **"Pronta para fechar"** · **"Liberada para fechamento"**.
- Chave do item confirmado: `{dia}_{OS}_{código}_{n}` (n = ocorrência do mesmo código na mesma OS: 1, 2…).
- Barra fixa no rodapé: texto + botão **"Finalizar e liberar baixas confirmadas (N)"** → modal listando as OS prontas (número, máquina, itens, valor) → **"Liberar N OS"**.

**Regras da liberação (corrigem bugs já vistos no protótipo):**
1. Só entram OS com **todos** os itens confirmados e **sem** pedido pendente de lançamento.
2. **Liberar de novo não apaga liberações anteriores do mesmo dia**: a lista nova = liberadas antes (ainda não fechadas) + prontas agora.
3. **OS liberada que ganha item novo volta a ficar pendente**: considere uma OS "liberada" só se a lista liberada tem pelo menos tantos itens quanto a OS tem agora. Se entrou peça depois, o item novo ganha botão "Confirmar retirada" e a OS precisa ser liberada de novo.
4. Item de OS liberada não pode ser confirmado/desfeito ("Esta OS já foi liberada para fechamento.").

### 4.3 Horários do módulo

| Horário | Efeito |
|---|---|
| até 17h59 | Alterar/remover retiradas permitido (perfil estoque). |
| 18h00 | Fim das alterações. A última rodada de lançamento acontece às 18h. |
| 18h10 | Abre a conferência (exceto liberações antecipadas). |
| 18h47–21h47 | Rodadas de fechamento das OS liberadas. |

---

## 5. Módulo Dashboard Comercial

Página única com rolagem; âncoras na lateral. Tudo responde ao **filtro de período** (mês inicial e final, `AAAA-MM`; se inverter, troca). Padrão: mês atual. Atalhos: Mês atual, Mês anterior, Ano atual (jan até o último mês com dados), Ano anterior (jan–dez), Tudo.

**Cabeçalho:** frase-resumo "Em **dez/2026**, o faturamento foi de **R$ X**, **Y%** da meta…" (números em lima) e "Atualizado em dd/mm/aaaa hh:mm". Se o período tem mês incompleto, cite "(dados até o dia N)".

### 5.1 Cálculos (manter as fórmulas)

- `meses` = número de meses do período. `META_MENSAL = 650000`.
- **meta_periodo**: `faturado` = soma de `nf_saida_mensal.faturamento` no período; `meta = 650000 × meses`; `falta = max(0, meta − faturado)`; `percentual = faturado/meta × 100` (1 casa).
- **faturamento_vendedor**: soma de `vendas_vendedor.valor` por vendedor no período; remove zeros; ordena desc.
- **faturamento_subgrupo**: soma por subgrupo só dos subgrupos de **máquina**; os outros somados numa barra **"OUTROS"** (cinza); remove zeros; desc.
- **taxa_subgrupo**: capacidade mensal do subgrupo = Σ `capacidade_mensal` dos itens do subgrupo (**exceto Balancim, subgrupo 246**); capacidade do período = capacidade mensal × meses (cada mês conta inteiro, inclusive o mês em andamento); taxa = faturado do subgrupo ÷ capacidade do período × 100.
- **ocupacao_geral** ("taxa geral das máquinas"): Σ faturado ÷ Σ capacidade dos subgrupos de `taxa_subgrupo`.
- **top15_itens**: os 15 itens (com `cod_locacao`) de maior `capacidade_mensal`; para cada um, capacidade do período, faturado no período (`vendas_itens_top15` por `cod_locacao`) e taxa.
- `capacidade_mensal` = `qtd_total × valor_mensal`; `qtd_total` = qtd no **local 3 (manutenção) + local 14 (para locação) + local 15 (em locação)**; `valor_mensal` = coluna **Mensal (28d)** da Tabela Comercial (sem desconto e sem seguro). O mapeamento item → código de locação → valor está em `referencia/dashboard-comercial/dados/itens_locacao_valor_mensal.csv`.
- Subgrupos que **não** são máquina: 17, 24, 48, 79, 161, 185, 390, 406, 475, 499, 505, 512, 529.

### 5.2 Cards e gráficos (ordem e tamanhos da grade de 12 colunas)

1. **Faturamento por vendedor** (7 col): linha com área em gradiente lima→verde translúcido; ponto branco com contorno azul em cada vendedor e rótulo curto acima; **linha tracejada branca da meta do período** com texto "Meta do período R$ …"; eixo Y em formato curto com grade fina; nomes inclinados −35° se não couberem. Tooltip: vendedor, valor, % da meta.
2. **Percentual atingido sobre a meta** (5 col): **anéis concêntricos** — externo = % da meta (gradiente lima→verde; lima sólido se ≥ 100%), interno = taxa geral das máquinas (gradiente verde→azul); trilhos brancos 14%; pontas arredondadas; percentual grande no centro. Legenda: Faturado, Meta do período (N meses), Falta para a meta, Anel interno: taxa geral das máquinas.
3. **Faturamento por subgrupo de máquinas** (12 col): colunas verticais com gradiente lima→verde (OUTROS cinza), rótulos −45°, valor curto acima de cada coluna quando a coluna tem ≥ 34 px.
4. **Taxa dos 3 itens de maior capacidade** (5 col): três mini-anéis (azul, verde, verde-água) com % no centro e nome do item embaixo. Texto: "Faturado ÷ quanto o item pode faturar no período."
5. **Taxa de faturamento por subgrupo** (7 col): barras horizontais com gradiente, linha tracejada em 100%. Texto: "Faturado ÷ capacidade (máquinas em manutenção, para locação e em locação × valor mensal da tabela × meses). A linha marca 100%."
6. **Top 15 itens com maior capacidade de retorno** (12 col): barras horizontais duplas — barra clara = 100% do que o item pode faturar no período; barra verde = faturado; rótulo com valor/taxa.
7. **"Como os números foram montados"** (bloco recolhível, `details`): meta, fontes de cada número, devoluções negativas, locais 3/14/15, Tabela Comercial, Balancim fora da taxa, itens sem valor na tabela (plataformas articuladas 20039, 21340, 28776, 32650; perfurador BFG520 85335; placa VP18 23009; mangotes avulsos).

Estados: carregando (esqueleto "—"), sem dados ("Sem faturamento no período."), erro.

O código de desenho de todos os gráficos está em `referencia/dashboard-comercial/index.html` (funções `K3.anel`, `k3Barras`, desenhos `donut`, `vendedores`, `subgrupos`, `taxa-subgrupo`, `itens`). Esse HTML roda dentro de um runtime de dashboard (`dash.calc`, `dash.draw`, `dash.data`): **reaproveite o D3 e o visual, troque essa camada por chamadas à API do app.**

---

## 6. Modelo de dados

Tabelas sugeridas (nomes podem mudar; campos e significados não).

**usuarios**: id, login (único), nome, cod_funcionario, perfis[], conf_livre (bool), ativo, senha_hash, criado_em, ultimo_login.

**funcionarios** (espelho do Tecnicon, Ativo=S): cod, nome, setor.
**maquinas** (proc. produtivo 5): cod, nome, abreviatura (ex. `PTA047`), grupo, ativo.
**pecas** (relatório 2304, local 16): cod, referencia, descricao, saldo, unidade, atualizado_em. *Peça que saiu do relatório sai da lista (saldo 0); peça nova entra.*

**pedidos** (uma linha por item retirado):
`id, tipo ('consumo'|'alteracao'), dia, criado_em, criado_por, status ('Aguardando'|'Processando'|'Lançado'|'Erro'|'Removido'|'Cancelado'), func_cod, func_nome, codigo, produto, un, qtd, destino ('maquina'|'1001'|'1002'|'1006'), obs,`
máquina: `maquina_cod, maquina_nome, maquina_abrev, os_ref (OS já aberta), mesma_os_de (id do pedido que abre a OS), atendimento, manutencao, gravidade (1–4), servico (1|2|3|58), os_numero,`
consumo interno: `ciof, cr, consumo_seq, nf, nf_sequencial,`
controle: `processado_em, erro, historico (json: [{em,de,para,motivo,obs}]), alteracao_pendente (json)`;
alteração: `ref_id, qtd_anterior, qtd_nova, motivo`.

**os_abertas** (espelho do Tecnicon, regravado a cada rodada): numero, cmaq, maquina, data, hora, tarefa, gravidade, obs, funcionario, valor, atualizado_em; **os_itens**: os_numero, ordem, codigo, produto, qtd, func, valor_unit, valor_total. *A lista de itens tem de ser completa e na ordem do Tecnicon (uma linha por produto): é o que o estoquista confirma.*

**conferencias**: chave `{dia}_{OS}_{codigo}_{n}`, dia, os, codigo, produto, qtd, por_cod, por_nome, em, tipo_token. Desfazer = apagar.

**fechamentos** (um por dia): dia, status ('Liberado'|'Concluído'), liberado_em, liberado_por, os (json: [{numero, cmaq, maquina, itens:[{codigo,produto,qtd,conf_por}]}]), resultado (json: {numero:{fechada, motivo}}), concluido_em, historico.

**tokens**: dia, token, por_usuario (json), liberar_agora, gerado_em, gerado_por.

**dashboard**: `nf_saida_mensal(mes, faturamento, dias_faturados, dias_no_mes, dias_cobertos, extraido_em)`, `vendas_vendedor(mes, vendedor_cod, vendedor, valor)`, `vendas_subgrupo(mes, subgrupo_cod, subgrupo, maquina, valor)`, `vendas_itens(mes, cod_locacao, valor)`, `capacidade_itens(cod_estoque, cod_locacao, item, categoria_tabela, subgrupo_cod, subgrupo, qtd_manutencao, qtd_para_locacao, qtd_em_locacao, qtd_total, valor_mensal, capacidade_mensal)`.

**execucoes_rotina** (log de cada job): rotina, inicio, fim, status, resumo, detalhes, erros. Mostrar numa tela de admin.

Todo dado de 2025-01 em diante deve ser mantido (o dashboard tem "Tudo" e "Ano anterior").

---

## 7. Integração com o Tecnicon

### 7.1 Acesso

- Portal: `https://tecnicon.k3locacoes.com.br/Tecnicon/Portal`. Login → **Empresa 31 – K3 LOCADORA** → **Local 1 – ESTOQUE PARA LOCAÇÃO** (o local 1 serve **só para entrar**; nenhum lançamento usa local 1).
- Credenciais do usuário de integração em **variáveis de ambiente/cofre**, nunca no código nem em log.
- Se o campo de senha ficar cinza/carregando, aguardar e clicar "Entrar" de novo (uma vez).
- "Sessão Expirada" no meio: voltar ao portal e refazer o login.
- Uma rotina por vez no Tecnicon (fila serial ou trava), para não disputarem a mesma sessão.
- Diálogos do navegador: "Deseja atualizar o estoque?" e o aviso de NF devem ser **aceitos** (no Playwright: `page.on('dialog', d => d.accept())`).

### 7.2 Códigos

**OS (consumo por máquina):**

| Campo | Regra |
|---|---|
| Cód. Tarefa | **48** Corretiva interna · **49** Corretiva externa · **65** Manutenção preventiva |
| Gravidade | 1 LEVE 72HRS · 2 MÉDIA 48HRS · 3 GRAVE 24HRS · 4 GRAVISSIMO 8HRS |
| Urgência | 1 ATENDIMENTO EXTERNO · 2 ATENDIMENTO INTERNO |
| Tendência (tipo de serviço) | 1 CONCERTO MECANICO · 2 CONCERTO ELÉTRICO · 3 CONCERTO HIDRAULICO · 58 REVISÃO |
| Centro de Resultado | **95 ou 107 a 126**, restritamente, conforme a máquina. Já usados: 107 PTA TESOURA, 109 PTA 16M DIESEL, 110 PTA 18M DIESEL, 111 PTA 20M DIESEL, 115 COMPACTAÇÃO DE SOLO, 119 EQUIP. COMBUSTÃO, 122 EQUIP. ELÉTRICOS, 125 PTA 20M ELÉTRICA, 126 PTA 15M ELÉTRICA. |
| Cód. Funcionário | quem retirou |
| Observação | `CORRETIVA|PREVENTIVA INTERNA|EXTERNA <máquina>` — PTA usa a **abreviatura** (`CORRETIVA INTERNA PTA047`); as outras máquinas usam o **nome** (`CORRETIVA INTERNA MOTOBOMBA B4T`). Acrescente a obs do pedido. |
| Status | A = Aberto · F = Fechado |

**Consumo interno (consumo geral):**

| Tipo | CIOF | CR |
|---|---|---|
| Consumíveis | 1001 | 94 |
| Manutenção de veículos | 1002 | 94 |
| EPI | 1006 | 5 |
| ~~Ferramentas~~ | ~~1005~~ | **Nunca usar.** Pedido com 1005 → status Erro "CIOF 1005 (Ferramentas) não deve ser usado". |

Outros: processo produtivo das máquinas de locação = **5**; estoque de peças = **local 16**; funcionário ativo = **S**; CIOF 992/9922 são entradas internas (só leitura).

### 7.3 Caminhos de tela

- **Criar OS:** PPCP → PCM → Controle de Manutenção → Ordem de Serviço Manutenção de Máquina → Incluir (+) → data/hora atuais já vêm → Cód. Máquina (Tab, conferir nome) → **CR** → Cód. Tarefa → Cód. Funcionário → Observação → Gravidade, Urgência, Tendência → Salvar (✓) → anotar Nº O.S.
- **Incluir peça na OS:** OS selecionada → Opções → Produtos → + → Cód. Produto, Quantidade, **Local 16**, Data Consumo = hoje → ✓ → fechar no X → ✓ salvar a OS.
- **Alterar/remover peça (pedido de alteração):** mesma tela Opções → Produtos da OS, alterar quantidade ou excluir o item; ou no consumo interno.
- **Consumo interno:** ERP → Materiais → Consumo Interno → Consumo Interno → + → Data hoje, CIOF, CR, Observação → ✓ → Itens Consumo → + → Local 16, Produto, Funcionário, mesmo CR, Quantidade, CIOF (sem máquina) → ✓ → fechar no X → OK em "Deseja atualizar o estoque?" → OK em "Processamento concluído! Gerada nota de sequencial: X, com Nº Y" (gravar `nf` = Y e `nf_sequencial` = X).
- **Valor/itens da OS:** OS selecionada → Opções → Produtos → Ações → **Ver Custos** → tela "Ver Custos dos Produtos da OS": Cód. Produto, Descrição, Quantidade, Valor Unit., Valor Total; linha **Totais** = valor da OS.
- **Fechar OS:** OS selecionada na grade → **Ações → Fechamento da OS Manutenção** → conferir Nº da OS, Data/Hora Conclusão já preenchidas → **Cód. Funcionário = quem retirou a ÚLTIMA peça da OS** (Tab para conferir) → OK → OK em "Fechamento da OS realizado com Sucesso!" → conferir Status "Fechado". Não preencher Observações, Defeito, Causa, Procedimento, Medidor.
- **Consultas:** Máquinas: PPCP → Engenharia do Produto → Máquinas → Máquinas → Consultar Cód. Processo Produtivo = 5. Funcionários: PPCP → MES → Funcionários → Cadastro de Funcionários → Consultar Ativo = S. OS abertas: OS Manutenção de Máquina → Consultar Status contém A. Imprimir grade: ícone de impressora → marcar campos → Visualizar.

### 7.4 Armadilhas já encontradas (tratar no código)

1. Ao informar a máquina, o **CR vem pré-preenchido** (ex.: 40). Limpar e digitar o CR correto; conferir código + nome antes de salvar.
2. Na inclusão de produto da OS, o **Local vem 1**. Limpar e digitar **16**.
3. Nos itens de consumo interno, o **CIOF vem 994**. Limpar e digitar o CIOF certo.
4. **Ações → Fechamento da OS Manutenção** às vezes não abre no primeiro clique: abrir Ações de novo e clicar outra vez (uma vez só).
5. **Nunca fechar OS por "Alterar"**: o campo Status fica bloqueado nesse modo.
6. Diálogos `confirm`/`alert` do navegador travam a automação se não forem aceitos.
7. Relatórios: depois de Imprimir → "Tipo de Visualização: **Texto**" → Visualizar, aguardar 5–10 s. O texto fica num `textarea` dentro do shadow root de `#mmRelatorio`: `document.getElementById('mmRelatorio').shadowRoot.querySelector('textarea').value`.
8. Abrir relatório por código: menu lateral **My System** → digitar o código em Pesquisar → Enter → clicar. "Voltar" retorna aos parâmetros; o X fecha o relatório.
9. Números do Tecnicon vêm em pt-BR: `1.018,000` = 1018; `-1.234,56` = −1234,56.

### 7.5 Relatórios e parsers (validar sempre contra o total)

**2304 – Auxílio ao Inventário** (peças do local 16; também locais 3/14/15 para o dashboard). Parâmetros: Data = hoje · Grupo 0–99999999 · Subgrupo 0–99999999 · Ordem dos Produtos = Código · Estoque = Positivo · Marca 0–99999999 · Localização 0–ZZZZZZZ · Produtos = Todos · Local Inicial = Local Final · Considerar = Ambos · "Dividir por Grupo/Subgrupo" desmarcado (para o local 16; marcado nos locais 3/14/15 do dashboard). Cabeçalho: `PRODUTO REFERENCIA DESCRICAO QT.EST.ATUAL CONTAGEM UN LOCALIZACAO`. Linha de item:

```js
/^\s+(\d+)\s+(.*?)\s+(-?[\d.]+,\d{3})\s+_+\s*(\S*)/   // código, (ref+desc), qtd, unidade
// referência e descrição: fatiar pela posição das colunas REFERENCIA e DESCRICAO do cabeçalho
```

**Validação:** nº de itens lidos = `TOTAL GERAL: N`. Se não bater, não grave nada.

**175 – Resumo NF Saída por Período** (faturamento). Marcar "Somente Receitas" e "Considerar Devoluções".

```js
const re=/^(\d\d\/\d\d\/\d{4})\s+.*\s([VP])\s+(-?[\d.]+,\d\d)\s+\d+\s/;   // abre o dia
/TOTAL DO DIA:\s+(-?[\d.]+,\d\d)/                                          // soma do dia
/TOTAL GERAL:\s+(-?[\d.]+,\d\d)/                                           // conferência
```

**Validação:** Σ TOTAL DO DIA = TOTAL GERAL (diferença < R$ 0,02).

**2620 – Vendas por Marca/Vendedor/Subgrupo/Família/Cliente**. Marcar "Visualizar Preço Dia".

```js
/^VENDEDOR:\s+(\d+)\s+(.*)$/        // ignorar linha que tem " A \d+ FILIAL"
/^SUB-GRUPO:\s+(\d+)\s+(.*)$/
/^TOTAL DO VENDEDOR\s+\S+\s+(-?[\d.]+,\d\d)/
/^TOTAL DO SUB-GRUPO\s+\S+\s+(-?[\d.]+,\d\d)/
/(\d\d)\/(\d\d)\/(\d{4})\s+(\d+)\s+(\d+)\s+(.*?)\s+(-?[\d.]+,\d+)\s+(-?[\d.]+,\d\d)(\s+-?[\d.]+,\d+)?\s*$/
// grupo 5 = código do produto (cod_locacao), grupo 8 = valor; mês = ano-mês da data
```

**Validação:** cada subtotal de vendedor e de subgrupo bate com a soma das linhas; Σ linhas = TOTAL GERAL; Σ por vendedor = Σ por subgrupo = TOTAL GERAL do 2620; Σ faturamento dos meses = TOTAL GERAL do 175. Devoluções entram **negativas**.

---

## 8. Rotinas agendadas (jobs)

Todas em `America/Sao_Paulo`, segunda a sexta. Cada rotina grava log em `execucoes_rotina` e termina com um resumo de 1–2 frases.

| Rotina | Horários | Resumo |
|---|---|---|
| **Verificar estoque de peças** | 6h30, 11h30, 14h30, 17h30 (meia hora antes de cada lançamento) | Relatório 2304 local 16 → atualiza lista de peças e saldos. |
| **Lançar fila** | 7h, 12h, 15h, 18h | Lança pedidos "Aguardando" e regrava OS abertas. |
| **Fechar OS conferidas** | 18h47, 19h47, 20h47, 21h47 | Fecha só OS liberadas e 100% conferidas. |
| **Atualizar dashboard** | 7h50, 11h50, 17h50 (pronto às 8h, 12h e 18h) | Relatórios 175, 2620 e 2304 (locais 3/14/15). |
| **Resumo WhatsApp** (opcional) | 18h23 | Resumo das OS abertas e itens pendentes de conferência para a responsável. |

### 8.1 Verificar estoque de peças
1. Gerar 2304 do local 16 (§7.5). Conferir com TOTAL GERAL.
2. Lista de peças = exatamente o relatório (código, referência, descrição com espaços repetidos reduzidos a um, qtd, unidade). Peça que sumiu → sai da lista e saldo 0; peça nova → entra.
3. Gravar `saldos` **sem descontar** OS abertas. Gravar `saldos_atualizado_em`.
4. Resumo: itens com saldo; peças que entraram/saíram (até 5 códigos de cada).

### 8.2 Lançar fila
1. Pegar pedidos `Aguardando` do mais antigo para o mais novo. Sem pedidos: só a rodada das 18h segue para o passo 5.
2. Marcar `Processando` antes de mexer no Tecnicon (com controle de versão/lock).
3. **Máquina:** se o pedido tem `os_ref` ou já existe OS aberta para a máquina → só incluir o produto nela. Senão criar a OS (§7.3) e incluir. Pedidos com `mesma_os_de` entram na OS criada pelo pedido de origem. **Nunca duas OS abertas para a mesma máquina. Nunca fechar OS aqui.** Pedidos do mesmo carrinho para a mesma máquina = uma OS só.
4. **Consumo geral (1001/1002/1006):** consumo interno (§7.3), com CIOF/CR da tabela (se o pedido trouxer `cr`, usar o do pedido). Gravar `nf`, `nf_sequencial`.
5. **Alteração:** ajustar quantidade ou excluir item na OS/consumo; atualizar o pedido original (nova qtd, limpar `alteracao_pendente`).
6. Resultado por pedido: `Lançado` + `os_numero` ou `nf` + `processado_em`; ou `Erro` + motivo curto (não tentar de novo na mesma rodada). Um erro não para os outros pedidos.
7. No fim: regravar **OS abertas** (Status contém A) com itens completos e valores (Ver Custos de cada OS). Se não conseguir ler os itens de uma OS, gravar itens vazios e avisar no resumo.

### 8.3 Fechar OS conferidas
1. Pegar o fechamento do dia com status `Liberado`. Nada → termina ("Nada liberado para fechamento").
2. Pular OS com pedido `Aguardando`/`Processando` ligado a ela (motivo: item ainda não lançado).
3. Para cada OS liberada: conferir que está aberta; comparar Opções → Produtos com os itens confirmados (mesmos códigos e quantidades, linha a linha). Só se bater: fechar (§7.3) com o funcionário da **última peça lançada (qtd > 0)** da OS. Se não bater: não fechar e registrar o motivo (ex.: "produto 85397 no Tecnicon não foi confirmado").
4. Gravar `Concluído`, `concluido_em`, `resultado` por OS; regravar OS abertas sem as fechadas.

### 8.4 Atualizar dashboard
1. Período: do dia 1º do mês anterior até hoje; meses atualizados = anterior e atual.
2. 175 → `nf_saida_mensal` (faturamento por mês, dias faturados, dias do mês, dias cobertos, `extraido_em` = agora).
3. 2620 → `vendas_vendedor`, `vendas_subgrupo` (com flag `maquina`), `vendas_itens` (códigos do top 15).
4. 2304 locais 3, 14, 15 → quantidades em `capacidade_itens`; recalcular `qtd_total`, `capacidade_mensal`; reordenar; se o top 15 mudou, reprocessar o 2620 desde 01/01/2025 para os códigos novos.
5. Todas as validações do §7.5. Se qualquer uma falhar, **não gravar nada** dessa rodada.
6. Na virada do mês, o filtro padrão passa para o mês novo.

### 8.5 Resumo WhatsApp (opcional)
Mensagem modelo aprovado, para um número autorizado: "N OS · R$ X em aberto · M itens pendentes · K aguardando lançamento" + lista "[n] OS <número> <código> <produto curto> x<qtd>" (máx. 700 caracteres, "+R itens na tela" se cortar). Chave de idempotência por dia. Só envia se houver OS aberta.

---

## 9. Regras invioláveis

1. Itens sempre no **local 16**. Local 1 só para login.
2. **CIOF 1005 nunca.**
3. Nenhuma OS é fechada antes da conferência; só fecha OS **liberada** e com **todos** os itens confirmados e batendo com o Tecnicon.
4. Uma OS aberta por máquina.
5. **Nunca excluir** OS, notas ou cadastros no Tecnicon. **Nunca alterar cadastros** (funcionários, máquinas, peças). As rotinas de leitura (estoque, dashboard) **só leem**.
6. Preencher no Tecnicon só os campos obrigatórios (\*) e os listados neste documento.
7. Credenciais do Tecnicon fora do código e dos logs.
8. Validação de todo relatório contra o TOTAL GERAL antes de gravar.
9. Tudo que o estoquista confirma vem da lista de itens **exata** do Tecnicon.
10. Permissões e token validados **no servidor**.

---

## 10. Critérios de aceite

Escreva testes automatizados para estes casos (unitários para regras, E2E com Playwright para telas; o Tecnicon pode ser simulado por um mock HTTP/HTML com os mesmos textos de relatório).

**Retirada**
- [ ] Perfil `consumo` não vê a aba OS abertas, não troca o retirador, não vê botão Alterar e só vê as próprias retiradas.
- [ ] Disponível desconta OS abertas + pedidos pendentes + carrinho; quantidade acima do disponível é bloqueada.
- [ ] Máquina com OS aberta → pedido com `os_ref`; máquina com pedido abrindo OS hoje → `mesma_os_de` herdando os 4 campos; senão os 4 campos são obrigatórios.
- [ ] Carrinho com 3 itens gera 3 pedidos; falha de 1 não impede os outros.
- [ ] Não existe opção de destino 1005.
- [ ] Alterar antes do lançamento muda o pedido (0 → Removido); depois do lançamento cria `alteracao`. Depois das 18h é bloqueado.

**Conferência**
- [ ] Antes das 18h10 não há botões de confirmação (exceto `liberarAgora` no dia ou `conf_livre` do usuário).
- [ ] Sem token / token errado / token pessoal de outro usuário → recusado.
- [ ] OS só fica "Pronta para fechar" com todos os itens confirmados e sem pedido pendente.
- [ ] Liberar duas vezes no mesmo dia mantém as OS da primeira liberação.
- [ ] OS liberada que recebe item novo volta a pedir confirmação do item novo.

**Rotinas**
- [ ] Parser do 2304/175/2620 bate com o TOTAL GERAL em arquivos de exemplo; divergência aborta sem gravar.
- [ ] Lançamento limpa CR pré-preenchido, Local 1 e CIOF 994.
- [ ] Fechamento usa o funcionário da última peça; não fecha se Produtos ≠ confirmados.

**Dashboard**
- [ ] Meta = 650.000 × meses; percentual, falta e anéis corretos para 1 mês e para vários.
- [ ] Balancim fora da taxa por subgrupo; subgrupos não-máquina somados em OUTROS.
- [ ] Atalhos de período e filtro invertido funcionam.
- [ ] Visual comparado lado a lado com `referencia/` (screenshots em 1280 px e 390 px).

---

## 11. Pendências e decisões em aberto

- **Marcos Santos:** não está entre os funcionários ativos do Tecnicon; sem usuário até ser cadastrado lá.
- **William:** assumido CRISTIAN WILLIAM MINKS (cód. 38) — confirmar.
- **Cleiton Rohr:** está na equipe comercial; buscar código no Tecnicon.
- **Estoque mínimo** e **edição de cadastros** (funcionários, máquinas, peças): previstos, fora do escopo agora.
- **Integração:** confirmar com o fornecedor do Tecnicon se existe API; se existir, substituir a automação de navegador mantendo as mesmas regras e validações.
- Login do Dashboard: equipe comercial = Tainã Bloss, Gustavo Ariel Escher, Matheus Escobar da Silva Soares, Junior Augusto Muller e Cleiton Rohr.

---

## 12. Arquivos de referência

```
referencia/
  consumo-pecas/
    index.html            ← protótipo completo da tela de Consumo de Peças (HTML+CSS+JS num arquivo)
    dados/ref.json        ← máquinas, peças (local 16), funcionários e grupos do Tecnicon (25/11/2026)
                            formatos: maquinas [cod, nome, abreviatura, grupo, flag]
                                      pecas [cod, referencia, descricao, saldo, unidade]
                                      funcionarios [cod, nome, setor]
    img/logo-k3.png       ← logo K3 laranja (fundo transparente)
    img/favicon.png       ← ícone K3 laranja sobre preto
  dashboard-comercial/
    index.html            ← página do dashboard (CSS, layout, cálculos e desenhos D3)
    logo-k3-branco.png    ← logo branca usada na lateral verde
    dados/itens_locacao_valor_mensal.csv  ← item, código de estoque, código de locação,
                                            subgrupo e valor mensal (Tabela Comercial 03/12/2026)
```

No `consumo-pecas/index.html` o acesso a dados usa `window.claude.use('db')` (banco do protótipo). Substitua por chamadas à API do app, mantendo os mesmos nomes de campos.
