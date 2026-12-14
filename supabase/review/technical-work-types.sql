create function raia_private.raia_technical_types_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare item jsonb; field jsonb;
begin
 if new.payload->'technicalTypes' is not distinct from old.payload->'technicalTypes' then return new; end if;
 if raia_private.raia_role() is distinct from 'admin' then raise exception 'ADMIN_REQUIRED_FOR_TECHNICAL_TYPES'; end if;
 if new.payload ? 'technicalTypes' then
  if jsonb_typeof(new.payload->'technicalTypes') is distinct from 'array' or jsonb_array_length(new.payload->'technicalTypes')>100 then raise exception 'INVALID_TECHNICAL_TYPES'; end if;
  if (select count(*)<>count(distinct value->>'id') from jsonb_array_elements(new.payload->'technicalTypes')) then raise exception 'DUPLICATE_TECHNICAL_TYPE'; end if;
  for item in select value from jsonb_array_elements(new.payload->'technicalTypes') loop
   if coalesce(length(item->>'id'),0) not between 1 and 100 or coalesce(length(trim(item->>'name')),0) not between 1 and 100 or jsonb_typeof(item->'fields') is distinct from 'array' or jsonb_array_length(item->'fields')>100 then raise exception 'INVALID_TECHNICAL_TYPE'; end if;
   if item ? 'active' and jsonb_typeof(item->'active') is distinct from 'boolean' then raise exception 'INVALID_TECHNICAL_TYPE_ACTIVE'; end if;
   if (select count(*)<>count(distinct value->>'key') from jsonb_array_elements(item->'fields')) then raise exception 'DUPLICATE_TECHNICAL_FIELD'; end if;
   for field in select value from jsonb_array_elements(item->'fields') loop
    if coalesce(length(field->>'key'),0) not between 1 and 100 or coalesce(length(trim(field->>'label')),0) not between 1 and 100 or jsonb_typeof(field->'enabled') is distinct from 'boolean' then raise exception 'INVALID_TECHNICAL_FIELD'; end if;
    if field ? 'printable' and jsonb_typeof(field->'printable') is distinct from 'boolean' then raise exception 'INVALID_TECHNICAL_FIELD_PRINTABLE'; end if;
   end loop;
  end loop;
 end if;
 return new;
end $$;
revoke all on function raia_private.raia_technical_types_guard() from public,anon,authenticated;
create trigger raia_technical_types_guard before update of payload on public.raia_workspace for each row execute function raia_private.raia_technical_types_guard();
