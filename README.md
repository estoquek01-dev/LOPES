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

## Ligar o Tecnicon real (passo a passo)

Faça na ordem. Em cada etapa nada é gravado no Tecnicon até a etapa 5. Os comandos são digitados no PowerShell, dentro da pasta do projeto, no computador/servidor onde o Docker está. Sempre que editar o `.env`, rode `docker compose up -d worker` para recriar o container com os valores novos (só salvar o arquivo não basta).

1. **Usuário do robô.** No Tecnicon, crie um usuário só para o robô (não use o seu). No arquivo `.env` coloque:
   `TECNICON_MODE=real`, `TECNICON_ALLOW_WRITES=false`, `TECNICON_USUARIO=...`, `TECNICON_SENHA=...`.
   Nunca mande a senha por chat, e-mail ou GitHub: ela fica só no `.env`.
2. **Sondagem (só leitura).**
   `docker compose build worker`
   `docker compose run --rm worker npm run tecnicon:sondar`
   O robô entra, abre cada tela de consulta (relatórios 2304, 175 e 2620, OS abertas, produtos de uma OS) e salva fotos e textos na pasta `sondagem/AAAA-MM-DD_HHMM/`. Abra o `relatorio.md` dessa pasta: cada passo aparece como OK ou "falhou", com a contagem de botões e campos achados. Envie a pasta para a equipe técnica ajustar os seletores. **Ela contém dados internos da K3: não publique** (a pasta `sondagem/` já está fora do git). Para rodar só alguns passos: `... npm run tecnicon:sondar -- --passos 2304-16,175`.
3. **Rotinas de leitura, uma a uma** (escrita ainda desligada):
   `docker compose run --rm worker npm run worker -- estoque`
   `docker compose run --rm worker npm run worker -- dashboard`
   `docker compose run --rm worker npm run worker -- lancar` (com escrita desligada ela só atualiza as OS abertas; os pedidos ficam Aguardando).
   Depois de cada uma, confira as telas do app e o log em `/admin`.
4. **Ensaio das escritas** (o robô preenche tudo e **descarta antes de salvar**; exige `TECNICON_ALLOW_WRITES=false`). Combine antes uma máquina e uma OS de teste:
   `docker compose run --rm worker npm run tecnicon:sondar -- --ensaio --maquina 206 --os 123 --produto 85397 --qtd 1 --func 38`
   Cada fluxo (criar OS, incluir produto, consumo interno, fechar OS) gera uma captura "antes de salvar" e termina com "Ensaio: ... nada foi salvo". Mande as capturas para conferência. No consumo interno o ensaio vai só até o cabeçalho da nota (os itens só existem depois de gravar o cabeçalho).
5. **Liberar a escrita.** Só depois de tudo conferido: `TECNICON_ALLOW_WRITES=true` no `.env` e `docker compose up -d worker`. Acompanhe o primeiro dia pelo log em `/admin` e pelo Tecnicon.
6. **Desligar na hora.** Coloque `TECNICON_ALLOW_WRITES=false` no `.env` e rode `docker compose up -d worker`. Os pedidos voltam a ficar Aguardando, sem perda.

Para ligar o agendamento das rotinas (6h30 em diante, seg–sex): `docker compose up -d worker`. Se a senha do robô estiver errada, o worker pausa para não bloquear o usuário no Tecnicon: corrija o `.env` e rode o mesmo comando de novo.

## Pendências

- CR por máquina: o seed grava o CR sugerido pelas regras do relatório de Centro de Resultado (`src/lib/consumo/cr-regras.ts`), sem sobrescrever o que o admin já cadastrou. Decisões do usuário (18/12/2026): plataforma elétrica de 16 m → CR 126; plataformas sem tamanho/combustível (ex.: "PLATAFORMA ELEVATORIA", "PTA") e demais casos duvidosos → CR 95. Não há mais dúvidas de CR pendentes. `npm run cr:sugestao` lista a sugestão (CSV). O seed grava o CR **por máquina** (que prevalece sobre o CR por grupo em `/admin`) e só preenche máquinas que ainda não têm CR.
- Parsers 175, 2304 e 2620 ajustados ao texto real lido dos PDFs; inclusive o 2304 do local 16; falta confirmar que o texto copiado da tela do Tecnicon (textarea) tem o mesmo layout (a sondagem salva esse texto).
- Automação Playwright: caminhos do §7.3 implementados, seletores a validar; **alterar produto de OS e alterar consumo interno** ainda não automatizados (o pedido de alteração fica em Erro, e a retirada original mostra o motivo e volta a poder ser alterada).
- §11: William assumido como cód. 38; Cleiton Rohr e Marcos Santos sem usuário até confirmação.
- Resumo WhatsApp (opcional, §8.5) não implementado.
