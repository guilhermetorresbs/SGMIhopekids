# Requisitos — SGMI Hope Kids

## Objetivo

Sistema financeiro do ministério infantil Hope Kids (ICEPE) para registrar entradas e saídas, organizar categorias e eventos, consultar saldos e relatórios, com persistência no PostgreSQL do Supabase. O uso decidido pelo proprietário é sem login de aplicação e por link.

## Decisões e limites

- O Webdev é um projeto separado. O remoto atual é gerenciado Manus; o destino GitHub para a branch ainda precisa ser identificado, sem alterar o repositório GitHub original por presunção.
- A hospedagem planejada anteriormente é Render + Supabase. O alvo final e suas credenciais/configuração precisam ser confirmados no momento da publicação; não publicar dados financeiros em acesso público irrestrito.
- A aplicação usa Node.js, JavaScript, Express, Handlebars, Sequelize e PostgreSQL. `DATABASE_URL` e certificados permanecem exclusivamente no servidor. Não usar SQLite ou o banco Webdev como substituto silencioso.
- Por decisão expressa, não reintroduzir login, cadastro nem aprovação de usuário. O link não identifica a pessoa nem é autenticação individual: qualquer pessoa que o obtenha poderá consultar e modificar dados.
- A publicação deve ser privada/owner-only enquanto não houver autenticação da aplicação. Não tornar pública uma instância financeira sem uma nova autorização explícita e compreendida.
- Nunca registrar números fictícios como dados reais. A aplicação vazia deve mostrar estados vazios e totais calculados do banco.
- Preservar a direção visual **Hope Kids acolhedor**, amigável e comunitária, com legibilidade profissional.

## Funcionalidades requeridas

1. **Visão geral:** totais de entradas, saídas e saldo do período, derivados de movimentações confirmadas não estornadas; seleção de período; estados vazios sem números inventados.
2. **Movimentações:** listar e filtrar por período, direção, categoria, evento e descrição; criar entrada/saída; editar campos permitidos; não apagar definitivamente; estornar com motivo e trilha de auditoria. Valores armazenados em centavos inteiros positivos.
3. **Categorias:** listar, criar, editar nome/direção/cor e ativar/inativar. Não excluir definitivamente categorias já utilizadas; direção deve corresponder às movimentações.
4. **Eventos/projetos:** listar, criar, editar nome/descrição/datas/orçamento/estado. Calcular realizados a partir de movimentações associadas, sem duplicar totais editáveis. Proteger histórico por inativação/cancelamento quando houver lançamentos.
5. **Relatórios:** resumo por período, entradas/saídas/saldo, detalhamento por categoria e evento, filtros e exportação CSV com escape seguro. Excluir pendentes e estornados dos totais confirmados.
6. **Persistência e integridade:** usar Sequelize/PostgreSQL e transações onde mudanças relacionadas à auditoria exigirem atomicidade; validação no servidor; migrations versionadas, nunca `sequelize.sync()`.
7. **Auditoria sem autenticação:** alterações feitas pelo acesso por link não têm identidade verificável. Autoria (`created_by`, `actor_id`, `voided_by`) pode ser nula apenas para operações anônimas; nunca inventar um usuário para atribuir autoria. Registrar ação, entidade, instante e mudanças mínimas; manter estornos.

## Segurança e privacidade

- Todas as rotas mutáveis usam POST, CSRF dupla submissão, verificação de Origin/Referer same-origin, validação de entrada, limites de tamanho e respostas sem dados sensíveis em logs.
- IDs e valores recebidos do navegador não são confiáveis; validar existência/estado/direção no servidor. Consultas não devem expor DSN, chaves nem dados de comprovantes.
- O modo sem login é inerentemente acessível a qualquer pessoa com o link. Preview não deve ser tratado como privado. Publicação final somente com controle privado de acesso, salvo autorização expressa posterior para acesso público.
- Não executar DDL ou testes de escrita no Supabase compartilhado. Desenvolver e validar escrita/migration em ambiente isolado; aplicação posterior ao banco real só após revisão da migration e verificação read-only da estrutura/dados existentes.
- Não registrar anexos/comprovantes ou dados sensíveis sem desenho de armazenamento privado e controle de acesso.

## Git, teste e entrega

- Não fazer pull, switch, merge, commit ou push enquanto a árvore estiver suja; preservar o branch e mudanças atuais.
- Criar branch no repositório GitHub que o proprietário identificar/confirmar. O remoto `origin` local atual é Manus, não GitHub.
- Validar testes automatizados, sintaxe, `git diff --check`, Preview HTTP e fluxos mutáveis no banco isolado; não afirmar que integração de produção foi testada se não foi.
- A publicação deve ser no destino escolhido e privada por padrão. Registrar claramente o que falta (GitHub-alvo, ambiente de produção, aplicação da migration e segredo Supabase no host) se não puder concluir sem autorização/configuração do proprietário.
