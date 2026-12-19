# K3 Locações — App de Operações

Consumo de Peças + Dashboard Comercial + rotinas que operam o ERP Tecnicon, conforme `SPEC.md`.
Desenho: `docs/superpowers/specs/2026-12-17-k3-app-design.md` · Plano: `docs/superpowers/plans/2026-12-17-k3-app.md`.

## O que tem

| Parte | Onde | Observação |
|---|---|---|
| Login, sessão, perfis | `/login`, `src/server/auth.ts` | bcrypt no servidor, cookie httpOnly, 12 h de inatividade, troca obrigatória no 1º acesso |
| Consumo de Peças | `/consumo` | Retirar peças (carrinho), Retiradas de hoje, OS abertas, conferência com token, liberação |
| Dashboard Comercial | `/dashboard` (login em `/dashboard/login`) | Cálculos do §5.1 e gráficos D3 do protótipo |
| Administração | `/admin` | Token do dia e pessoais, liberar conferência, usuários e senhas temporárias, CR por máquina, logs das rotinas |
| Rotinas | `worker/` | Verificar estoque, Lançar fila, Fechar OS conferidas, Atualizar dashboard (horários do §8, seg–sex, SP) |
| Tecnicon | `worker/tecnicon/` | `mock.ts` (simulado, padrão) e `playwright/` (automação real, escrita desligada) |

Regras de negócio puras em `src/lib/` (testadas isoladamente); toda gravação passa por `src/server/` com permissão checada no servidor.

## Rodar em desenvolvimento

```bash
npm install
cp .env.example .env              # ajuste DATABASE_URL
npx prisma db push
SEED_ADMIN_PASSWORD='uma-senha-forte' npm run db:seed   # cria os usuários do §3.2; só o admin recebe senha
npm run seed:demo                 # opcional: dados FICTÍCIOS para ver o dashboard
npm run dev                       # http://localhost:3000
npm run worker                    # agenda das rotinas (Tecnicon simulado)
npm run worker -- lancar          # roda uma rotina agora
```

Os demais usuários entram depois que o admin gera uma senha temporária em `/admin` (mostrada uma vez; troca obrigatória no primeiro acesso).

## Testes

```bash
npm test          # vitest: regras, serviços (Postgres de teste k3_test), parsers, rotinas, automação (página local)
npm run e2e       # Playwright: telas (Postgres k3_e2e, relógio fixo em 17/12/2026 10:00)
npm run lint      # tsc --noEmit
```

### Testes com os relatórios reais (opcional)

Os textos reais são confidenciais e **não ficam no repositório**. Extraia os PDFs para arquivos `*.layout.txt` num diretório local e rode:

```
K3_REAL_DIR=/caminho/dos/textos npx vitest run tests/real
```

Sem a variável, esses testes são pulados.

## Produção (Docker)

```bash
cp .env.example .env   # preencha POSTGRES_PASSWORD, SEED_ADMIN_PASSWORD, TECNICON_MODE=real e as credenciais do Tecnicon
docker compose up -d --build
docker compose run --rm web npx prisma db push
docker compose run --rm web npm run db:seed
```

Sirva o app atrás de HTTPS (o cookie de sessão é `Secure` em produção). Rode **um único** worker.
Em produção o worker **não aceita** o Tecnicon simulado (ele gravaria NF e OS falsas): sem `TECNICON_MODE=real` ele sai com uma mensagem de erro e, como o container tem `restart: unless-stopped`, o Docker o reinicia em loop. Para ver o motivo: `docker compose logs worker`. Se o login no Tecnicon for recusado (senha errada), o worker pausa as rotinas (cada uma grava Erro "Pausado: login no Tecnicon recusado…" em `/admin`) até você corrigir o `.env` e rodar `docker compose up -d worker`.

Ao atualizar uma instalação existente, rode `npm run db:seed` de novo (`docker compose run --rm web npm run db:seed`) para que as máquinas ainda sem CR recebam o novo CR. O CR por máquina prevalece sobre o CR por grupo cadastrado em `/admin`. A automação agora exige os campos "Estoque" e "Ordem dos Produtos" na tela do 2304 para o local 16 (seletores ainda a validar); nos locais do dashboard a ausência deles não aborta.

## Ligar o Tecnicon real (com cuidado)

1. `TECNICON_MODE=real` com `TECNICON_ALLOW_WRITES=false`: estoque, dashboard e a leitura das OS abertas funcionam; lançar e fechar não gravam nada e os pedidos ficam **Aguardando** (nada é perdido).
2. Validar os seletores marcados "A VALIDAR" em `worker/tecnicon/playwright/seletores.ts` contra as telas reais e comparar os relatórios reais com os parsers (`tests/fixtures/` tem textos sintéticos).
3. Cadastrar o CR de cada máquina/grupo em `/admin` (o SPEC não traz essa tabela).
4. Só então `TECNICON_ALLOW_WRITES=true`.

## Pendências

- CR por máquina: o seed grava o CR sugerido pelas regras do relatório de Centro de Resultado (`src/lib/consumo/cr-regras.ts`), sem sobrescrever o que o admin já cadastrou. Decisões do usuário (18/12/2026): plataforma elétrica de 16 m → CR 126; plataformas sem tamanho/combustível (ex.: "PLATAFORMA ELEVATORIA", "PTA") e demais casos duvidosos → CR 95. Não há mais dúvidas de CR pendentes. `npm run cr:sugestao` lista a sugestão (CSV). O seed grava o CR **por máquina** (que prevalece sobre o CR por grupo em `/admin`) e só preenche máquinas que ainda não têm CR.
- Parsers 175, 2304 e 2620 ajustados ao texto real lido dos PDFs; falta confirmar que o texto copiado da tela do Tecnicon (textarea) tem o mesmo layout, e conferir um 2304 do local 16.
- Automação Playwright: caminhos do §7.3 implementados, seletores a validar; **alterar produto de OS e alterar consumo interno** ainda não automatizados (o pedido de alteração fica em Erro, e a retirada original mostra o motivo e volta a poder ser alterada).
- §11: William assumido como cód. 38; Cleiton Rohr e Marcos Santos sem usuário até confirmação.
- Resumo WhatsApp (opcional, §8.5) não implementado.
