begin transaction read only;
set local row_security = off;
set local timezone = 'UTC';

select transaction_timestamp() as captured_at_utc, current_database() as database_name,
       current_user as audit_role, current_setting('server_version') as server_version;

select table_name, column_name, data_type, udt_name, is_nullable,
       column_default, is_identity, identity_generation, character_maximum_length
from information_schema.columns
where table_schema = 'public'
  and table_name in ('journals', 'habits', 'activity_logs')
order by table_name, ordinal_position;

select conrelid::regclass as relation, conname, convalidated,
       pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid in ('public.journals'::regclass, 'public.habits'::regclass,
                   'public.activity_logs'::regclass)
order by relation, conname;

select indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename = 'journals'
order by indexname;

select c.oid::regclass as relation, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) as owner, c.relacl
from pg_class c
where c.oid in ('public.journals'::regclass, 'public.habits'::regclass,
                'public.activity_logs'::regclass);

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('journals', 'habits', 'activity_logs')
order by tablename, policyname;

select attname, attacl from pg_attribute
where attrelid = 'public.journals'::regclass and attnum > 0 and not attisdropped
order by attnum;

select role_name, privilege,
       has_table_privilege(role_name, 'public.journals', privilege) as table_access,
       has_table_privilege(role_name, 'public.journals', privilege || ' WITH GRANT OPTION') as grant_option
from unnest(array['anon', 'authenticated', 'postgres', 'service_role']) as r(role_name)
cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE',
                        'REFERENCES', 'TRIGGER'] ||
                  case when current_setting('server_version_num')::int >= 170000
                       then array['MAINTAIN'] else array[]::text[] end) as p(privilege)
order by role_name, privilege;

select role_name, a.attname as column_name, privilege,
       has_column_privilege(role_name, a.attrelid, a.attnum, privilege) as column_access,
       has_column_privilege(role_name, a.attrelid, a.attnum, privilege || ' WITH GRANT OPTION') as grant_option
from pg_attribute a
cross join unnest(array['anon', 'authenticated', 'postgres', 'service_role']) as r(role_name)
cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) as p(privilege)
where a.attrelid = 'public.journals'::regclass and a.attnum > 0 and not a.attisdropped
order by role_name, a.attnum, privilege;

-- Grantee OID zero identifies an explicit PUBLIC grant.
select acl.privilege_type, acl.is_grantable
from pg_class c
cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) as acl
where c.oid = 'public.journals'::regclass and acl.grantee = 0;

select a.attname, acl.privilege_type, acl.is_grantable
from pg_attribute a
cross join lateral aclexplode(a.attacl) as acl
where a.attrelid = 'public.journals'::regclass
  and a.attnum > 0 and not a.attisdropped and acl.grantee = 0;

select c.oid::regclass as id_sequence, c.relacl
from pg_class c
where c.oid = pg_get_serial_sequence('public.journals', 'id')::regclass;

select acl.privilege_type, acl.is_grantable
from pg_class c
cross join lateral aclexplode(coalesce(c.relacl, acldefault('s', c.relowner))) as acl
where c.oid = pg_get_serial_sequence('public.journals', 'id')::regclass
  and acl.grantee = 0;

select role_name, privilege,
       has_sequence_privilege(role_name, c.oid, privilege) as sequence_access,
       has_sequence_privilege(role_name, c.oid, privilege || ' WITH GRANT OPTION') as grant_option
from pg_class c
cross join unnest(array['anon', 'authenticated', 'postgres', 'service_role']) as r(role_name)
cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) as p(privilege)
where c.oid = pg_get_serial_sequence('public.journals', 'id')::regclass
order by role_name, privilege;

select count(*) as total_rows,
       count(*) filter (where user_id is null) as null_user_id,
       count(*) filter (where entry_date is null) as null_entry_date,
       count(*) filter (where mood is null) as null_mood,
       count(*) filter (where content is null) as null_content,
       count(*) filter (where char_length(btrim(mood, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) not between 1 and 32) as invalid_mood,
       count(*) filter (where char_length(btrim(content, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')) not between 1 and 5000) as invalid_content
from public.journals;

rollback;
