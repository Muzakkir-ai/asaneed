const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite();
    const uid = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const actor = async n => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid(n)]); await db.exec('set role authenticated'); };
    try {
        await db.exec(`create schema private; create schema auth; create role authenticated; create role anon; create role service_role;
        create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
        create function private.is_admin() returns boolean language sql stable as $$select coalesce(auth.uid()='10000000-0000-4000-8000-000000000001'::uuid,false)$$;
        create table public.certificates(id uuid primary key,status text not null,registration_number text);
        create table public.certificate_snapshots(id uuid primary key,certificate_id uuid unique not null references public.certificates(id) on delete restrict);
        create table private.ijazah_verification_index(certificate_id uuid primary key references public.certificates(id) on delete restrict);
        create function private.protect_final_certificate() returns trigger language plpgsql as $$begin raise exception 'immutable'; end$$;
        create function private.protect_snapshot() returns trigger language plpgsql as $$begin raise exception 'immutable'; end$$;
        create trigger protect_final_certificate before update or delete on public.certificates for each row execute function private.protect_final_certificate();
        create trigger protect_snapshot before update or delete on public.certificate_snapshots for each row execute function private.protect_snapshot();
        grant usage on schema public to authenticated; grant select,delete on public.certificates,public.certificate_snapshots to authenticated;`);
        await db.exec(fs.readFileSync('supabase/migrations/20261220150000_admin_delete_final_certificate.sql','utf8'));
        for (const n of [10,11,12]) await db.query('insert into public.certificates values ($1,$2,$3)',[uid(n),'finalized',`REG-${n}`]);
        for (const n of [10,11]) { await db.query('insert into public.certificate_snapshots values ($1,$1)',[uid(n)]); await db.query('insert into private.ijazah_verification_index values ($1)',[uid(n)]); }
        await db.query('insert into private.ijazah_verification_index values ($1)',[uid(12)]);
        await actor(2);
        await assert.rejects(db.query('select public.admin_delete_final_certificate($1,$2)',[uid(10),'REG-10']),/Admin required/);
        await actor(1);
        await assert.rejects(db.query('delete from public.certificate_snapshots where certificate_id=$1',[uid(10)]),/immutable/);
        await assert.rejects(db.query('delete from public.certificates where id=$1',[uid(10)]),/immutable/);
        await assert.rejects(db.query('select public.admin_delete_final_certificate($1,$2)',[uid(10),'WRONG']),/not found/);
        await assert.rejects(db.query('select public.admin_delete_final_certificate($1,$2)',[uid(12),'REG-12']),/Expected exactly one snapshot/);
        await db.exec('reset role');
        assert.equal((await db.query('select count(*)::int as n from private.ijazah_verification_index where certificate_id=$1',[uid(12)])).rows[0].n,1);
        assert.equal((await db.query('select count(*)::int as n from private.certificate_deletion_audit')).rows[0].n,0);
        await actor(1);
        assert.equal((await db.query('select public.admin_delete_final_certificate($1,$2) as ok',[uid(10),'REG-10'])).rows[0].ok,true);
        await db.exec('reset role');
        assert.equal((await db.query('select count(*)::int as n from public.certificates where id=$1',[uid(10)])).rows[0].n,0);
        assert.equal((await db.query('select count(*)::int as n from public.certificates where id=$1',[uid(11)])).rows[0].n,1);
        assert.equal((await db.query('select count(*)::int as n from private.certificate_deletion_audit')).rows[0].n,1);
        assert.equal((await db.query('select count(*)::int as n from private.certificate_deletion_guard')).rows[0].n,0);
        } finally { await db.close(); }
    })().catch(err => { console.error(err); process.exitCode = 1; });