-- Preserve the currently deployed function bodies, security settings and grants.
do $batch_limit$
declare
  revision text := pg_get_functiondef('private.certificate_batch_revision(uuid[])'::regprocedure);
  approval text := pg_get_functiondef('private.finalize_certificate_batch(jsonb,text)'::regprocedure);
begin
  if strpos(revision,'cardinality(ids)>60') = 0 or strpos(approval,'jsonb_array_length(items)>60') = 0 then
    raise exception 'Unexpected certificate batch limits';
  end if;
  execute replace(revision,'cardinality(ids)>60','cardinality(ids)>65');
  execute replace(approval,'jsonb_array_length(items)>60','jsonb_array_length(items)>65');
end
$batch_limit$;
