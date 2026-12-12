-- Taskhub v11 (app v41): aba Referências (pastas, grupos, projetos e links) e ligação com tarefas.
-- Idempotente: pode rodar mais de uma vez. Rode depois do migracao-v10.sql e ANTES de publicar a v41.
create table if not exists public.ref_nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id uuid references public.ref_nodes(id) on delete cascade,
  kind text not null default 'link',
  title text not null default '',
  url text not null default '',
  note text not null default '',
  thumb text not null default '',
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ref_nodes add column if not exists user_id uuid not null default auth.uid() references auth.users(id) on delete cascade;
alter table public.ref_nodes add column if not exists parent_id uuid references public.ref_nodes(id) on delete cascade;
alter table public.ref_nodes add column if not exists kind text not null default 'link';
alter table public.ref_nodes add column if not exists title text not null default '';
alter table public.ref_nodes add column if not exists url text not null default '';
alter table public.ref_nodes add column if not exists note text not null default '';
alter table public.ref_nodes add column if not exists thumb text not null default '';
alter table public.ref_nodes add column if not exists position double precision not null default 0;
alter table public.ref_nodes add column if not exists created_at timestamptz not null default now();
alter table public.ref_nodes add column if not exists updated_at timestamptz not null default now();
create index if not exists ref_nodes_parent_idx on public.ref_nodes (parent_id);
alter table public.ref_nodes enable row level security;
drop policy if exists "ref_nodes_own" on public.ref_nodes;
create policy "ref_nodes_own" on public.ref_nodes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- referências ligadas à tarefa (lista de ids de ref_nodes)
alter table public.tasks add column if not exists ref_ids jsonb not null default '[]'::jsonb;
notify pgrst, 'reload schema';
