-- Extension de la plateforme Hud Hud Business Services :
-- suivi des dossiers, avis clients, catalogue/commandes boutique et candidatures prestataires.
-- À exécuter une seule fois après 0001_demandes.sql dans Supabase (SQL Editor).
-- Même principe de sécurité : aucune table lue/écrite directement par anon ; tout passe par RPC.

-- ---------- 0. Codes de suivi impossibles à deviner ----------

-- consulter_dossier() est publique : sans cette partie aléatoire, il suffirait d'essayer
-- 0001, 0002… pour lire les dossiers des autres. 32 caractères, sans I, O, 0 ni 1.
create function public.suffixe_aleatoire() returns text
language sql volatile
set search_path = ''
as $$
  select string_agg(
    substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(t.octets, i) & 31) + 1, 1), '' order by i)
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as octets) t,
    generate_series(0, 5) i;
$$;

revoke all on function public.suffixe_aleatoire from public, anon, authenticated;

update public.demandes set code = code || '-' || public.suffixe_aleatoire()
where code ~ '^HH-\d{4}-\d+$';

-- Identique à 0001_demandes.sql, sauf la fin du code.
create or replace function public.creer_demande(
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

  v_code := 'HH-' || v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0')
    || '-' || public.suffixe_aleatoire();

  insert into public.demandes
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max)
  values
    (v_code, v_appareil.id, trim(p_zone), v_telephone, trim(coalesce(p_detail, '')), p_photo,
     v_appareil.estimation_min, v_appareil.estimation_max);

  return v_code;
end;
$$;

-- ---------- 1. Suivi & avis ----------

alter table public.demandes
  add column if not exists montant_confirme integer check (montant_confirme is null or montant_confirme >= 0),
  add column if not exists creneau text;

create table public.suivi_evenements (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  etape smallint not null check (etape between 1 and 4),
  texte text not null check (char_length(texte) between 1 and 600),
  cree_le timestamptz not null default now()
);

create index suivi_evenements_demande_idx on public.suivi_evenements (demande_id, cree_le);

create table public.avis_demandes (
  demande_id uuid primary key references public.demandes (id) on delete cascade,
  note smallint not null check (note between 1 and 5),
  commentaire text not null default '' check (char_length(commentaire) <= 500),
  cree_le timestamptz not null default now()
);

alter table public.suivi_evenements enable row level security;
alter table public.avis_demandes enable row level security;
revoke all on public.suivi_evenements, public.avis_demandes from anon, authenticated;

