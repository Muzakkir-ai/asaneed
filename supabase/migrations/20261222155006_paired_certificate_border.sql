-- Pair membership only, never expose the linked account or student directory.
create function private.paired_certificate_border(p_ids uuid[])
returns table(certificate_id uuid)
language sql stable security definer set search_path = '' as $$
 select c.id from public.certificates c
 join public.issuers i on i.id=c.issuer_id
 where c.id=any(p_ids) and i.issuer_code in ('03','04')
 and exists (
   select 1 from public.issuers r
   where r.issuer_code=case i.issuer_code when '03' then '04' else '03' end
   and exists (
     select 1 from public.accounts a
     where a.id::text=r.print_profile->>'personalAccount'
     and (a.id=c.recipient_account_id or (c.recipient_account_id is null and exists(
       select 1 from public.student_accounts l where l.student_id=c.student_id and l.account_id=a.id)))
     and (private.can_manage_issuer(c.issuer_id) or
       (c.status='finalized' and a.active and a.auth_user_id=(select auth.uid())))
   )
 )
$$;
revoke all on function private.paired_certificate_border(uuid[]) from public,anon;
grant execute on function private.paired_certificate_border(uuid[]) to authenticated;
create function public.paired_certificate_border(p_ids uuid[])
returns table(certificate_id uuid) language sql stable security invoker set search_path = '' as $$
 select c.id from public.certificates c join private.paired_certificate_border(p_ids) p on c.id=p.certificate_id
$$;
revoke all on function public.paired_certificate_border(uuid[]) from public,anon;
grant execute on function public.paired_certificate_border(uuid[]) to authenticated;
