begin;
lock table public.workspace_records in share row exclusive mode;
do $$
declare definition text:=pg_get_functiondef('public.read_matn_source(uuid,jsonb)'::regprocedure);
 addition text:=E'   if private.matn_template_published(template) is not true then raise exception ''النموذج غير متاح؛ راجع المقدمة أو الخاتمة المرتبطة'';end if;\n   perform private.validate_matn_template(template);\n';
begin
 if exists(select 1 from private.matn_template_link_changes) or exists(select 1 from public.workspace_records where kind='mutoonHoldings' and payload ? 'receivedMatnOrigin'
 or kind='mutoonTextTemplates' and (payload ? 'revision' or payload->>'status'='archived')) then raise exception 'Rollback would remove active provenance or template safeguards';end if;
 if strpos(definition,addition)=0 then raise exception 'Unknown source resolver';end if;
 definition:=replace(definition,E' if nullif(catalog->>''author'','''') is not null then doc:=doc||jsonb_build_object(''author'',catalog->>''author'');end if;\n','');
 execute replace(definition,addition,'');
end $$;
drop trigger check_matn_holding_links on public.workspace_records;
drop function private.check_matn_holding_links();
drop trigger check_catalog_template_links on public.matn_catalog;
drop trigger record_catalog_template_links on public.matn_catalog;
drop trigger record_matn_holding_links on public.workspace_records;
drop function private.check_matn_catalog_templates(),private.record_matn_template_links(),private.matn_holding_links(text,jsonb);
drop table private.matn_template_link_changes;
drop trigger guard_received_matn on public.workspace_records;
drop trigger guard_matn_template on public.workspace_records;
drop policy matn_template_scope on public.workspace_records;
drop function public.matn_template_usage(uuid),private.parse_matn_json(text),private.guard_matn_template(),private.validate_matn_template(jsonb),private.matn_template_published(jsonb),private.guard_received_matn(),public.received_matn(uuid,text,text,text,text,boolean);
drop index public.matn_original_import_once;
commit;