-- Lecture publique sans données personnelles (le numéro de téléphone n'est jamais exposé).
create function public.consulter_dossier(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_d public.demandes;
  v_a public.appareils;
  v_events jsonb;
  v_note smallint;
begin
  if v_code = '' then
    return null;
  end if;

  select * into v_d from public.demandes where code = v_code;
  if not found then
    return null;
  end if;

  select * into v_a from public.appareils where id = v_d.appareil_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(e.cree_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
        'etape', e.etape,
        'texte', e.texte
      ) order by e.cree_le asc
    ),
    jsonb_build_array(
      jsonb_build_object(
        'date', to_char(v_d.creee_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
        'etape', 1,
        'texte', 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.'
      )
    )
  ) into v_events
  from public.suivi_evenements e
  where e.demande_id = v_d.id;

  select note into v_note from public.avis_demandes where demande_id = v_d.id;

  return jsonb_build_object(
    'code', v_d.code,
    'statut', v_d.statut,
    'zone', v_d.zone,
    'creneau', coalesce(v_d.creneau, 'Créneau à confirmer'),
    'service', v_a.service,
    'appareil', v_a.nom,
    'estimation_min', v_d.estimation_min,
    'estimation_max', v_d.estimation_max,
    'montant_confirme', v_d.montant_confirme,
    'creee_le', v_d.creee_le,
    'journal', v_events,
    'note', v_note
  );
end;
$$;

revoke all on function public.consulter_dossier from public;
grant execute on function public.consulter_dossier to anon, authenticated;

create function public.noter_dossier(p_code text, p_note integer, p_commentaire text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
begin
  if p_note is null or p_note < 1 or p_note > 5 then
    raise exception 'note_invalide';
  end if;

  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;

  if v_d.statut <> 'terminee' then
    raise exception 'dossier_non_termine';
  end if;

  insert into public.avis_demandes (demande_id, note, commentaire)
  values (v_d.id, p_note, trim(coalesce(p_commentaire, '')))
  on conflict (demande_id) do update
    set note = excluded.note,
        commentaire = excluded.commentaire,
        cree_le = now();
end;
$$;

revoke all on function public.noter_dossier from public;
grant execute on function public.noter_dossier to anon, authenticated;

-- ---------- 2. Boutique & commandes ----------

create table public.produits (
  id text primary key,
  nom text not null,
  etat text not null check (etat in ('Neuf', 'Reconditionné')),
  prix integer not null check (prix >= 0),
  stock integer not null default 0 check (stock >= 0),
  garantie text not null,
  actif boolean not null default true
);

-- Mêmes valeurs que src/donnees/produits.ts.
insert into public.produits (id, nom, etat, prix, stock, garantie) values
  ('dell-latitude-7420', 'Dell Latitude 7420 Reconditionné', 'Reconditionné', 265000, 7, '6 mois Hud Hud'),
  ('kit-videosurveillance', 'Kit Vidéosurveillance IP 4 Caméras', 'Neuf', 185000, 5, '12 mois constructeur'),
  ('hp-elitebook-840', 'HP EliteBook 840 G8 Reconditionné', 'Reconditionné', 240000, 4, '6 mois Hud Hud'),
  ('routeur-wifi-6', 'Routeur Wi-Fi 6 Entreprise AX3000', 'Neuf', 68000, 12, '12 mois'),
  ('onduleur-1200va', 'Onduleur interactif 1200VA', 'Neuf', 75000, 9, '12 mois'),
  ('ssd-nvme-512', 'Forfait SSD NVMe 512 Go + pose', 'Neuf', 42000, 15, '12 mois');

create table public.compteurs_commandes (
  annee integer primary key,
  dernier integer not null
);

create table public.commandes (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  facture text not null unique,
  recu text not null unique,
  nom_client text not null check (char_length(nom_client) between 1 and 120),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  mode_reception text not null check (mode_reception in ('domicile', 'retrait', 'installation')),
  zone text not null check (char_length(zone) between 1 and 80),
  adresse text not null default '' check (char_length(adresse) <= 250),
  creneau text not null check (char_length(creneau) between 1 and 80),
  note text not null default '' check (char_length(note) <= 500),
  moyen_paiement text not null check (moyen_paiement in ('Orange Money', 'Wave', 'remise')),
  frais_livraison integer not null default 0 check (frais_livraison >= 0),
  total_ttc integer not null check (total_ttc >= 0),
  statut text not null default 'preparation'
    check (statut in ('preparation', 'livraison', 'livree', 'annulee')),
  creee_le timestamptz not null default now()
);

create table public.lignes_commande (
  id uuid primary key default gen_random_uuid(),
  commande_id uuid not null references public.commandes (id) on delete cascade,
  produit_id text not null references public.produits (id),
  nom_produit text not null,
  prix_unitaire integer not null check (prix_unitaire >= 0),
  quantite integer not null check (quantite >= 1)
);

create index commandes_telephone_idx on public.commandes (telephone, creee_le);

alter table public.produits enable row level security;
alter table public.compteurs_commandes enable row level security;
alter table public.commandes enable row level security;
alter table public.lignes_commande enable row level security;

revoke all on public.produits, public.compteurs_commandes, public.commandes, public.lignes_commande
  from anon, authenticated;

-- Les prix et stocks sont vérifiés exclusivement côté base (jamais depuis le client).
create function public.creer_commande(
  p_nom text,
  p_telephone text,
  p_mode text,
  p_zone text,
  p_adresse text,
  p_creneau text,
  p_note text,
  p_moyen text,
  p_articles jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_telephone text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
  v_numero integer;
  v_suffixe text;
  v_commande_id uuid;
  v_frais integer := case when p_mode = 'domicile' then 2500 else 0 end;
  v_sous_total integer := 0;
  v_item jsonb;
  v_prod public.produits;
  v_qte integer;
begin
  if jsonb_typeof(p_articles) <> 'array' or jsonb_array_length(p_articles) = 0 then
    raise exception 'panier_vide';
  end if;

  perform pg_advisory_xact_lock(hashtext('cmd:' || v_telephone));
  if (
    select count(*) from public.commandes
    where telephone = v_telephone and creee_le > now() - interval '1 day'
  ) >= 10 then
    raise exception 'trop_de_commandes';
  end if;

  for v_item in select * from jsonb_array_elements(p_articles) loop
    v_qte := coalesce((v_item->>'qte')::integer, 0);
    if v_qte < 1 or v_qte > 50 then
      raise exception 'quantite_invalide';
    end if;

    select * into v_prod from public.produits where id = v_item->>'id' and actif = true for update;
    if not found then
      raise exception 'produit_inconnu';
    end if;
    if v_prod.stock < v_qte then
      raise exception 'stock_insuffisant';
    end if;

    v_sous_total := v_sous_total + (v_prod.prix * v_qte);
  end loop;

  insert into public.compteurs_commandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;

  v_suffixe := v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0');

  insert into public.commandes (
    numero, facture, recu, nom_client, telephone, mode_reception, zone, adresse,
    creneau, note, moyen_paiement, frais_livraison, total_ttc
  ) values (
    'HH-CMD-' || v_suffixe,
    'FAC-' || v_suffixe,
    'RC-' || v_suffixe,
    trim(p_nom),
    v_telephone,
    p_mode,
    trim(p_zone),
    trim(coalesce(p_adresse, '')),
    trim(p_creneau),
    trim(coalesce(p_note, '')),
    p_moyen,
    v_frais,
    v_sous_total + v_frais
  ) returning id into v_commande_id;

  for v_item in select * from jsonb_array_elements(p_articles) loop
    v_qte := (v_item->>'qte')::integer;
    select * into v_prod from public.produits where id = v_item->>'id';

    insert into public.lignes_commande (commande_id, produit_id, nom_produit, prix_unitaire, quantite)
    values (v_commande_id, v_prod.id, v_prod.nom, v_prod.prix, v_qte);

    update public.produits set stock = stock - v_qte where id = v_prod.id;
  end loop;

  return jsonb_build_object(
    'numero', 'HH-CMD-' || v_suffixe,
    'facture', 'FAC-' || v_suffixe,
    'recu', 'RC-' || v_suffixe,
    'total_ttc', v_sous_total + v_frais
  );
end;
$$;

revoke all on function public.creer_commande from public;
grant execute on function public.creer_commande to anon, authenticated;

-- ---------- 3. Candidatures prestataires ----------

create table public.candidatures_prestataires (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 2 and 120),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  experience text not null check (char_length(experience) between 1 and 80),
  specialites text[] not null check (array_length(specialites, 1) >= 1),
  zones text[] not null check (array_length(zones, 1) >= 1),
  presentation text not null default '' check (char_length(presentation) <= 1000),
  statut text not null default 'recue' check (statut in ('recue', 'en_etude', 'acceptee', 'refusee')),
  creee_le timestamptz not null default now()
);

create index candidatures_telephone_idx on public.candidatures_prestataires (telephone, creee_le);

alter table public.candidatures_prestataires enable row level security;
revoke all on public.candidatures_prestataires from anon, authenticated;

create function public.deposer_candidature(
  p_nom text,
  p_telephone text,
  p_experience text,
  p_specialites text[],
  p_zones text[],
  p_presentation text default ''
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_telephone text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('cand:' || v_telephone));
  if (
    select count(*) from public.candidatures_prestataires
    where telephone = v_telephone and creee_le > now() - interval '1 day'
  ) >= 3 then
    raise exception 'trop_de_candidatures';
  end if;

  insert into public.candidatures_prestataires (
    nom, telephone, experience, specialites, zones, presentation
  ) values (
    trim(p_nom), v_telephone, trim(p_experience), p_specialites, p_zones, trim(coalesce(p_presentation, ''))
  ) returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.deposer_candidature from public;
grant execute on function public.deposer_candidature to anon, authenticated;
