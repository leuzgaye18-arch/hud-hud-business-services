-- 0038 : organisations clientes et adresses (espace client, maquette « Phase 3 · Organisations et adresses »).
-- À exécuter une seule fois après 0037_devis_six_etats.sql.
--
-- Version simple choisie par Hud Hud : une personne responsable par organisation, pas de collègues.
-- Le client déclare s'il est particulier ou entreprise, ses organisations et ses adresses.
-- Les adresses préremplissent ses demandes et ses commandes ; l'équipe les voit dans la fiche client.
-- La facture mensuelle (0030) est reliée à l'organisation : son nom vient de ce que le client a saisi
-- et suit ses changements.

-- ============================================================================
-- 1. Tables
-- ============================================================================

alter table public.profils
  add column if not exists type_client text not null default 'particulier'
    check (type_client in ('particulier', 'entreprise'));

create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  responsable uuid not null references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 2 and 120),
  activite text not null default '' check (char_length(activite) <= 80),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists organisations_responsable_idx on public.organisations (responsable);
alter table public.organisations enable row level security;
revoke all on public.organisations from anon, authenticated;

create table if not exists public.adresses_clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete set null,
  libelle text not null check (char_length(libelle) between 2 and 60),
  zone text not null check (char_length(zone) between 1 and 80),
  repere text not null default '' check (char_length(repere) <= 200),
  principale boolean not null default false,
  cree_le timestamptz not null default now()
);
create index if not exists adresses_clients_user_idx on public.adresses_clients (user_id);
create unique index if not exists adresses_clients_principale_idx on public.adresses_clients (user_id) where principale;
alter table public.adresses_clients enable row level security;
revoke all on public.adresses_clients from anon, authenticated;

-- Facture mensuelle : l'organisation dont elle porte le nom.
alter table public.clients_mensuels
  add column if not exists organisation_id uuid references public.organisations (id) on delete set null;

-- Le client renomme son organisation : la facture mensuelle prend le nouveau nom.
create or replace function public.organisations_suivre_nom() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.nom is distinct from old.nom then
    update public.clients_mensuels set entreprise = new.nom where organisation_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists organisations_suivre_nom on public.organisations;
create trigger organisations_suivre_nom after update of nom on public.organisations
  for each row execute function public.organisations_suivre_nom();

-- ============================================================================
-- 2. Espace client
-- ============================================================================

-- Profil de la personne connectée, ou erreur.
create or replace function public.profil_connecte() returns public.profils
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p public.profils;
begin
  if (select auth.uid()) is null then
    raise exception 'connexion_requise';
  end if;
  select * into v_p from public.profils where user_id = (select auth.uid());
  if not found then
    raise exception 'profil_requis';
  end if;
  return v_p;
end;
$$;
revoke all on function public.profil_connecte() from public, anon, authenticated;

create or replace function public.mes_organisations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
begin
  return jsonb_build_object(
    'type_client', v_p.type_client,
    'organisations', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'activite', o.activite,
        'facture_mensuelle', exists (select 1 from public.clients_mensuels m where m.organisation_id = o.id and m.actif))
        order by o.cree_le)
      from public.organisations o where o.responsable = v_p.user_id), '[]'),
    'adresses', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle, 'zone', a.zone, 'repere', a.repere,
        'organisation', a.organisation_id, 'principale', a.principale)
        order by a.principale desc, a.cree_le)
      from public.adresses_clients a where a.user_id = v_p.user_id), '[]'));
end;
$$;

