-- Draft based on the live journal inventory. Apply only after review.
begin;
set local lock_timeout = '5s';
lock table public.journals in access exclusive mode;

do $$
begin
  if not exists (
    select 1 from pg_class where oid = 'public.journals'::regclass
      and relrowsecurity
  ) then
    raise exception 'Review and enable journals RLS before installing this migration';
  end if;

  if exists (
    select 1 from public.journals
    where user_id is null or entry_date is null or mood is null or content is null
       or char_length(btrim(mood, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) not between 1 and 32
       or char_length(btrim(content, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) not between 1 and 5000
  ) then
    raise exception 'Existing journals violate proposed constraints; migration cancelled';
  end if;
end
$$;

alter table public.journals
  alter column mood set not null,
  add constraint journals_mood_length_valid
    check (char_length(btrim(mood, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) between 1 and 32),
  add constraint journals_content_length_valid
    check (char_length(btrim(content, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) between 1 and 5000);

revoke all privileges on table public.journals from public, anon, authenticated;
revoke all privileges (id, user_id, entry_date, mood, content)
  on table public.journals from public, anon, authenticated;
grant select, insert, update on table public.journals to authenticated;

-- Restrict direct sequence access without changing identity generation.
do $$
declare
  journal_table regclass := 'public.journals'::regclass;
  identity_sequence regclass := pg_get_serial_sequence('public.journals', 'id')::regclass;
begin
  if identity_sequence is null or not exists (
    select 1 from pg_attribute
    where attrelid = journal_table and attname = 'id' and attidentity in ('a', 'd')
      and not attisdropped
  ) then
    raise exception 'Expected an Identity Sequence for public.journals.id';
  end if;

  execute format(
    'revoke usage, select, update on sequence %s from anon, authenticated',
    identity_sequence
  );
  if has_sequence_privilege('anon', identity_sequence, 'USAGE, SELECT, UPDATE')
     or has_sequence_privilege('authenticated', identity_sequence, 'USAGE, SELECT, UPDATE') then
    raise exception 'Unexpected effective journals sequence privileges; review PUBLIC and inherited role grants';
  end if;

  -- Table and column grants inherited from other roles must also respect the boundary.
  if has_table_privilege('anon', journal_table, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     or has_any_column_privilege('anon', journal_table, 'SELECT, INSERT, UPDATE, REFERENCES')
     or has_table_privilege('authenticated', journal_table, 'DELETE, TRUNCATE, REFERENCES, TRIGGER')
     or has_any_column_privilege('authenticated', journal_table, 'REFERENCES')
     or has_table_privilege('authenticated', journal_table, 'SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE WITH GRANT OPTION')
     or has_any_column_privilege('authenticated', journal_table, 'SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE WITH GRANT OPTION') then
    raise exception 'Unexpected effective journals privileges; review inherited role grants';
  end if;

  if current_setting('server_version_num')::int >= 170000 then
    if has_table_privilege('anon', journal_table, 'MAINTAIN')
       or has_table_privilege('authenticated', journal_table, 'MAINTAIN') then
      raise exception 'Unexpected effective journals MAINTAIN privilege';
    end if;
  end if;
end
$$;

commit;
