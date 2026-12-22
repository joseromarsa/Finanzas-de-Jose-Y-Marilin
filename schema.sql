create table perfiles(id uuid primary key references auth.users, clave text unique not null check(clave in('jose','marilin')), nombre text not null, color text not null);
create table ingresos(id bigint generated always as identity primary key, quien text not null references perfiles(clave), monto bigint not null check(monto>0), fuente text not null, frecuencia text not null check(frecuencia in('mensual','quincenal','unico')), fecha date not null);
create table categorias(id bigint generated always as identity primary key, nombre text unique not null);
create table presupuestos(categoria_id bigint references categorias on delete cascade, mes date, monto bigint not null check(monto>=0), primary key(categoria_id,mes));
create table gastos(id bigint generated always as identity primary key, monto bigint not null check(monto>0), fecha date not null, categoria_id bigint not null references categorias, nota text, pagado_por text not null references perfiles(clave), reparto text not null, parte_jose bigint not null check(parte_jose>=0), parte_marilin bigint not null check(parte_marilin>=0), check(parte_jose+parte_marilin=monto));
create table pagos(id bigint generated always as identity primary key, de text not null references perfiles(clave), monto bigint not null check(monto>0), fecha date not null default (now() at time zone 'America/Bogota')::date);

-- Positivo: Marilin le debe a José. Negativo: José le debe a Marilin.
create view saldo with (security_invoker=true) as select
 coalesce((select sum(case when pagado_por='jose' then parte_marilin else -parte_jose end) from gastos),0)
 - coalesce((select sum(case when de='marilin' then monto else -monto end) from pagos),0) as valor;

create function es_miembro() returns boolean language sql security definer set search_path=public
 as $$ select exists(select 1 from perfiles where id=auth.uid()) $$;
do $$ declare t text; begin
 foreach t in array array['perfiles','ingresos','categorias','presupuestos','gastos','pagos'] loop
  execute format('alter table %I enable row level security',t);
  execute format('create policy miembros on %I for %s to authenticated using (es_miembro()) %s',t,
   case when t='perfiles' then 'select' else 'all' end, case when t='perfiles' then '' else 'with check (es_miembro())' end);
  execute format('alter publication supabase_realtime add table %I',t);
 end loop; end $$;

insert into categorias(nombre) values('Mercado'),('Arriendo'),('Transporte'),('Servicios'),('Ocio'),('Salud'),('Otras');
-- Crea primero los 2 usuarios en Authentication y cambia los correos:
insert into perfiles select id,'jose','José','#1d6fb8' from auth.users where email='jose@correo.com';
insert into perfiles select id,'marilin','Marilin','#a8327d' from auth.users where email='marilin@correo.com';
