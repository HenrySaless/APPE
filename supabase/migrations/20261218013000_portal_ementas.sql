create table if not exists public.portal_ementas (
  id text primary key check (length(trim(id)) > 0),
  nome text not null check (length(trim(nome)) >= 3),
  ementa text not null check (length(trim(ementa)) >= 10),
  objetivo_geral text not null check (length(trim(objetivo_geral)) >= 10),
  objetivos_especificos_intro text not null default 'Ao final do curso, o aluno será capaz de:',
  objetivos_especificos_itens jsonb not null default '[]'::jsonb
    check (jsonb_typeof(objetivos_especificos_itens) = 'array' and jsonb_array_length(objetivos_especificos_itens) > 0),
  created_by uuid references public.portal_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists portal_ementas_created_at_idx on public.portal_ementas (created_at desc);

drop trigger if exists set_portal_ementas_timestamp on public.portal_ementas;
create trigger set_portal_ementas_timestamp
before update on public.portal_ementas
for each row
execute function public.set_current_timestamp();

alter table public.portal_ementas enable row level security;
revoke all on public.portal_ementas from anon, authenticated;
grant select, insert, update, delete on public.portal_ementas to service_role;

drop policy if exists portal_ementas_no_direct_access on public.portal_ementas;
create policy portal_ementas_no_direct_access
on public.portal_ementas
as restrictive
for all
to anon, authenticated
using (false)
with check (false);
