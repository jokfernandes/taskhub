-- Taskhub v12 (app v42): Referências como quadro livre (moodboard): posição e largura dos itens, texto e linhas entre itens.
-- Idempotente: pode rodar mais de uma vez. Rode depois do migracao-v11.sql e ANTES de publicar a v42.
alter table public.ref_nodes add column if not exists x double precision;
alter table public.ref_nodes add column if not exists y double precision;
alter table public.ref_nodes add column if not exists w double precision;
create table if not exists public.ref_edges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  a uuid not null references public.ref_nodes(id) on delete cascade,
  b uuid not null references public.ref_nodes(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.ref_edges add column if not exists user_id uuid not null default auth.uid() references auth.users(id) on delete cascade;
alter table public.ref_edges add column if not exists a uuid references public.ref_nodes(id) on delete cascade;
alter table public.ref_edges add column if not exists b uuid references public.ref_nodes(id) on delete cascade;
alter table public.ref_edges add column if not exists created_at timestamptz not null default now();
create index if not exists ref_edges_a_idx on public.ref_edges (a);
create index if not exists ref_edges_b_idx on public.ref_edges (b);
alter table public.ref_edges enable row level security;
drop policy if exists "ref_edges_own" on public.ref_edges;
create policy "ref_edges_own" on public.ref_edges for all using (user_id = auth.uid()) with check (user_id = auth.uid());
notify pgrst, 'reload schema';
