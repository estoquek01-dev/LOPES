# Ativar as rotinas do Tecnicon — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Dar ao usuário um caminho seguro para ligar o robô no Tecnicon real: primeiro validar as telas sem gravar nada, depois ensaiar as escritas sem salvar, e só então liberar a escrita. Servidor com HTTPS fica para depois (decisão do usuário, 19/12).

**Architecture:** Uma ferramenta de sondagem (`npm run tecnicon:sondar`) que usa o mesmo `PlaywrightTecnicon`, só em leitura, e grava capturas de tela/HTML numa pasta local fora do git; um **modo ensaio** no adapter (`TECNICON_ENSAIO=true`) que percorre as telas de escrita até antes de salvar e descarta; e proteções do robô (login recusado pausa o worker, diálogos desconhecidos são recusados, estoque não apaga em massa, execução órfã não trava a fila).

**Tech Stack:** Playwright 1.63, Node/tsx, Prisma, vitest (existentes).

**Spec:** `SPEC.md` §7 (telas), §8 (rotinas), §9 (regras invioláveis), §10. Plano anterior: `docs/superpowers/plans/2026-12-17-k3-app.md`.

## Global Constraints

- Nenhuma credencial em código, log, captura ou HTML salvo. O HTML salvo tem `value` de todo `input[type=password]` e do campo de usuário removido; a captura é feita só depois do login (tela de login nunca é fotografada com dados).
- A pasta de saída da sondagem (`sondagem/`) entra no `.gitignore` e no `.dockerignore`: tem dados reais da K3.
- Sondagem e ensaio **nunca** gravam no banco do app e **nunca** clicam Salvar/Confirmar/OK de gravação no Tecnicon. Ensaio exige `TECNICON_ALLOW_WRITES` **desligado** (se estiver `true`, recusa com erro) — ensaio é para antes de liberar.
- §9 continua valendo em tudo (sem excluir, local 16 fixo, CIOF 1005 bloqueado, conferir campos pré-preenchidos).
- Teste da automação contra página local (como `tests/worker/playwright-campos.test.ts`), sem acesso ao Tecnicon.

## Review Focus

1. Diálogo "Deseja excluir…?" ou qualquer texto desconhecido aparecendo durante uma rotina → recusado (dismiss), nunca aceito.
2. Senha errada no `.env` → a 1ª rotina falha com "Login no Tecnicon recusado" e o worker **para de tentar** até ser reiniciado (sem bloquear o usuário do Tecnicon com 15 tentativas por dia).
3. Worker reiniciado no meio de uma rotina → a execução "Rodando" vira Erro ao subir, e a próxima rotina roda normalmente.
4. 2304 do local 16 vazio ou muito menor que o cadastro atual (parâmetro errado, tela mudou) → rotina de estoque recusa em vez de apagar o cadastro de peças.
5. Ensaio de "criar OS" com o campo Máquina não encontrado → erro claro (nunca seguir sem conferir o nome da máquina).

---

### Task 1: Diálogos e login seguros

**Files:** Modify `worker/tecnicon/playwright/campos.ts`, `worker/tecnicon/playwright/index.ts`, `worker/tecnicon/adapter.ts`; tests em `tests/worker/playwright-campos.test.ts` (página local).

**Produces:** `aceitarDialogos(page, registro, permitidos: RegExp[])` — aceita só diálogos cujo texto casa um dos permitidos (§7.3: "Deseja atualizar o estoque", "Processamento concluído", e os que o fluxo de fechar OS pede), recusa os demais e registra o texto (sem credenciais). `class ErroLoginTecnicon extends ErroTecnicon`.

- [ ] Testes (página local com `confirm()`): texto permitido → aceito; "Deseja excluir o registro?" → recusado e registrado. Login: página local que após "Entrar" mostra mensagem de erro e mantém o campo de senha → `login()` lança `ErroLoginTecnicon('Login no Tecnicon recusado: verifique TECNICON_USUARIO/TECNICON_SENHA')` em até ~15 s (não espera 30 s por empresa/local). Mensagem nunca contém usuário nem senha.
- [ ] Implementar; `criarOS` deixa de pular a conferência do nome da máquina quando o campo não é achado: lança `ErroTecnicon('Campo "Máquina" não encontrado na tela de OS; não dá para conferir o nome')`.
- [ ] Commit.

### Task 2: Worker resiliente

**Files:** `worker/index.ts`, `worker/execucao.ts`, `docker-compose.yml`, tests em `tests/worker/` (execucao).

- [ ] Testes: (a) `recuperarOrfas(prisma, agora)` marca toda execução `Rodando` como `Erro` com resumo "Interrompida (worker reiniciado)" e devolve quantas; (b) depois de uma execução que falhou com `ErroLoginTecnicon`, `executarRotina` das seguintes não chama `fn` e grava `Erro` "Pausado: login no Tecnicon recusado; corrija o .env e reinicie o worker" (estado em memória do processo, exportado para teste com reset).
- [ ] Implementar; `worker/index.ts` chama `recuperarOrfas` ao subir, trata `SIGTERM`/`SIGINT` (para o cron, espera a rotina corrente terminar até 60 s, desconecta), e passa o `console.error` por `semSegredos`.
- [ ] `docker-compose.yml`: `worker` com `shm_size: "1gb"`. README: corrigir "para com mensagem no log" (na prática o container reinicia; explicar `docker compose logs worker`).
- [ ] Commit.

