-- Taskhub v49: recipiente (copo ou garrafa) e volume em ml no registro de água.
-- Idempotente: pode rodar mais de uma vez.
alter table public.water_log add column if not exists unit text;
alter table public.water_log add column if not exists ml integer;

notify pgrst, 'reload schema';
