-- Expand only the icon check; retain the installed RPC's ownership checks,
-- revision handling, search_path, signature, and existing grants.
do $migration$
declare
  body text := pg_get_functiondef('public.save_habit_settings(bigint,text,text,text,text,numeric,text,smallint[],integer,uuid)'::regprocedure);
  original constant text := $old$p_icon not in ('cup','book','dumbbell','leaf','pen','sun','headphones','plant','moon')$old$;
  expanded constant text := $new$p_icon not in ('cup','book','dumbbell','leaf','pen','sun','headphones','plant','moon','tooth','soap','pills','tidy','bed','fruit','salad','pan','shoe','bike','study','work','paint','music','camera','tea','petcare','talk','lotus','save')$new$;
begin
  if strpos(body, expanded) > 0 then return; end if;
  if strpos(body, original) = 0 then
    raise exception 'Unexpected save_habit_settings icon check; review before migrating';
  end if;
  execute replace(body, original, expanded);
end
$migration$;
