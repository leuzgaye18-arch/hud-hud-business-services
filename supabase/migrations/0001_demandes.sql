-- Demandes de devis : enregistrement, photo privée et code de suivi.
-- À exécuter une seule fois dans Supabase (SQL Editor).
-- Le site public ne lit ni n'écrit aucune table : il passe uniquement par creer_demande().

create table public.appareils (
  id text primary key,
  nom text not null,
  service text not null,
  estimation_min integer not null,
  estimation_max integer not null
);

-- Mêmes valeurs que src/pages/devis/appareils.ts.
insert into public.appareils values
  ('ordinateur-portable', 'Ordinateur portable', 'Réparation informatique', 22000, 30000),
  ('telephone-tablette', 'Téléphone / Tablette', 'Réparation de téléphones', 12000, 18000),
  ('ordinateur-de-bureau', 'Ordinateur de bureau', 'Réparation informatique', 14000, 20000),
  ('reseau-wifi', 'Réseau & Wi-Fi', 'Réseau et Wi-Fi', 27000, 33000),
  ('camera', 'Caméra de surveillance', 'Vidéosurveillance', 37000, 43000),
  ('domotique-onduleur', 'Domotique & Onduleur', 'Domotique et sécurité', 32000, 38000);

create table public.compteurs_demandes (
  annee integer primary key,
  dernier integer not null
);

create table public.demandes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  appareil_id text not null references public.appareils (id),
  zone text not null check (char_length(zone) between 1 and 80),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  detail text not null default '' check (char_length(detail) <= 1000),
  photo text not null unique,
  -- Copiées à la création : un changement de tarif ne modifie pas les anciennes demandes.
  estimation_min integer not null,
  estimation_max integer not null,
  statut text not null default 'recue'
    check (statut in ('recue', 'affectee', 'en_cours', 'terminee', 'annulee')),
  creee_le timestamptz not null default now()
);

create index demandes_telephone_idx on public.demandes (telephone, creee_le);

alter table public.appareils enable row level security;
alter table public.compteurs_demandes enable row level security;
alter table public.demandes enable row level security;

revoke all on public.appareils, public.compteurs_demandes, public.demandes from anon, authenticated;

-- Photos : espace privé, images de 5 Mo au plus. Le public peut déposer, jamais consulter.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-demandes', 'photos-demandes', false, 5242880, array['image/jpeg']);

create policy "Dépôt public des photos de demande"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'photos-demandes'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

create function public.creer_demande(
  p_appareil text,
  p_zone text,
  p_telephone text,
  p_detail text,
  p_photo text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_telephone text := regexp_replace(p_telephone, '[^0-9+]', '', 'g');
  v_appareil public.appareils;
  v_numero integer;
  v_code text;
begin
  select * into v_appareil from public.appareils where id = p_appareil;
  if not found then
    raise exception 'appareil_inconnu';
  end if;

  if not exists (
    select 1 from storage.objects where bucket_id = 'photos-demandes' and name = p_photo
  ) then
    raise exception 'photo_absente';
  end if;

  -- Deux envois simultanés du même numéro passent l'un après l'autre, sinon la limite se contourne.
  perform pg_advisory_xact_lock(hashtext(v_telephone));
  if (
    select count(*) from public.demandes
    where telephone = v_telephone and creee_le > now() - interval '1 day'
  ) >= 5 then
    raise exception 'trop_de_demandes';
  end if;

  insert into public.compteurs_demandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;

  v_code := 'HH-' || v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0');

  insert into public.demandes
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max)
  values
    (v_code, v_appareil.id, trim(p_zone), v_telephone, trim(coalesce(p_detail, '')), p_photo,
     v_appareil.estimation_min, v_appareil.estimation_max);

  return v_code;
end;
$$;

revoke all on function public.creer_demande from public;
grant execute on function public.creer_demande to anon, authenticated;
