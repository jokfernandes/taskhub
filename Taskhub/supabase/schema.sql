-- Taskhub: schema reconstruído a partir do banco atual
create extension if not exists pgcrypto;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  emoji text not null default '📁',
  task_counter integer not null default 0,
  created_at timestamptz not null default now(),
  color text not null default '',
  milestones jsonb not null default '[]'::jsonb,
  archived_at timestamptz,
  position double precision not null default 0,
  is_group boolean not null default false,
  parent_id uuid references public.projects(id) on delete set null
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  number integer not null,
  title text not null,
  description text not null default '',
  status text not null default 'todo',
  priority smallint not null default 3,
  labels text[] not null default '{}'::text[],
  due_date date,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  checklist jsonb not null default '[]'::jsonb,
  time_spent integer not null default 0,
  timer_started_at timestamptz,
  recurrence jsonb,
  recur_next date,
  recur_source uuid,
  links jsonb not null default '[]'::jsonb,
  milestone_id uuid,
  ref_ids jsonb not null default '[]'::jsonb,
  due_time text,
  archived_at timestamptz
);
alter table public.tasks add column if not exists due_time text;
alter table public.tasks add column if not exists archived_at timestamptz;

create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  due_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  task_id uuid,
  type text not null,
  message text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.water_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  cups integer not null default 0,
  goal integer not null default 8,
  unit text,
  ml integer
);
alter table public.water_log add column if not exists unit text;
alter table public.water_log add column if not exists ml integer;

create table if not exists public.finance_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'bill',
  name text not null default '',
  amount numeric(14,2) not null default 0,
  due_day integer,
  start_month text,
  installments integer,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.finance_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null references public.finance_items(id) on delete cascade,
  month text not null,
  amount numeric(14,2),
  paid boolean not null default false,
  paid_at timestamptz,
  unique (item_id, month)
);

create index if not exists finance_payments_item_idx on public.finance_payments (item_id);

create table if not exists public.finance_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid references public.finance_items(id) on delete cascade,
  name text not null default '',
  amount numeric(14,2) not null default 0,
  start_month text,
  installments integer,
  payer text not null default '',
  splits jsonb not null default '[]'::jsonb,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists finance_lines_item_idx on public.finance_lines (item_id);

create table if not exists public.finance_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid references public.finance_items(id) on delete cascade,
  line_id uuid references public.finance_lines(id) on delete cascade,
  month text,
  amount numeric(14,2) not null default 0,
  person text,
  received_on date,
  created_at timestamptz not null default now()
);
create table if not exists public.finance_meal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null references public.finance_items(id) on delete cascade,
  day date not null default current_date,
  amount numeric(14,2) not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);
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
  x double precision,
  y double precision,
  w double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ref_nodes_parent_idx on public.ref_nodes (parent_id);
create table if not exists public.ref_edges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  a uuid not null references public.ref_nodes(id) on delete cascade,
  b uuid not null references public.ref_nodes(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ref_edges_a_idx on public.ref_edges (a);
create index if not exists ref_edges_b_idx on public.ref_edges (b);
create table if not exists public.pomo_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  minutes integer not null default 0,
  task_id uuid,
  ended_at timestamptz not null default now()
);
create table if not exists public.prefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.project_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pomo_log_day_idx on public.pomo_log (user_id, day);
create index if not exists finance_meal_item_idx on public.finance_meal (item_id);
create index if not exists finance_receipts_item_idx on public.finance_receipts (item_id);
create index if not exists finance_receipts_line_idx on public.finance_receipts (line_id);
create index if not exists tasks_project_idx on public.tasks (project_id);
create index if not exists activity_project_idx on public.activity (project_id);
create index if not exists milestones_project_idx on public.milestones (project_id);

-- RLS por user_id
do $$
declare t text;
begin
  foreach t in array array['projects','tasks','milestones','activity','water_log','finance_items','finance_payments','finance_lines','finance_receipts','finance_meal','ref_nodes','ref_edges','pomo_log','prefs','project_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_own" on public.%I', t, t);
    execute format(
      'create policy "%s_own" on public.%I for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t, t);
  end loop;
end $$;

notify pgrst, 'reload schema';
