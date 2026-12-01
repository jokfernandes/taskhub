-- Taskhub v10: VR/VA em Finanças (saldo separado, com créditos e gastos).
-- Idempotente: pode rodar mais de uma vez. Rode depois do migracao-v9.sql.
create table if not exists public.finance_meal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null references public.finance_items(id) on delete cascade,
  day date not null default current_date,
  amount numeric(14,2) not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.finance_meal add column if not exists user_id uuid not null default auth.uid() references auth.users(id) on delete cascade;
alter table public.finance_meal add column if not exists item_id uuid references public.finance_items(id) on delete cascade;
alter table public.finance_meal add column if not exists day date not null default current_date;
alter table public.finance_meal add column if not exists amount numeric(14,2) not null default 0;
alter table public.finance_meal add column if not exists note text not null default '';
alter table public.finance_meal add column if not exists created_at timestamptz not null default now();
create index if not exists finance_meal_item_idx on public.finance_meal (item_id);
alter table public.finance_meal enable row level security;
drop policy if exists "finance_meal_own" on public.finance_meal;
create policy "finance_meal_own" on public.finance_meal for all using (user_id = auth.uid()) with check (user_id = auth.uid());
notify pgrst, 'reload schema';
