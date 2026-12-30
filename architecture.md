# Arquitetura — SGMI Hope Kids

## Produto e decisões

Aplicação interna do ministério infantil Hope Kids (ICEPE), sem login de aplicação e acessível pela URL. O modo por link foi escolhido pelo proprietário; não autentica uma pessoa. Qualquer pessoa que obtenha a URL pode ler e escrever dados. A publicação, portanto, deve ficar privada/owner-only até existir decisão explícita diferente.

Hospedagem prevista anteriormente: Render para Node.js e Supabase PostgreSQL. O projeto Webdev permanece separado do GitHub original; `origin` local neste ambiente é Manus-managed, não GitHub. Não alterar destino GitHub sem identificação do repositório. Supabase Auth e arquivos de autenticação permanecem como legado desativado.

## Stack e limites de confiança

- Node.js 22+, JavaScript ES Modules, Express 5, Handlebars, Sequelize 6, `pg` e PostgreSQL Supabase.
- `DATABASE_URL` e certificado CA apenas no servidor; conexão TLS com validação de certificado.
- Navegador → rotas Express → controllers → serviços de domínio → Sequelize/PostgreSQL → views Handlebars.
- Aplicação sem identidade autenticada: autoria é nula para operações via link. Não fabricar ou inferir UUID de perfil.
- GET somente leitura. Mutação por POST com CSRF dupla submissão, checagem same-origin e validação server-side. Sem CORS aberto.
- Queries parametrizadas via Sequelize; escapar HTML nas views; CSV com quoting e neutralização de fórmulas.

## Estrutura proposta

```text
src/
  app.js
  config/{env.js,database.js,supabase.js}
  controllers/{home,category,event,transaction,report}.controller.js
  middleware/{csrf.js,error-handler.js,not-found.js}
  models/{index.js,user-profile.js,category.js,event.js,financial-transaction.js,audit-log.js}
  routes/{web.routes.js,category.routes.js,event.routes.js,transaction.routes.js,report.routes.js}
  services/{category,event,transaction,report}.service.js
  views/pages/{home,categories,events,transactions,reports}.handlebars
  views/partials/
migrations/
tests/
```

As rotas traduzem HTTP; serviços aplicam regras e transações; models descrevem o schema existente; migrations são aditivas e revisáveis. Não usar `sequelize.sync()`.

## Modelo e regras de negócio

O schema existente contém `categories`, `events`, `financial_transactions`, `audit_logs` e `user_profiles`. As FKs de autoria apontam para perfis ligados ao Supabase Auth, mas não há identidade autenticada no modo de acesso escolhido. Uma migration aditiva torna `created_by` em categorias/eventos/movimentações e `actor_id` na auditoria anuláveis; a autoria nula significa “feito sem identidade verificada”, não usuário compartilhado. `voided_by` é nulo no modo anônimo; a consistência do estorno exige status, data e motivo, não um ator inventado. FKs são mantidas para autoria legada não nula.

- Categoria: `name`, `direction` (`income`/`expense`), `color`, `is_active`; unicidade por nome e direção. Inativar se já usada.
- Evento: `name`, `description`, `starts_on`, `ends_on`, `budget_cents`, `status`; orçamento é inteiro não negativo. Não armazenar totais realizados.
- Movimentação: `direction`, `status`, `transaction_date`, `amount_cents` positivo (`BIGINT`), descrição, categoria, evento opcional, autoria nula e dados de estorno. Validar no serviço que a categoria esteja ativa e sua direção corresponda ao lançamento. Estornos são imutáveis e mantêm o histórico.
- Auditoria: `actor_id` anulável, ação, entidade/ID, mudanças mínimas JSONB e timestamp. Registrar na mesma transação da alteração.
- Relatórios: consultar apenas lançamentos confirmados não estornados no período; saldo = entradas - saídas. Conversão de `BIGINT` preserva centavos; não usar `Number`/float para aritmética financeira.

## Interface

Manter o desenho existente “Hope Kids acolhedor”: navegação lateral, superfícies claras, marinho para estrutura, âmbar para ações, teal para entrada/confirmação e coral moderado para saídas/alertas. Painéis financeiros priorizam legibilidade, valores tabulares, filtros previsíveis, estados vazios reais, confirmações claras e layout responsivo. Evitar dados-semente fictícios.

## Segurança e privacidade

- Sem login não há atribuição de identidade, autorização por papel nem isolamento de registros; link é um bearer secret fraco e compartilhável.
- Até haver outra decisão, publicação privada/owner-only. Não abrir publicamente a instância financeira.
- Cookies CSRF SameSite=None; Secure em HTTPS do Preview e origem same-origin validada. O token CSRF não substitui autenticação.
- Limitar payload, validar UUIDs/datas/enumerações/valores, usar consultas ORM e mensagens de erro que não vazem stack, DSN ou conteúdo sensível.
- Não armazenar comprovantes sem serviço de arquivos privados e acesso restrito.

## Migrations, ambientes e validação

- Supabase é externo; não usar banco Webdev nem alterar schema em testes.
- Criar migration aditiva com teste em banco temporário isolado; inspecionar read-only o schema real antes de aplicar qualquer DDL ali. Não escrever dados reais como teste.
- Testar regras, rotas e persistência com `manus-webdev-test`/ambiente PostgreSQL isolado. Testes observam as rotas reais e assertions de persistência; não confiar somente em mocks.
- Verificar testes, `node --check`, `git diff --check`, Preview HTTP e fluxos de interface; deixar claro se produção não foi alcançada.
- Deploy anterior planejado para Render. O remoto GitHub de destino e o serviço Render precisam estar definidos. Variáveis protegidas necessárias no host: `DATABASE_URL`, `SUPABASE_DB_CA_CERT` e `APP_PUBLIC_ORIGIN` se requerido; nunca versionar valores.

## Direção visual

**Hope Kids acolhedor** — painel de tesouraria profissional com identidade comunitária. Princípios: confiança nos números, acolhimento sem jargão, clareza por hierarquia e cuidado com ações irreversíveis. Azul-marinho dá estabilidade; âmbar identifica ações e marca; teal/coral diferenciam sentidos; fundo marfim facilita leitura. Marca tipográfica “ICEPE · Hope Kids”, estados com texto além da cor e animações discretas respeitando `prefers-reduced-motion`. Voz direta e humana: “Seu caixa, com clareza.” e “Confira os dados antes de confirmar este lançamento.”
