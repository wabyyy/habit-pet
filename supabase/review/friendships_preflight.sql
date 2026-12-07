begin transaction read only;
set local row_security = off;

select transaction_timestamp() as captured_at, current_user as audit_role,
       current_setting('server_version') as server_version;

select table_name, column_name, data_type, udt_name, is_nullable, column_default,
       is_identity, identity_generation
from information_schema.columns
where table_schema = 'public' and table_name in ('profiles','friendships')
order by table_name, ordinal_position;

select c.oid::regclass as relation, pg_get_userbyid(c.relowner) as owner,
       c.relrowsecurity, c.relforcerowsecurity, c.relacl
from pg_class c
where c.oid in ('public.profiles'::regclass, 'public.friendships'::regclass,
                pg_get_serial_sequence('public.friendships', 'id')::regclass)
order by relation;

select conrelid::regclass as relation, conname, convalidated, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid in ('public.profiles'::regclass, 'public.friendships'::regclass)
order by relation, conname;

select tablename, indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename in ('profiles','friendships')
order by tablename, indexname;

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename in ('profiles','friendships')
order by tablename, policyname;

-- OID 0 is PUBLIC. Include named grantees to show indirect privilege sources.
select c.oid::regclass as relation, pg_get_userbyid(x.grantor) as grantor,
       case when x.grantee = 0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end as grantee,
       x.privilege_type, x.is_grantable
from pg_class c
cross join lateral aclexplode(coalesce(c.relacl,
  acldefault(case when c.relkind = 'S' then 's'::"char" else 'r'::"char" end, c.relowner))) x
where c.oid in ('public.profiles'::regclass, 'public.friendships'::regclass,
                pg_get_serial_sequence('public.friendships', 'id')::regclass)
order by relation, grantee, x.privilege_type;

select a.attrelid::regclass as relation, a.attname,
       pg_get_userbyid(x.grantor) as grantor,
       case when x.grantee = 0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end as grantee,
       x.privilege_type, x.is_grantable
from pg_attribute a
cross join lateral aclexplode(a.attacl) x
where a.attrelid in ('public.profiles'::regclass, 'public.friendships'::regclass)
  and a.attnum > 0 and not a.attisdropped
order by relation, a.attname, grantee, x.privilege_type;

select actor.rolname as actor, parent.rolname as granted_role,
       pg_has_role(actor.oid, parent.oid, 'USAGE') as inherits_now
from pg_roles actor cross join pg_roles parent
where actor.rolname in ('anon','authenticated')
  and parent.oid <> actor.oid and pg_has_role(actor.oid, parent.oid, 'MEMBER')
order by actor, granted_role;

select r.role_name, p.privilege,
       has_table_privilege(r.role_name, 'public.friendships', p.privilege) as allowed,
       has_table_privilege(r.role_name, 'public.friendships', p.privilege || ' WITH GRANT OPTION') as grantable
from unnest(array['anon','authenticated']) r(role_name)
cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']
  || case when current_setting('server_version_num')::int >= 170000
          then array['MAINTAIN'] else array[]::text[] end) p(privilege)
order by r.role_name, p.privilege;

select r.role_name, a.attname, p.privilege,
       has_column_privilege(r.role_name, a.attrelid, a.attnum, p.privilege) as allowed,
       has_column_privilege(r.role_name, a.attrelid, a.attnum, p.privilege || ' WITH GRANT OPTION') as grantable
from pg_attribute a
cross join unnest(array['anon','authenticated']) r(role_name)
cross join unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) p(privilege)
where a.attrelid = 'public.friendships'::regclass and a.attnum > 0 and not a.attisdropped
order by r.role_name, a.attname, p.privilege;

select r.role_name, p.privilege,
       has_sequence_privilege(r.role_name,
         pg_get_serial_sequence('public.friendships', 'id'), p.privilege) as allowed
from unnest(array['anon','authenticated']) r(role_name)
cross join unnest(array['USAGE','SELECT','UPDATE']) p(privilege)
order by r.role_name, p.privilege;

select p.oid::regprocedure as signature, owner_role.rolname as owner,
       owner_role.rolsuper as owner_superuser, owner_role.rolbypassrls as owner_bypass_rls,
       has_table_privilege(p.proowner, 'public.friendships', 'SELECT') as owner_friendships_select,
       has_table_privilege(p.proowner, 'public.friendships', 'UPDATE') as owner_friendships_update,
       has_table_privilege(p.proowner, 'public.friendships', 'DELETE') as owner_friendships_delete,
       p.prosecdef, p.proconfig, p.proacl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE WITH GRANT OPTION') as authenticated_can_delegate,
       exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
               where x.grantee = 0 and x.privilege_type = 'EXECUTE') as public_execute,
       pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
join pg_roles owner_role on owner_role.oid = p.proowner
where n.nspname = 'public' and p.prokind = 'f'
  and (p.proname in ('search_user_by_friend_code','respond_friend_request','remove_friend')
       or p.prosrc ~* 'friendships|friend_code')
order by signature;

select count(*) as friendship_rows from public.friendships;
rollback;