create or replace function public.enregistrer_type_client(p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
begin
  if p_type not in ('particulier', 'entreprise') then
    raise exception 'saisie_invalide';
  end if;
  update public.profils set type_client = p_type, maj_le = now() where user_id = v_p.user_id;
end;
$$;

-- Ajoute (p_id nul) ou modifie une de ses organisations ; 5 au plus.
create or replace function public.enregistrer_organisation(p_id uuid, p_nom text, p_activite text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
  v_nom text := btrim(coalesce(p_nom, ''));
  v_activite text := btrim(coalesce(p_activite, ''));
  v_id uuid;
begin
  if char_length(v_nom) not between 2 and 120 then
    raise exception 'nom_organisation';
  end if;
  if char_length(v_activite) > 80 then
    raise exception 'saisie_invalide';
  end if;
  if p_id is null then
    if (select count(*) from public.organisations where responsable = v_p.user_id) >= 5 then
      raise exception 'trop_d_organisations';
    end if;
    insert into public.organisations (responsable, nom, activite) values (v_p.user_id, v_nom, v_activite)
    returning id into v_id;
    -- Une organisation déclarée : le compte devient un compte entreprise.
    update public.profils set type_client = 'entreprise', maj_le = now() where user_id = v_p.user_id;
  else
    update public.organisations set nom = v_nom, activite = v_activite, maj_le = now()
    where id = p_id and responsable = v_p.user_id
    returning id into v_id;
    if v_id is null then
      raise exception 'organisation_introuvable';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.supprimer_organisation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
begin
  delete from public.organisations where id = p_id and responsable = v_p.user_id;
  if not found then
    raise exception 'organisation_introuvable';
  end if;
end;
$$;

-- Ajoute (p_id nul) ou modifie une de ses adresses ; 10 au plus. La première devient l'adresse principale.
create or replace function public.enregistrer_adresse(p_id uuid, p_libelle text, p_zone text, p_repere text,
  p_organisation uuid, p_principale boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
  v_libelle text := btrim(coalesce(p_libelle, ''));
  v_zone text := btrim(coalesce(p_zone, ''));
  v_repere text := btrim(coalesce(p_repere, ''));
  v_principale boolean := coalesce(p_principale, false);
  v_id uuid;
begin
  if char_length(v_libelle) not between 2 and 60 then
    raise exception 'libelle_adresse';
  end if;
  if char_length(v_zone) not between 1 and 80 then
    raise exception 'zone_requise';
  end if;
  if char_length(v_repere) > 200 then
    raise exception 'saisie_invalide';
  end if;
  if p_organisation is not null
    and not exists (select 1 from public.organisations where id = p_organisation and responsable = v_p.user_id) then
    raise exception 'organisation_introuvable';
  end if;
  if p_id is null then
    if (select count(*) from public.adresses_clients where user_id = v_p.user_id) >= 10 then
      raise exception 'trop_d_adresses';
    end if;
    if not exists (select 1 from public.adresses_clients where user_id = v_p.user_id) then
      v_principale := true;
    end if;
  elsif not exists (select 1 from public.adresses_clients where id = p_id and user_id = v_p.user_id) then
    raise exception 'adresse_introuvable';
  end if;
  if v_principale then
    update public.adresses_clients set principale = false
    where user_id = v_p.user_id and principale and id is distinct from p_id;
  end if;
  if p_id is null then
    insert into public.adresses_clients (user_id, organisation_id, libelle, zone, repere, principale)
    values (v_p.user_id, p_organisation, v_libelle, v_zone, v_repere, v_principale)
    returning id into v_id;
  else
    update public.adresses_clients
    set organisation_id = p_organisation, libelle = v_libelle, zone = v_zone, repere = v_repere,
        -- L'adresse principale le reste tant qu'une autre ne la remplace pas.
        principale = principale or v_principale
    where id = p_id
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.supprimer_adresse(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
  v_etait boolean;
begin
  delete from public.adresses_clients where id = p_id and user_id = v_p.user_id returning principale into v_etait;
  if v_etait is null then
    raise exception 'adresse_introuvable';
  end if;
  -- L'adresse principale supprimée : la plus ancienne qui reste prend sa place.
  if v_etait then
    update public.adresses_clients set principale = true
    where id = (select id from public.adresses_clients where user_id = v_p.user_id order by cree_le limit 1);
  end if;
end;
$$;

revoke all on function public.mes_organisations(), public.enregistrer_type_client(text),
  public.enregistrer_organisation(uuid, text, text), public.supprimer_organisation(uuid),
  public.enregistrer_adresse(uuid, text, text, text, uuid, boolean), public.supprimer_adresse(uuid)
  from public, anon, authenticated;
grant execute on function public.mes_organisations(), public.enregistrer_type_client(text),
  public.enregistrer_organisation(uuid, text, text), public.supprimer_organisation(uuid),
  public.enregistrer_adresse(uuid, text, text, text, uuid, boolean), public.supprimer_adresse(uuid)
  to authenticated;

-- ============================================================================
-- 3. Administration
-- ============================================================================

-- Facture mensuelle : relie la ligne à l'organisation du client qui porte ce nom.
alter function public.admin_client_mensuel(text, text, boolean) rename to admin_client_mensuel_v37;
revoke all on function public.admin_client_mensuel_v37(text, text, boolean) from public, anon, authenticated;

create function public.admin_client_mensuel(p_telephone text, p_entreprise text, p_actif boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_tel text := public.numero_senegal(p_telephone);
begin
  perform public.admin_client_mensuel_v37(p_telephone, p_entreprise, p_actif);
  update public.clients_mensuels m
  set organisation_id = (
    select o.id from public.organisations o
    join public.profils p on p.user_id = o.responsable
    where p.telephone = v_tel and lower(o.nom) = lower(m.entreprise)
    order by o.cree_le limit 1)
  where m.telephone = v_tel;
end;
$$;
revoke all on function public.admin_client_mensuel(text, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_client_mensuel(text, text, boolean) to authenticated;

-- Données de l'administration : comptes clients qui ont déclaré une organisation, des adresses
-- ou le type entreprise (lus dans la fiche client, par numéro).
alter function public.admin_donnees() rename to admin_donnees_v37;
revoke all on function public.admin_donnees_v37() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v37();
begin
  return v_r || jsonb_build_object(
    'comptes_clients', coalesce((
      select jsonb_agg(jsonb_build_object(
        'telephone', p.telephone, 'nom', p.nom, 'type_client', p.type_client,
        'organisations', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'activite', o.activite) order by o.cree_le)
          from public.organisations o where o.responsable = p.user_id), '[]'),
        'adresses', coalesce((
          select jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle, 'zone', a.zone, 'repere', a.repere,
            'organisation', a.organisation_id, 'principale', a.principale) order by a.principale desc, a.cree_le)
          from public.adresses_clients a where a.user_id = p.user_id), '[]')))
      from public.profils p
      where p.role = 'client'
        and (p.type_client = 'entreprise'
          or exists (select 1 from public.organisations o where o.responsable = p.user_id)
          or exists (select 1 from public.adresses_clients a where a.user_id = p.user_id))), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
