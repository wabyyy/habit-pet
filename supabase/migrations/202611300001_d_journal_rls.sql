-- Draft pending live catalog and data review. This file changes validation only.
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
  alter column user_id set not null,
  alter column entry_date set not null,
  alter column mood set not null,
  alter column content set not null,
  add constraint journals_mood_length_valid
    check (char_length(btrim(mood, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) between 1 and 32),
  add constraint journals_content_length_valid
    check (char_length(btrim(content, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) between 1 and 5000);

commit;
