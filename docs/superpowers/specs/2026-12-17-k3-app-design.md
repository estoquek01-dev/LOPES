# K3 App de Operações — Desenho

Aprovado pelo usuário em 2026-12-17 (cartão "Aprovar e seguir"). O requisito detalhado é o `SPEC.md`; este documento registra só as decisões de construção.

## Intenção

Reconstruir num app próprio os dois protótipos (Consumo de Peças e Dashboard Comercial) e as rotinas que operam o ERP Tecnicon, com o mesmo visual e as mesmas regras, corrigindo os atalhos do protótipo (senha no navegador, permissões só no front, liberação que apagava liberações anteriores).

## Objetivos / não-objetivos / anti-objetivos

- Objetivos: §3–§8 do SPEC; critérios de aceite do §10 cobertos por testes.
- Não-objetivos agora: estoque mínimo, edição de cadastros (§11), resumo WhatsApp (opcional, fica para depois).
- Anti-objetivos: qualquer ação contra o Tecnicon de produção sem liberação explícita do usuário; credenciais no código ou em log; quebrar alguma regra do §9.

## Abordagens consideradas

1. **Next.js full-stack + Postgres + worker Node separado (escolhida).** Stack padrão do SPEC; uma base de código TypeScript; o worker roda num servidor com Chromium para o Playwright.
2. Next.js na Vercel + banco gerenciado + worker em outro lugar. Rejeitada: o Playwright e o agendador precisam de processo longo; dividiria a hospedagem.
3. Reaproveitar os HTML dos protótipos servidos estaticamente com uma API. Rejeitada: o SPEC pede permissões no servidor e o protótipo mistura dados e tela; manter isso dificultaria os testes.

## Decisões

- **Stack:** TypeScript, Next.js (App Router), React, Prisma + Postgres 16, `bcryptjs` para senhas, `vitest` para testes unitários e de serviço (contra um Postgres de teste), Playwright para E2E, D3 v7 para gráficos, `node-cron` para o agendador. Docker Compose com `web`, `worker` e `db`.
- **Visual:** o CSS dos protótipos é copiado como está (arquivos `consumo.css` e `dashboard.css`), e os componentes React reproduzem a mesma estrutura de classes. Os desenhos D3 do dashboard são portados para funções puras que recebem o elemento e os dados.
- **Regras de negócio** em funções puras em `src/lib/` (saldo disponível, conferência, liberação, cálculos do dashboard, horários em America/Sao_Paulo), testadas isoladamente; os serviços em `src/server/` usam essas funções e são a única porta para gravar no banco. Toda rota checa sessão e perfil no servidor.
- **Tempo real:** polling de 10 s nas telas do Consumo.
- **Senhas:** o seed cria os usuários do §3.2 sem senha utilizável e com troca obrigatória; o admin inicial (`taina.bloss`) recebe a senha da variável `SEED_ADMIN_PASSWORD`. O admin gera senhas temporárias na tela de administração (mostradas uma vez, nunca gravadas em log).
- **Tecnicon:** interface `TecniconAdapter` com duas implementações: `MockTecnicon` (em memória, usado nos testes e em desenvolvimento) e `PlaywrightTecnicon` (automação real, seguindo §7). O worker usa o mock a menos que `TECNICON_MODE=real` **e** `TECNICON_ALLOW_WRITES=true`. As rotinas só de leitura podem rodar com `TECNICON_MODE=real` sem a segunda flag.
- **CR por máquina:** tabela `cr_maquina` (por código de máquina ou por grupo) configurável pelo admin; sem CR mapeado, o pedido vai para Erro ("CR não mapeado para a máquina"). O SPEC não traz o mapeamento.
- **Relatórios:** parsers puros em `src/lib/tecnicon/parsers/` validando contra o TOTAL GERAL; fixtures sintéticas em `tests/fixtures/` (o usuário pode trocar por textos reais depois).
- **Pendências §11:** William = cód. 38 (assumido); Cleiton e Marcos sem usuário até confirmação.

## Deixado para quem constrói

Nomes de componentes, organização interna das rotas, detalhes de layout que o protótipo não define.
