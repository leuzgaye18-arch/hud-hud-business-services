-- Migration 0042 : droits de l'équipe et du technicien (audit V2, lot D).
--  1. Prix du catalogue (matériels de la boutique, services du site) : la secrétaire propose, le gérant valide.
--  2. Techniciens : le gérant seul accepte, refuse, retire ou relie un compte ; la secrétaire prépare (avis et note).
--  3. Technicien : il voit sa part, jamais le prix payé par le client ni l'estimation.

-- ---------- 1. Propositions de prix ----------
create table if not exists public.propositions_prix (
  id uuid primary key default gen_random_uuid(),
  genre text not null check (genre in ('produit', 'service')),
  cible text,                       -- id du produit ou du service (vide pour un service pas encore créé)
  nom text not null,
  ancien integer,                   -- null : nouveau produit ou nouveau service
  nouveau integer not null check (nouveau between 0 and 100000000),
  donnees jsonb,                    -- nouveau service : sa fiche complète
  activer boolean not null default false, -- nouveau produit : le mettre en vente une fois le prix validé
  propose_par text not null,
  propose_le timestamptz not null default now(),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'acceptee', 'refusee')),
  decide_par text,
  decide_le timestamptz,
  motif text not null default ''
);
alter table public.propositions_prix enable row level security;
revoke all on public.propositions_prix from public, anon, authenticated;
create unique index if not exists propositions_prix_une_en_attente
  on public.propositions_prix (genre, cible) where statut = 'en_attente' and cible is not null;

create or replace function public.est_secretaire() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_administrateur() and public.mon_role_admin() is not distinct from 'secretaire';
$$;
revoke all on function public.est_secretaire() from public, anon, authenticated;

-- Une seule proposition en attente par produit ou service : la nouvelle remplace l'ancienne.
create or replace function public.proposer_prix(p_genre text, p_cible text, p_nom text, p_ancien integer, p_nouveau integer,
  p_donnees jsonb default null, p_activer boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  update public.propositions_prix set statut = 'refusee', decide_par = v_nom, decide_le = now(), motif = 'Remplacée par une nouvelle proposition'
  where genre = p_genre and cible = p_cible and statut = 'en_attente';
  insert into public.propositions_prix (genre, cible, nom, ancien, nouveau, donnees, activer, propose_par)
  values (p_genre, p_cible, p_nom, p_ancien, p_nouveau, p_donnees, coalesce(p_activer, false), v_nom);
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'PRIX PROPOSÉ', p_nom, case when p_ancien is null then 'Prix proposé : ' else 'Prix proposé : ' || p_ancien || ' → ' end
      || p_nouveau || ' FCFA, à valider par le gérant.');
end;
$$;
revoke all on function public.proposer_prix(text, text, text, integer, integer, jsonb, boolean) from public, anon, authenticated;

-- Garde-fous dans la table : la secrétaire ne change jamais un prix elle-même.
create or replace function public.produits_prix_gerant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_secretaire() then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.prix is distinct from old.prix then
    raise exception 'reserve_gerant';
  end if;
  -- Nouveau produit, ou produit dont le prix attend le gérant : pas en vente.
  if new.actif and (tg_op = 'INSERT' or exists (
    select 1 from public.propositions_prix
    where genre = 'produit' and cible = new.id and statut = 'en_attente' and ancien is null)) then
    raise exception 'prix_a_valider';
  end if;
  return new;
end;
$$;
drop trigger if exists produits_prix_gerant on public.produits;
create trigger produits_prix_gerant before insert or update on public.produits
  for each row execute function public.produits_prix_gerant();

create or replace function public.services_prix_gerant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.est_secretaire() and (tg_op = 'INSERT' or new.tarif is distinct from old.tarif) then
    raise exception 'reserve_gerant';
  end if;
  return new;
end;
$$;
drop trigger if exists services_prix_gerant on public.services_site;
create trigger services_prix_gerant before insert or update on public.services_site
  for each row execute function public.services_prix_gerant();

-- Matériels : la secrétaire enregistre la fiche, son nouveau prix devient une proposition.
alter function public.admin_enregistrer_produit(text, text, text, text, text, integer, integer, text, text, text, text, jsonb, text[], boolean, text)
  rename to admin_enregistrer_produit_v41;
revoke all on function public.admin_enregistrer_produit_v41(text, text, text, text, text, integer, integer, text, text, text, text, jsonb, text[], boolean, text)
  from public, anon, authenticated;

