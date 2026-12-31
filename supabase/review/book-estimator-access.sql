create table public.raia_book_access (
 client_id text primary key, key_hash text unique not null, expires_at timestamptz not null
);
create table public.raia_book_history (
 id uuid primary key, owner_key text not null, client_id text not null, spec jsonb not null,
 assigned_to text not null, favorite boolean not null default false,
 state text not null check(state in ('saved','uploading','ordered')),
 created_at timestamptz not null default now()
);
create index book_history_owner on public.raia_book_history(owner_key,created_at desc);
alter table public.raia_book_access enable row level security;
alter table public.raia_book_history enable row level security;
revoke all on public.raia_book_history, public.raia_book_access from public, anon, authenticated;
grant select,insert,update on public.raia_book_history,public.raia_book_access to service_role;

create function public.raia_book_write(op text, rid uuid, cid text, staff uuid, agent text, details jsonb, credential text)
returns text language plpgsql security invoker set search_path='' as $$
declare
 own text := case when staff is null then 'client:'||cid else 'staff:'||staff end;
 h public.raia_book_history;
 w jsonb;
 oid text := case when staff is null then 'bookweb_' else 'staff_' end||rid;
 work jsonb;
 lines jsonb;
begin
 if staff is null then
   perform 1 from public.raia_book_access where client_id=cid and key_hash=credential and expires_at>now() for share;
   if not found then raise exception 'DENIED'; end if;
   agent:='';
 elsif not exists(select from public.raia_profiles where id=staff and active and deleted_at is null and role in ('admin','operator')) then
   raise exception 'DENIED';
 end if;
 if op in ('issue','revoke') then
   if not exists(select from public.raia_profiles where id=staff and role='admin') then raise exception 'DENIED'; end if;
   if op='revoke' then
     update public.raia_book_access set expires_at=now() where client_id=cid;
     return 'revoked';
   end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(own,0));
 if op='finish' then
   select payload into w from public.raia_workspace where id=1 for update;
 else
   select payload into w from public.raia_workspace where id=1;
 end if;
 if not exists(select from jsonb_array_elements(w->'clients') c where c->>'id'=cid) then raise exception 'NO_CLIENT'; end if;
 if op='issue' then
   insert into public.raia_book_access values(cid,credential,now()+interval '90 days')
   on conflict(client_id) do update set key_hash=excluded.key_hash,expires_at=excluded.expires_at;
   return 'issued';
 end if;
 if agent<>'' and not exists(select from jsonb_array_elements(w->'operators') o where o->>'id'=agent) then raise exception 'NO_AGENT'; end if;
 select * into h from public.raia_book_history where id=rid;
 if found then
   if h.owner_key<>own or h.client_id<>cid or h.spec<>details or h.assigned_to<>agent then raise exception 'CONFLICT'; end if;
   if h.state='ordered' or op<>'finish' then return h.state; end if;
   if h.state<>'uploading' or h.created_at<now()-interval '2 hours' then raise exception 'EXPIRED'; end if;
 elsif op in ('save','start') then
   if (select count(*) from public.raia_book_history where owner_key=own and created_at>now()-interval '1 day'
      and (op='save' or state<>'saved')) >= (case when staff is not null then 500 when op='save' then 100 else 5 end)
     then raise exception 'DAILY_LIMIT'; end if;
   insert into public.raia_book_history(id,owner_key,client_id,spec,assigned_to,state)
     values(rid,own,cid,details,agent,case when op='save' then 'saved' else 'uploading' end) returning * into h;
   return h.state;
 else raise exception 'INVALID'; end if;
 select jsonb_agg(jsonb_build_object('id',oid||'_'||i,'description',b->>'title','qty',b->'copies',
   'unit','pz','price',details->'pricing'->'items'->(i::int-1)->'unitNet','status','Da elaborare',
   'operatorId',agent,'invoiceId',null,'notes',b->>'notes') order by i)
 into lines from jsonb_array_elements(jsonb_build_array(details)||(details->'additionalBooks')) with ordinality as x(b,i);
 work:=jsonb_build_object('id',oid,'number','LIB-'||rid,'title',details->>'title','customerRequestId',rid,'clientId',cid,
   'created',to_char(now() at time zone 'Europe/Rome','YYYY-MM-DD'),'executionDate','','due','',
   'notes',case when staff is null then 'Richiesta web da confermare' else 'Confermata dallo staff' end
     ||' · Totale preventivo IVA esclusa € '||(details->'pricing'->>'totalNet'),'lines',lines);
 insert into public.raia_quotes(id,user_id,spec,book_path,cover_path,order_id,created_by,source,status,confirmed_at)
 values(rid,null,details,details->>'bookPath',details->>'coverPath',oid,staff,
   case when staff is null then 'customer' else 'staff' end,case when staff is null then 'processing' else 'confirmed' end,
   case when staff is not null then now() end);
 update public.raia_workspace set payload=jsonb_set(w,'{orders}',jsonb_build_array(work)||(w->'orders')),revision=revision+1 where id=1;
 if not found then raise exception 'NO_WORKSPACE'; end if;
 update public.raia_book_history set state='ordered' where id=rid;
 return 'ordered';
end $$;
revoke all on function public.raia_book_write(text,uuid,text,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.raia_book_write(text,uuid,text,uuid,text,jsonb,text) to service_role;
