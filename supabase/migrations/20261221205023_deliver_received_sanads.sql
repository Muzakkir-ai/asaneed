-- A finalized snapshot is immutable. Deliver a separate personal prefix, once per recipient.
create unique index if not exists received_holding_once
 on public.workspace_records ((payload->>'ownerId'),(payload->>'sourceCertificateId'))
 where kind='ijazahHoldings' and nullif(payload->>'sourceCertificateId','') is not null;

create function private.deliver_received_sanad(cert uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
 rec record;
 fmt jsonb; tx jsonb; ref jsonb; route_ref jsonb;
 teacher text; q text; r text; code text; junction text; prefix text;
 bridge text; pos int; route uuid; intro uuid; wording uuid;
begin
 select c.id,c.registration_number,s.content,a.auth_user_id as owner
 into rec from public.certificates c
 join public.certificate_snapshots s on s.certificate_id=c.id
 join public.accounts a on a.id=coalesce(c.recipient_account_id,
   (select sa.account_id from public.student_accounts sa where sa.student_id=c.student_id))
 where c.id=cert and c.status='finalized' and a.active and a.can_issue
 and a.role in ('admin','shaykh') and a.auth_user_id is not null;
 if not found then return; end if;
 if exists(select 1 from public.workspace_records where kind='ijazahHoldings'
  and payload->>'ownerId'=rec.owner::text and payload->>'sourceCertificateId'=cert::text) then return; end if;
 fmt:=(rec.content->>'formatting')::jsonb;
 if fmt->>'matnDocument' is not null or fmt->>'orderedSanads' is not null then return; end if;
 tx:=fmt->'transmission'; ref:=tx->'personal';
 q:=tx->>'qariId'; r:=tx->>'rawi'; code:=coalesce(tx->>'tariqNumber','');
 teacher:=trim(coalesce(nullif(fmt#>>'{footerProfile,printedName}',''),fmt->>'issuerDisplayName',''));
 if length(teacher) not between 1 and 500 or coalesce(q,'')='' or coalesce(r,'')='' then return; end if;
 if not exists(select from public.workspace_records where kind='sanadSections'
   and coalesce(payload->>'ownerId','')='' and payload->>'title'='CHAIN:'||q||':'||r) then return; end if;

 if ref->>'prefix' is not null then
   junction:=ref->>'junction';
   prefix:=regexp_replace(trim(ref->>'prefix'),'^ك[ً-ٰـ]*م[ً-ٰـ]*ا[ً-ٰـ]*\s+[أاإآٱ][ً-ٰـ]*خ[ً-ٰـ]*ذ[ً-ٰـ]*ت[ً-ٰـ]*ه[ً-ٰـ]*[ ،؛.]+','');
 else
   -- Older certificates carry the entire transmission. Require a unique full bridge match.
   select trim(both '،. ' from payload->>'body') into bridge from public.workspace_records
    where kind='sanadSections' and coalesce(payload->>'ownerId','')=''
     and payload->>'title'='من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند';
   pos:=strpos(tx->>'chain',bridge);
   if coalesce(pos,0)<2 or length(bridge)<100 or strpos(substr(tx->>'chain',pos+1),bridge)>0 then return; end if;
   junction:=case when code='' then 'ubaydi' else 'jazari' end;
   prefix:=left(tx->>'chain',pos-1)||case when code='' then '' else bridge end;
 end if;
 prefix:=trim(both '،. ' from prefix);
 if prefix is null or junction is null or junction not in ('ubaydi','jazari') or length(prefix) not between 6 and 9400 then return; end if;
 if regexp_replace(prefix,'[ً-ٰـ]','','g') !~ (case when junction='ubaydi' then '[إا]براهيم\s+العبيدي' else '(ابن|محمد)\s+الجزري' end) then return; end if;
 -- The personal wording must occur in the issued chain, ignoring diacritics and spacing.
 if coalesce(strpos(regexp_replace(rec.content->>'chain','[ً-ٰـ[:space:]]','','g'),
                    regexp_replace(prefix,'[ً-ٰـ[:space:]]','','g')),0)=0 then return; end if;
 prefix:='كما أخذته عن الشيخ '||teacher||'، '||prefix;
 if code<>'' or ref->>'routeId' is not null then
   if junction<>'jazari' or code='' or coalesce(tx->>'tariqName','')='' then return; end if;
   select (array_agg(c.id))[1] into route from public.builder_chains c
    join public.builder_books b on b.id=c.book_id and not b.archived
    join public.builder_chains p on p.id=c.book_chain_id and not p.archived
    where c.kind='route' and c.confirmed and not c.archived and c.qari_id=q and c.rawi=r
      and c.route_code=code and (ref->>'routeId' is null or c.id::text=ref->>'routeId')
    having count(*)=1;
   if route is null then return; end if;
   route_ref:=jsonb_build_object('version',1,'routeId',route,'prefix',prefix);
 end if;
 select id into intro from public.workspace_records where kind='sanadSections'
  and coalesce(payload->>'ownerId','')='' and payload->>'sectionType'='introduction' order by created_at limit 1;
 select id into wording from public.workspace_records where kind='sanadSections'
  and coalesce(payload->>'ownerId','')='' and payload->>'sectionType'='wording' and payload->>'title'='كلمات الإجازة' limit 1;
 insert into public.workspace_records(kind,payload) values ('ijazahHoldings',jsonb_build_object(
  'ownerId',rec.owner,'qariId',q,'rawi',r,'name',coalesce(rec.content->>'heading',r)||' — عن '||teacher,
  'personalChain',prefix,'junction',junction,'chainMode','junction','unifiedSanad',route_ref,
  'personalSanadConfirmed',true,'sourceCertificateId',cert,'sourceTeacherName',teacher,
  'sourceRegistrationNumber',rec.registration_number,'tariqNumber',code,'tariqName',coalesce(tx->>'tariqName',''),
  'introductionId',intro,'wordingId',wording,'formatting','','bookAuthor',coalesce(fmt#>>'{routeEmphasis,bookAuthor}',''),
  'routeSource',coalesce(fmt#>>'{routeEmphasis,routeSource}',''))) on conflict do nothing;
exception when invalid_text_representation or cardinality_violation then
 -- Malformed historical formatting or ambiguous recipient. Keep the original available for review.
 return;
end;
$$;
revoke all on function private.deliver_received_sanad(uuid) from public, anon, authenticated;

create function private.deliver_linked_sanads() returns trigger
language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 if tg_table_name='certificates' then
   perform private.deliver_received_sanad(new.id);
 else
   for cid in select id from public.certificates where student_id=new.student_id
      and recipient_account_id is null and status='finalized' loop
     perform private.deliver_received_sanad(cid);
   end loop;
 end if;
 return new;
end;
$$;
revoke all on function private.deliver_linked_sanads() from public, anon, authenticated;
create trigger deliver_final_sanad after insert or update of status on public.certificates
 for each row when (new.status='finalized') execute function private.deliver_linked_sanads();
create trigger deliver_on_student_link after insert or update of account_id,student_id on public.student_accounts
 for each row execute function private.deliver_linked_sanads();

do $$ declare cid uuid;
begin
 for cid in select id from public.certificates where status='finalized' loop
   perform private.deliver_received_sanad(cid);
 end loop;
end $$;
