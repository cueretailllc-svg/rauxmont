-- Investor positions, shown in the portal "Your investments" section.
-- One row per investor per deal. Each investor only ever reads their own rows
-- (enforced server-side by user_id in api/portal/deals.js).
create table if not exists investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  deal_id uuid not null references deals(id) on delete cascade,
  amount_cents bigint not null,
  invested_on date,
  status text not null default 'completed',
  ownership_pct numeric,
  carry_pct numeric,
  management_fee_pct numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, deal_id)
);

create index if not exists investments_user_idx on investments(user_id);