create function public.admin_enregistrer_produit(
  p_id text, p_nom text, p_nom_court text, p_sous_rubrique text, p_etat text, p_prix integer, p_stock integer,
  p_garantie text, p_detail text, p_detail_court text, p_qualite text, p_caracteristiques jsonb, p_photos text[],
  p_actif boolean, p_description text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.produits;
  v_id text;
begin
  perform public.exiger_administrateur();
  if not public.est_secretaire() then
    return public.admin_enregistrer_produit_v41(p_id, p_nom, p_nom_court, p_sous_rubrique, p_etat, p_prix, p_stock, p_garantie,
      p_detail, p_detail_court, p_qualite, p_caracteristiques, p_photos, p_actif, p_description);
  end if;
  if p_id is null then
    -- Nouveau matériel : créé hors vente, avec le prix proposé, en attendant le gérant.
    v_id := public.admin_enregistrer_produit_v41(null, p_nom, p_nom_court, p_sous_rubrique, p_etat, p_prix, p_stock, p_garantie,
      p_detail, p_detail_court, p_qualite, p_caracteristiques, p_photos, false, p_description);
    perform public.proposer_prix('produit', v_id, trim(p_nom), null, p_prix, null, p_actif);
    return v_id;
  end if;
  select * into v_ancien from public.produits where id = p_id;
  if not found then
    raise exception 'produit_introuvable';
  end if;
  v_id := public.admin_enregistrer_produit_v41(p_id, p_nom, p_nom_court, p_sous_rubrique, p_etat, v_ancien.prix, p_stock, p_garantie,
    p_detail, p_detail_court, p_qualite, p_caracteristiques, p_photos, p_actif, p_description);
  if p_prix is distinct from v_ancien.prix then
    perform public.proposer_prix('produit', p_id, trim(p_nom), v_ancien.prix, p_prix);
  end if;
  return v_id;
end;
$$;
revoke all on function public.admin_enregistrer_produit(text, text, text, text, text, integer, integer, text, text, text, text, jsonb, text[], boolean, text)
  from public, anon;
grant execute on function public.admin_enregistrer_produit(text, text, text, text, text, integer, integer, text, text, text, text, jsonb, text[], boolean, text)
  to authenticated;

-- Services du site : même règle ; un nouveau service attend le gérant avant d'apparaître.
alter function public.admin_enregistrer_service(uuid, jsonb) rename to admin_enregistrer_service_v41;
revoke all on function public.admin_enregistrer_service_v41(uuid, jsonb) from public, anon, authenticated;

create function public.admin_enregistrer_service(p_id uuid, p_service jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ancien public.services_site;
  v_tarif integer := (p_service->>'tarif')::integer;
begin
  perform public.exiger_administrateur();
  if not public.est_secretaire() then
    perform public.admin_enregistrer_service_v41(p_id, p_service);
    return;
  end if;
  if p_id is null then
    if exists (select 1 from public.services_site where lower(nom) = lower(trim(p_service->>'nom'))) then
      raise exception 'service_existe';
    end if;
    perform public.proposer_prix('service', null, trim(p_service->>'nom'), null, v_tarif, p_service);
    return;
  end if;
  select * into v_ancien from public.services_site where id = p_id;
  if not found then
    raise exception 'service_introuvable';
  end if;
  perform public.admin_enregistrer_service_v41(p_id, p_service || jsonb_build_object('tarif', v_ancien.tarif));
  if v_tarif is distinct from v_ancien.tarif then
    perform public.proposer_prix('service', p_id::text, trim(p_service->>'nom'), v_ancien.tarif, v_tarif);
  end if;
end;
$$;
revoke all on function public.admin_enregistrer_service(uuid, jsonb) from public, anon;
grant execute on function public.admin_enregistrer_service(uuid, jsonb) to authenticated;

-- Le gérant accepte ou refuse une proposition.
create function public.admin_decider_prix(p_id uuid, p_accepter boolean, p_motif text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_p public.propositions_prix;
begin
  select * into v_p from public.propositions_prix where id = p_id for update;
  if not found then
    raise exception 'proposition_introuvable';
  end if;
  if v_p.statut <> 'en_attente' then
    raise exception 'deja_decidee';
  end if;
  if p_accepter then
    if v_p.genre = 'produit' then
      update public.produits set prix = v_p.nouveau, actif = case when v_p.ancien is null then v_p.activer else actif end
      where id = v_p.cible;
      if not found then
        raise exception 'produit_introuvable';
      end if;
    elsif v_p.cible is null then
      perform public.admin_enregistrer_service_v41(null, v_p.donnees);
    else
      update public.services_site set tarif = v_p.nouveau where id = v_p.cible::uuid;
      if not found then
        raise exception 'service_introuvable';
      end if;
    end if;
  end if;
  update public.propositions_prix set statut = case when p_accepter then 'acceptee' else 'refusee' end,
    decide_par = v_nom, decide_le = now(), motif = coalesce(trim(p_motif), '')
  where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, case when p_accepter then 'PRIX VALIDÉ' else 'PRIX REFUSÉ' end, v_p.nom,
     v_p.nouveau || ' FCFA proposé par ' || v_p.propose_par || coalesce(nullif(' : ' || trim(p_motif), ' : '), '') || '.');
end;
$$;
revoke all on function public.admin_decider_prix(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decider_prix(uuid, boolean, text) to authenticated;

-- ---------- 2. Techniciens : le gérant décide, la secrétaire prépare ----------
alter table public.candidatures_prestataires
  add column if not exists avis_equipe text check (avis_equipe is null or avis_equipe in ('favorable', 'a_revoir', 'defavorable')),
  add column if not exists note_equipe text not null default '' check (char_length(note_equipe) <= 500),
  add column if not exists note_equipe_par text,
  add column if not exists note_equipe_le timestamptz;

alter function public.admin_decider_prestataire(uuid, text, text) rename to admin_decider_prestataire_v41;
revoke all on function public.admin_decider_prestataire_v41(uuid, text, text) from public, anon, authenticated;
create function public.admin_decider_prestataire(p_id uuid, p_statut text, p_motif text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_decider_prestataire_v41(p_id, p_statut, p_motif);
end;
$$;
revoke all on function public.admin_decider_prestataire(uuid, text, text) from public, anon;
grant execute on function public.admin_decider_prestataire(uuid, text, text) to authenticated;

alter function public.admin_supprimer_prestataire(uuid) rename to admin_supprimer_prestataire_v41;
revoke all on function public.admin_supprimer_prestataire_v41(uuid) from public, anon, authenticated;
create function public.admin_supprimer_prestataire(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_supprimer_prestataire_v41(p_id);
end;
$$;
revoke all on function public.admin_supprimer_prestataire(uuid) from public, anon;
grant execute on function public.admin_supprimer_prestataire(uuid) to authenticated;

alter function public.admin_autoriser_compte(uuid, uuid) rename to admin_autoriser_compte_v41;
revoke all on function public.admin_autoriser_compte_v41(uuid, uuid) from public, anon, authenticated;
create function public.admin_autoriser_compte(p_compte uuid, p_prestataire uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_autoriser_compte_v41(p_compte, p_prestataire);
end;
$$;
revoke all on function public.admin_autoriser_compte(uuid, uuid) from public, anon;
grant execute on function public.admin_autoriser_compte(uuid, uuid) to authenticated;

-- Avis de l'équipe sur une candidature (gérant ou secrétaire).
create function public.admin_preparer_candidature(p_id uuid, p_avis text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_c public.candidatures_prestataires;
begin
  if p_avis is not null and p_avis not in ('favorable', 'a_revoir', 'defavorable') then
    raise exception 'avis_invalide';
  end if;
  update public.candidatures_prestataires set avis_equipe = p_avis, note_equipe = coalesce(trim(p_note), ''),
    note_equipe_par = v_nom, note_equipe_le = now()
  where id = p_id returning * into v_c;
  if not found then
    raise exception 'prestataire_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'CANDIDATURE PRÉPARÉE', v_c.nom,
     case p_avis when 'favorable' then 'Avis favorable' when 'a_revoir' then 'À revoir' when 'defavorable' then 'Avis défavorable'
       else 'Sans avis' end || coalesce(nullif(' : ' || trim(p_note), ' : '), '') || '.');
end;
$$;
revoke all on function public.admin_preparer_candidature(uuid, text, text) from public, anon;
grant execute on function public.admin_preparer_candidature(uuid, text, text) to authenticated;

-- L'équipe voit les propositions de prix (toutes celles en attente, et les 30 dernières décisions).
alter function public.admin_donnees() rename to admin_donnees_v41;
revoke all on function public.admin_donnees_v41() from public, anon, authenticated;
create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v41();
begin
  return v_r || jsonb_build_object('propositions_prix', coalesce((
    select jsonb_agg(to_jsonb(p) - 'donnees' || jsonb_build_object('fiche', p.donnees) order by p.propose_le desc)
    from (
      select * from public.propositions_prix where statut = 'en_attente'
      union all
      (select * from public.propositions_prix where statut <> 'en_attente' order by decide_le desc limit 30)
    ) p), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_donnees() from public, anon;
grant execute on function public.admin_donnees() to authenticated;

-- ---------- 3. Technicien : sa part, pas le prix du client ----------
alter function public.mes_missions() rename to mes_missions_v41;
revoke all on function public.mes_missions_v41() from public, anon, authenticated;
create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v41();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(
        (e - 'montant_confirme' - 'estimation_min' - 'estimation_max')
        || jsonb_build_object(
          'prix_confirme', d.montant_confirme is not null,
          'ma_part', case
            when d.part_prestataire is not null then d.part_prestataire
            when d.montant_confirme is not null and d.demande_origine is null
              then public.part_apres_pieces(d.id, d.montant_confirme, coalesce(d.part_taux, v_moi.part_pourcent, 70))
          end)
        order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      join public.demandes d on d.code = e->>'code'), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon;
grant execute on function public.mes_missions() to authenticated;
