-- Taskhub v9: ordem dos projetos e grupos. Idempotente: pode rodar mais de uma vez. Rode depois do migracao-v8.sql.
-- v27: ordem dos projetos e grupos (projeto dentro de projeto)
alter table public.projects add column if not exists position double precision not null default 0;
alter table public.projects add column if not exists is_group boolean not null default false;
alter table public.projects add column if not exists parent_id uuid references public.projects(id) on delete set null;
-- mantém a ordem atual (por data de criação) como ordem inicial
update public.projects p set position = r.rn
from (select id, row_number() over (partition by user_id order by created_at) as rn from public.projects) r
where p.id = r.id and p.position = 0;
notify pgrst, 'reload schema';
