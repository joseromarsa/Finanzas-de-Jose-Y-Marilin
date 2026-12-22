alter table ingresos drop column frecuencia;
create table metas(id bigint generated always as identity primary key, nombre text not null, objetivo bigint not null check(objetivo>0), limite date);
create table aportes(id bigint generated always as identity primary key, meta_id bigint not null references metas on delete cascade, quien text not null references perfiles(clave), monto bigint not null check(monto>0), fecha date not null);
create table compras(id bigint generated always as identity primary key, nombre text not null, estimado bigint not null default 0, comprado boolean not null default false);
do $$ declare t text; begin foreach t in array array['metas','aportes','compras'] loop
 execute format('alter table %I enable row level security',t);
 execute format('create policy miembros on %I for all to authenticated using (es_miembro()) with check (es_miembro())',t);
 execute format('alter publication supabase_realtime add table %I',t);
end loop; end $$;
