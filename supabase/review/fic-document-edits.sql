-- Server-only audit and single-writer reservation for modifications of existing FIC documents.
create table public.raia_fic_document_edits (
 id uuid primary key,
 company_id bigint not null,
 remote_id bigint not null,
 actor_id uuid not null references auth.users(id),
 original_fingerprint text not null,
 request_data jsonb not null,
 status text not null check (status in ('saving','saved','uncertain','failed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.raia_fic_document_edits enable row level security;
revoke all on public.raia_fic_document_edits from public, anon, authenticated;
grant select, insert, update on public.raia_fic_document_edits to service_role;
create unique index raia_fic_one_active_edit on public.raia_fic_document_edits(company_id,remote_id) where status in ('saving','uncertain');
