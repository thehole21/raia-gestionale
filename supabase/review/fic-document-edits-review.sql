alter table public.raia_fic_document_edits drop constraint raia_fic_document_edits_status_check;
alter table public.raia_fic_document_edits add constraint raia_fic_document_edits_status_check check(status in ('saving','saved','uncertain','failed','reviewed'));
alter table public.raia_fic_document_edits add column resolved_by uuid references auth.users(id), add column resolution_fingerprint text;
