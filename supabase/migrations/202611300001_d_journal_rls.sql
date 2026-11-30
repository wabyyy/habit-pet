-- D 11/30–12/06: harden the existing journals table without recreating it.
begin;

lock table public.journals in share row exclusive mode;

do $$
begin
  if to_regclass('public.journals') is null then
    raise exception 'public.journals does not exist';
  end if;
  if (
    select count(*)
    from information_schema.columns
    where table_schema = 'public' and table_name = 'journals'
      and column_name in ('id', 'user_id', 'entry_date', 'mood', 'content')
  ) <> 5 then
    raise exception 'public.journals is missing a required column';
  end if;
end
$$;

alter table public.journals enable row level security;

-- Replace every journal policy so a legacy permissive policy cannot bypass owner checks.
do $$
declare
  policy_name text;
begin
  for policy_name in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'journals'
  loop
    execute format('drop policy %I on public.journals', policy_name);
  end loop;
end
$$;

alter table public.journals
  alter column user_id set not null,
  alter column entry_date set not null,
  alter column mood set not null,
  alter column content set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journals'::regclass
      and conname = 'journals_mood_length_valid'
  ) then
    alter table public.journals
      add constraint journals_mood_length_valid
      check (char_length(btrim(mood)) between 1 and 32);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journals'::regclass
      and conname = 'journals_content_length_valid'
  ) then
    alter table public.journals
      add constraint journals_content_length_valid
      check (char_length(btrim(content)) between 1 and 5000);
  end if;
end
$$;

revoke all on public.journals from anon;
revoke all on public.journals from authenticated;
grant select, insert, update, delete on public.journals to authenticated;

do $$
declare
  id_sequence text := pg_get_serial_sequence('public.journals', 'id');
begin
  if id_sequence is not null then
    execute format('revoke all on sequence %s from anon', id_sequence);
    execute format(
      'grant usage, select on sequence %s to authenticated',
      id_sequence
    );
  end if;
end
$$;

create policy journals_select_owner on public.journals
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy journals_insert_owner on public.journals
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy journals_update_owner on public.journals
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Owner delete is granted only so automated RLS tests can remove their fixtures.
create policy journals_delete_owner on public.journals
  for delete to authenticated
  using ((select auth.uid()) = user_id);

comment on table public.journals is
  'Owner-only journals. D 2026-11-30 migration validates mood/content and replaces legacy policies.';

commit;
