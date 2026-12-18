-- ============================================================================
-- My Ivy Wallet — Supabase PostgreSQL Schema v1 (M3)
-- Maps 10 active business tables from IvyRoomDatabase (v130+)
-- Features:
--   - Single-user isolation via user_id + Row Level Security (RLS)
--   - Offline-first delta sync metadata: created_at, updated_at, deleted_at (UTC)
--   - Exact decimal precision NUMERIC(19, 4) for monetary amounts
--   - Native UUID[] arrays for budgets category/account lists
-- ============================================================================

-- 1. ACCOUNTS
CREATE TABLE IF NOT EXISTS public.accounts (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    currency            TEXT,
    color               INTEGER NOT NULL,
    icon                TEXT,
    order_num           DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    include_in_balance  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_accounts_user_updated
    ON public.accounts (user_id, updated_at);

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS public.categories (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    color               INTEGER NOT NULL,
    icon                TEXT,
    order_num           DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_categories_user_updated
    ON public.categories (user_id, updated_at);

-- 3. TAGS
CREATE TABLE IF NOT EXISTS public.tags (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    description         TEXT,
    color               INTEGER NOT NULL,
    icon                TEXT,
    order_num           DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    creation_time       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_tags_user_updated
    ON public.tags (user_id, updated_at);

-- 4. PLANNED PAYMENT RULES
CREATE TABLE IF NOT EXISTS public.planned_payment_rules (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    start_date          TIMESTAMPTZ,
    interval_n          INTEGER,
    interval_type       TEXT CHECK (interval_type IS NULL OR interval_type IN ('DAY', 'WEEK', 'MONTH', 'YEAR')),
    one_time            BOOLEAN NOT NULL DEFAULT FALSE,
    type                TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE', 'TRANSFER')),
    account_id          UUID NOT NULL REFERENCES public.accounts(id),
    amount              NUMERIC(19, 4) NOT NULL DEFAULT 0,
    category_id         UUID REFERENCES public.categories(id),
    title               TEXT,
    description         TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_planned_rules_user_updated
    ON public.planned_payment_rules (user_id, updated_at);

-- 5. LOANS (date_time normalized to UTC TIMESTAMPTZ)
CREATE TABLE IF NOT EXISTS public.loans (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    amount              NUMERIC(19, 4) NOT NULL,
    type                TEXT NOT NULL CHECK (type IN ('BORROW', 'LEND')),
    color               INTEGER NOT NULL DEFAULT 0,
    icon                TEXT,
    order_num           DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    account_id          UUID REFERENCES public.accounts(id),
    note                TEXT,
    date_time           TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_loans_user_updated
    ON public.loans (user_id, updated_at);

-- 6. LOAN RECORDS
CREATE TABLE IF NOT EXISTS public.loan_records (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    loan_id             UUID NOT NULL REFERENCES public.loans(id),
    amount              NUMERIC(19, 4) NOT NULL,
    note                TEXT,
    date_time           TIMESTAMPTZ NOT NULL,
    interest            BOOLEAN NOT NULL DEFAULT FALSE,
    account_id          UUID REFERENCES public.accounts(id),
    converted_amount    NUMERIC(19, 4),
    loan_record_type    TEXT NOT NULL DEFAULT 'DECREASE' CHECK (loan_record_type IN ('DECREASE', 'INCREASE')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_loan_records_user_updated
    ON public.loan_records (user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_loan_records_loan_id
    ON public.loan_records (loan_id);

-- 7. BUDGETS (category_ids & account_ids normalized to UUID[])
CREATE TABLE IF NOT EXISTS public.budgets (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    amount              NUMERIC(19, 4) NOT NULL,
    category_ids        UUID[] NOT NULL DEFAULT '{}',
    account_ids         UUID[] NOT NULL DEFAULT '{}',
    order_id            DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_budgets_user_updated
    ON public.budgets (user_id, updated_at);

-- 8. TRANSACTIONS
CREATE TABLE IF NOT EXISTS public.transactions (
    id                  UUID PRIMARY KEY,
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    account_id          UUID NOT NULL REFERENCES public.accounts(id),
    type                TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE', 'TRANSFER')),
    amount              NUMERIC(19, 4) NOT NULL,
    to_account_id       UUID REFERENCES public.accounts(id),
    to_amount           NUMERIC(19, 4),
    title               TEXT,
    description         TEXT,
    date_time           TIMESTAMPTZ,
    category_id         UUID REFERENCES public.categories(id),
    due_date            TIMESTAMPTZ,
    recurring_rule_id   UUID REFERENCES public.planned_payment_rules(id),
    paid_for_date_time  TIMESTAMPTZ,
    attachment_url      TEXT,
    loan_id             UUID REFERENCES public.loans(id),
    loan_record_id      UUID REFERENCES public.loan_records(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_updated
    ON public.transactions (user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_transactions_user_datetime
    ON public.transactions (user_id, date_time DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_user_account
    ON public.transactions (user_id, account_id)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_user_category
    ON public.transactions (user_id, category_id)
    WHERE deleted_at IS NULL;

-- 9. TAGS ASSOCIATION (Many-to-Many: tags <-> transactions)
CREATE TABLE IF NOT EXISTS public.tags_association (
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tag_id              UUID NOT NULL REFERENCES public.tags(id),
    associated_id       UUID NOT NULL REFERENCES public.transactions(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ,
    PRIMARY KEY (user_id, tag_id, associated_id)
);

CREATE INDEX IF NOT EXISTS idx_tags_assoc_user_updated
    ON public.tags_association (user_id, updated_at);

-- 10. EXCHANGE RATES
CREATE TABLE IF NOT EXISTS public.exchange_rates (
    user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    base_currency       TEXT NOT NULL,
    currency            TEXT NOT NULL,
    rate                DOUBLE PRECISION NOT NULL,
    manual_override     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ,
    PRIMARY KEY (user_id, base_currency, currency)
);

CREATE INDEX IF NOT EXISTS idx_exchange_rates_user_updated
    ON public.exchange_rates (user_id, updated_at);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Single-User Strict Isolation
-- Every table allows access ONLY when auth.uid() = user_id
-- ============================================================================

DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY[
        'accounts',
        'categories',
        'tags',
        'planned_payment_rules',
        'loans',
        'loan_records',
        'budgets',
        'transactions',
        'tags_association',
        'exchange_rates'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);

        EXECUTE format('DROP POLICY IF EXISTS "owner_select_%I" ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY "owner_select_%I" ON public.%I FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS "owner_insert_%I" ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY "owner_insert_%I" ON public.%I FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS "owner_update_%I" ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY "owner_update_%I" ON public.%I FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS "owner_delete_%I" ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY "owner_delete_%I" ON public.%I FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);',
            tbl, tbl
        );
    END LOOP;
END $$;

-- Covering indexes for all foreign keys
CREATE INDEX IF NOT EXISTS idx_planned_rules_account_id ON public.planned_payment_rules (account_id);
CREATE INDEX IF NOT EXISTS idx_planned_rules_category_id ON public.planned_payment_rules (category_id);
CREATE INDEX IF NOT EXISTS idx_loans_account_id ON public.loans (account_id);
CREATE INDEX IF NOT EXISTS idx_loan_records_account_id ON public.loan_records (account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON public.transactions (account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_to_account_id ON public.transactions (to_account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON public.transactions (category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_recurring_rule_id ON public.transactions (recurring_rule_id);
CREATE INDEX IF NOT EXISTS idx_transactions_loan_id ON public.transactions (loan_id);
CREATE INDEX IF NOT EXISTS idx_transactions_loan_record_id ON public.transactions (loan_record_id);
CREATE INDEX IF NOT EXISTS idx_tags_assoc_tag_id ON public.tags_association (tag_id);
CREATE INDEX IF NOT EXISTS idx_tags_assoc_associated_id ON public.tags_association (associated_id);
