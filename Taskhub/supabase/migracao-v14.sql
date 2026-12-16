-- Taskhub v14 (app v62 a v67): histórico do Pomodoro, aparência em todos os aparelhos, modelos de projeto,
-- horário na tarefa e arquivar tarefa. Idempotente: pode rodar mais de uma vez. Não altera nem apaga dados existentes.
alter table public.tasks add column if not exists due_time text;
alter table public.tasks add column if not exists archived_at timestamptz;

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

alter table public.pomo_log add column if not exists day date;
alter table public.pomo_log add column if not exists minutes integer not null default 0;
alter table public.pomo_log add column if not exists task_id uuid;
alter table public.pomo_log add column if not exists ended_at timestamptz not null default now();
alter table public.prefs add column if not exists data jsonb not null default '{}'::jsonb;
alter table public.prefs add column if not exists updated_at timestamptz not null default now();
alter table public.project_templates add column if not exists name text not null default '';
alter table public.project_templates add column if not exists data jsonb not null default '{}'::jsonb;
alter table public.project_templates add column if not exists created_at timestamptz not null default now();
alter table public.project_templates add column if not exists updated_at timestamptz not null default now();
create index if not exists pomo_log_day_idx on public.pomo_log (user_id, day);

do $$
declare t text;
begin
  foreach t in array array['pomo_log','prefs','project_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_own" on public.%I', t, t);
    execute format('create policy "%s_own" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
  end loop;
end $$;

notify pgrst, 'reload schema';
