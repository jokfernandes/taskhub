-- Taskhub v15 (app v75): regras de acesso mais leves. O usuário passa a ser lido uma vez por consulta, não uma vez por linha.
-- Quem pode ver e alterar continua igual: cada pessoa só acessa os próprios dados. Idempotente. Não altera dados.
do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and cmd = 'ALL'
      and tablename in ('projects','tasks','milestones','activity','water_log','finance_items','finance_payments','finance_lines','finance_receipts','finance_meal','ref_nodes','ref_edges','pomo_log','prefs','project_templates')
      and qual = '(user_id = auth.uid())' and with_check = '(user_id = auth.uid())'
  loop
    execute format('alter policy %I on %I.%I using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

notify pgrst, 'reload schema';