### Task 3: Estoque não apaga em massa

**Files:** `worker/rotinas/estoque.ts`, `tests/worker/estoque.test.ts`.

- [ ] Testes: cadastro com 100 peças; relatório com 0 peças de saldo positivo → `RelatorioInvalido`/erro "Relatório 2304 sem peças com saldo; nada foi alterado" e banco intacto; relatório que removeria mais de 50% das peças existentes (com cadastro ≥ 20) → erro "removeria N de M peças; conferir o relatório no Tecnicon" e banco intacto. Primeira carga (cadastro vazio) não tem esse limite.
- [ ] Implementar. Commit.

### Task 4: Sondagem e modo ensaio

**Files:** Create `worker/tecnicon/sondar.ts`, `scripts/tecnicon-sondar.ts` (ou entrada no `package.json`: `"tecnicon:sondar": "tsx worker/tecnicon/sondar.ts"`); modify `worker/tecnicon/playwright/index.ts` (opções `ensaio`, `capturar`), `worker/tecnicon/fabrica.ts`, `.gitignore`, `.dockerignore`, `README.md`; tests com página local.

**Produces:**
- `ConfigTecnicon` ganha `ensaio?: boolean` e `capturar?: (nome: string, page: Page) => Promise<void>`.
- Em ensaio, `criarOS`, `incluirProdutoOS`, `consumoInterno` e `fecharOS` percorrem a tela e preenchem/conferem tudo **até o passo anterior ao Salvar/confirmar**, chamam `capturar('<fluxo>-antes-de-salvar')`, fecham descartando (diálogo "salvar alterações?" → recusar) e lançam `ErroTecnicon('Ensaio: <fluxo> preenchido e descartado, nada foi salvo')` (não devolvem número falso).
- `sondar({ passos, saida, dadosEnsaio? })`: login; `capturar('menu')`; para cada passo de leitura (`2304-16`, `2304-3`, `175`, `2620`, `os-abertas`, `produtos-os`): executa o método do adapter, salva captura + HTML sanitizado + o texto bruto do relatório em `saida/<passo>.*`, e anota em `saida/relatorio.md` "OK"/"falhou: <mensagem>" e, para cada seletor de `seletores.ts` usado no passo, quantos elementos casaram. Passos de ensaio (`ensaio-criar-os`, `ensaio-incluir-produto`, `ensaio-consumo-interno`, `ensaio-fechar-os`) só rodam se pedidos explicitamente com `--ensaio` e com dados vindos de argumentos (`--maquina`, `--os`, `--produto`, `--qtd`, `--func`), e exigem `TECNICON_ALLOW_WRITES` ≠ `true`.
- CLI: `npm run tecnicon:sondar -- [--passos a,b] [--ensaio ...] [--saida pasta]`; padrão: todos os passos de leitura, saída `sondagem/AAAA-MM-DD_HHMM/`. Nunca toca no banco (não importa Prisma).

- [ ] Testes contra página local: HTML salvo não contém o valor digitado no campo de senha nem o usuário; ensaio de "criar OS" preenche os campos, captura, **não** clica no botão Salvar (o teste conta cliques no Salvar = 0) e lança o erro de ensaio; ensaio com `TECNICON_ALLOW_WRITES=true` é recusado.
- [ ] Implementar; `.gitignore`/`.dockerignore` com `sondagem/`; `docker-compose.yml` monta `./sondagem:/app/sondagem` no serviço worker para o usuário ver os arquivos no Windows.
- [ ] Commit.

### Task 5: Roteiro de ativação no README

**Files:** `README.md` (seção "Ligar o Tecnicon real" reescrita como roteiro passo a passo para leigo, em pt-BR).

Etapas: (1) criar no Tecnicon um usuário só para o robô e pôr `TECNICON_MODE=real`, `TECNICON_ALLOW_WRITES=false`, `TECNICON_USUARIO`, `TECNICON_SENHA` no `.env` (nunca mandar a senha por chat); (2) `docker compose build worker` e `docker compose run --rm worker npm run tecnicon:sondar`; abrir `sondagem/.../relatorio.md` e mandar a pasta para ajuste dos seletores (contém dados internos: não publicar); (3) depois de ajustado, rodar as rotinas de leitura uma a uma (`npm run worker -- estoque`, `-- dashboard`, `-- lancar` com escrita desligada) e conferir as telas do app; (4) ensaio das escritas com uma máquina/OS de teste combinada (`--ensaio ...`) e mandar as capturas; (5) só então `TECNICON_ALLOW_WRITES=true`, acompanhar o primeiro dia pelo log em `/admin`; (6) como desligar na hora (`TECNICON_ALLOW_WRITES=false` + `docker compose up -d worker`). Incluir `docker compose up -d worker` para ligar o agendamento.

- [ ] Escrever; rodar `npx tsc --noEmit` e `npx vitest run` completos. Commit.
