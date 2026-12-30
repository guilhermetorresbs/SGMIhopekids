# Modelo de dados inicial — SGMI Hope Kids

O esquema inicial é destinado ao PostgreSQL do Supabase. É uma especificação do modelo; a migration não foi aplicada a nenhum banco. Identificadores são UUID. Datas são persistidas em tipos PostgreSQL próprios (`date` e `timestamptz`) para evitar ambiguidade de formatação.

## Relacionamentos

```mermaid
erDiagram
  AUTH_USERS ||--|| USER_PROFILES : has_profile
  USER_PROFILES ||--o{ CATEGORIES : creates
  USER_PROFILES ||--o{ EVENTS : creates
  USER_PROFILES ||--o{ FINANCIAL_TRANSACTIONS : records
  USER_PROFILES ||--o{ AUDIT_LOGS : performs
  CATEGORIES ||--o{ FINANCIAL_TRANSACTIONS : classifies
  EVENTS o|--o{ FINANCIAL_TRANSACTIONS : groups
  USER_PROFILES o|--o{ USER_PROFILES : approves
```

## Tabelas

### `user_profiles`

Um registro por usuário do Supabase Auth, usando o mesmo UUID de `auth.users.id`.

| Campo | Tipo PostgreSQL | Regra |
|---|---|---|
| `id` | `uuid` | PK e FK para `auth.users(id)`; exclusão em cascata no perfil de identidade |
| `full_name` | `varchar(120)` | Obrigatório |
| `email` | `varchar(320)` | Obrigatório e único; sincronizado com Auth |
| `role` | `varchar(20)` | `admin`, `treasurer` ou `viewer`; padrão `viewer` |
| `status` | `varchar(20)` | `pending`, `active` ou `suspended`; padrão `pending` |
| `approved_by` | `uuid` | FK opcional para `user_profiles.id`; aprovado por administrador |
| `approved_at` | `timestamptz` | Nulo até aprovação |
| `created_at`, `updated_at` | `timestamptz` | Geridos pelo ORM |

A identidade e senha são geridas pelo Supabase Auth. A senha nunca é copiada para `user_profiles`. A autorização exige que o perfil esteja ativo; o cliente não pode escolher livremente `role` nem `status` no cadastro.

### `categories`

| Campo | Tipo PostgreSQL | Regra |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `varchar(80)` | Obrigatório; único junto com `direction` |
| `direction` | `varchar(10)` | `income` ou `expense` |
| `color` | `varchar(20)` | Opcional, apenas apresentação |
| `is_active` | `boolean` | Padrão `true`; inativar categorias usadas |
| `created_by` | `uuid` | FK para `user_profiles.id` |
| `created_at`, `updated_at` | `timestamptz` | Geridos pelo ORM |

### `events`

| Campo | Tipo PostgreSQL | Regra |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `varchar(120)` | Obrigatório |
| `description` | `text` | Opcional |
| `starts_on`, `ends_on` | `date` | Datas planejadas; `ends_on` pode ser nulo |
| `budget_cents` | `bigint` | Não negativo, padrão zero |
| `status` | `varchar(20)` | `planned`, `active`, `completed` ou `cancelled` |
| `created_by` | `uuid` | FK para `user_profiles.id` |
| `created_at`, `updated_at` | `timestamptz` | Geridos pelo ORM |

### `financial_transactions`

Livro de movimentações. Valor positivo; o sentido do movimento é representado por `direction`, não por sinal negativo.

| Campo | Tipo PostgreSQL | Regra |
|---|---|---|
| `id` | `uuid` | PK |
| `direction` | `varchar(10)` | `income` ou `expense` |
| `status` | `varchar(20)` | `pending`, `confirmed` ou `voided` |
| `transaction_date` | `date` | Data efetiva do movimento |
| `amount_cents` | `bigint` | Estritamente maior que zero; nunca `float` |
| `description` | `varchar(240)` | Obrigatório |
| `category_id` | `uuid` | FK para `categories.id`; exclusão restrita |
| `event_id` | `uuid` | FK opcional para `events.id`; exclusão restrita |
| `receipt_key` | `varchar(512)` | Opcional; referência privada, não URL pública |
| `created_by` | `uuid` | FK para `user_profiles.id` |
| `voided_by` | `uuid` | FK opcional para usuário que estornou |
| `voided_at` | `timestamptz` | Obrigatório quando `status = voided` |
| `void_reason` | `varchar(240)` | Motivo do estorno, obrigatório quando estornada |
| `created_at`, `updated_at` | `timestamptz` | Geridos pelo ORM |

A coerência entre `direction` e a direção da categoria deve ser validada na camada de domínio. Saldo e relatórios são calculados a partir das movimentações confirmadas, considerando estornos; totais não são duplicados em campos editáveis.

### `audit_logs`

| Campo | Tipo PostgreSQL | Regra |
|---|---|---|
| `id` | `uuid` | PK |
| `actor_id` | `uuid` | FK para `user_profiles.id` |
| `action` | `varchar(30)` | Ação realizada |
| `entity_type` | `varchar(40)` | Tipo de entidade afetada |
| `entity_id` | `uuid` | Identificador afetado |
| `changes` | `jsonb` | Metadados mínimos, sem segredos/tokens |
| `created_at` | `timestamptz` | Instante do evento |

A trilha é append-only na aplicação. Correções financeiras devem registrar estorno ou alteração auditada; não apagar o histórico.

## Índices previstos

- Perfis por estado (`status`) para a fila de aprovações.
- Movimentações por `(transaction_date, status)` para extratos e cálculos mensais.
- Movimentações por `category_id`, `event_id` e `created_by`.
- Auditoria por `(entity_type, entity_id, created_at)`.
- Unicidade de categoria por `(name, direction)` e unicidade de e-mail no perfil.

## Observações de implementação

Sequelize/JavaScript pode devolver `BIGINT` como texto; formatar valores com uma biblioteca ou conversor que preserve centavos e não converter para ponto flutuante em cálculos. Não executar `sequelize.sync()` em ambientes compartilhados. Aplicar migrations em banco isolado e, depois, nos ambientes configurados conforme uma aprovação operacional separada.
