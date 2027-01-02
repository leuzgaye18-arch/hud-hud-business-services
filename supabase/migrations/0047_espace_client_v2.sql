-- ============================================================================
-- 0047 · Espace client V2 : installations, validation des travaux, fil à trois
-- À exécuter une seule fois après 0046_espace_prestataire_externe.sql.
--
-- Choix de l'utilisateur (2027-01-01) :
--   * Parcours B (appareil déjà possédé) : le client demande l'installation depuis la fiche de son
--     équipement (infos et photo obligatoires). Hud Hud vérifie la compatibilité et répond avec un
--     motif écrit ; pas compatible : le dossier est clos et l'équipe peut proposer un article de la
--     boutique. Aucun technicien ne peut être sollicité ni affecté avant « compatible ».
--     Un appareil acheté chez Hud Hud (parcours A) n'a pas besoin de cette vérification.
--   * Fin des travaux : sur son suivi, le client confirme « Tout fonctionne » ou signale une réserve.
--     Sans réponse 7 jours après la fin, c'est validé. Une réserve alerte l'équipe, qui répond.
--   * Fil à trois : client + technicien + Hud Hud, proposé par le gérant pour une mission, accepté
--     par le client, fermé à la fin de la mission. Aucun numéro n'y circule.
--   * mon_espace est réécrite d'un seul tenant (type de dossier, devis, validation, documents).
-- Rien n'est supprimé.
-- ============================================================================

-- ============================================================================
-- 1. Colonnes du dossier
-- ============================================================================

alter table public.demandes
  -- Dossier d'installation (boutique 0041 ou appareil déjà possédé).
  add column if not exists installation boolean not null default false,
  add column if not exists compatibilite text
    check (compatibilite is null or compatibilite in ('a_verifier', 'compatible', 'incompatible')),
  add column if not exists compatibilite_motif text
    check (compatibilite_motif is null or char_length(compatibilite_motif) <= 500),
  add column if not exists compatibilite_par text,
  add column if not exists compatibilite_le timestamptz,
  add column if not exists produit_propose text references public.produits (id) on delete set null,
  -- Validation des travaux par le client.
  add column if not exists validation_client text
    check (validation_client is null or validation_client in ('confirmee', 'reserve')),
  add column if not exists validation_client_le timestamptz,
  add column if not exists reserve_texte text check (reserve_texte is null or char_length(reserve_texte) between 5 and 800),
  add column if not exists reserve_alerte_le timestamptz,
  add column if not exists reserve_reponse text check (reserve_reponse is null or char_length(reserve_reponse) between 3 and 800),
  add column if not exists reserve_reglee_le timestamptz,
  add column if not exists reserve_reglee_par text,
  -- Fil à trois.
  add column if not exists fil_propose_le timestamptz,
  add column if not exists fil_propose_par text,
  add column if not exists fil_client_reponse text check (fil_client_reponse is null or fil_client_reponse in ('accepte', 'refuse')),
  add column if not exists fil_client_le timestamptz,
  add column if not exists fil_ferme_le timestamptz;

-- Les installations créées par la boutique (0041) sont des installations.
update public.demandes set installation = true where commande_id is not null and not installation;

create or replace function public.demandes_installation_boutique() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.commande_id is not null then
    new.installation := true;
  end if;
  return new;
end;
$$;
revoke all on function public.demandes_installation_boutique() from public, anon, authenticated;
drop trigger if exists demandes_installation_boutique on public.demandes;
create trigger demandes_installation_boutique before insert on public.demandes
  for each row execute function public.demandes_installation_boutique();

-- Type du dossier vu par le client : installation, entretien ou intervention (panne, diagnostic, réparation).
create or replace function public.type_dossier(p_d public.demandes) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_d.installation or p_d.commande_id is not null then 'installation'
    when (select service from public.appareils where id = p_d.appareil_id) ~* 'installation' then 'installation'
    when (select service from public.appareils where id = p_d.appareil_id) ~* '(entretien|nettoyage|maintenance)' then 'entretien'
    else 'intervention' end;
$$;
revoke all on function public.type_dossier(public.demandes) from public, anon, authenticated;

-- Fin des travaux : point de départ des 7 jours de validation.
create or replace function public.fin_travaux(p_d public.demandes) returns timestamptz
language sql stable set search_path = '' as $$
  select case when p_d.statut = 'terminee' then coalesce(p_d.rapport_le, p_d.statut_le, p_d.creee_le) end;
$$;
revoke all on function public.fin_travaux(public.demandes) from public, anon, authenticated;

-- confirmee, reserve, auto (7 jours sans réponse), attente (le client peut répondre), null (pas terminé).
create or replace function public.validation_etat(p_d public.demandes) returns text
language sql stable set search_path = '' as $$
  select case
    when p_d.statut <> 'terminee' then null
    when p_d.validation_client is not null then p_d.validation_client
    when now() > public.fin_travaux(p_d) + interval '7 days' then 'auto'
    else 'attente' end;
$$;
revoke all on function public.validation_etat(public.demandes) from public, anon, authenticated;

-- aucun, propose, ouvert, refuse, ferme.
create or replace function public.fil_etat(p_d public.demandes) returns text
language sql stable set search_path = '' as $$
  select case
    when p_d.fil_propose_le is null then 'aucun'
    when p_d.fil_ferme_le is not null or p_d.statut not in ('affectee', 'diagnostic', 'en_cours', 'suspendue')
      or p_d.prestataire_id is null then 'ferme'
    when p_d.fil_client_reponse = 'refuse' then 'refuse'
    when p_d.fil_client_reponse = 'accepte' then 'ouvert'
    else 'propose' end;
$$;
revoke all on function public.fil_etat(public.demandes) from public, anon, authenticated;

-- ============================================================================
-- 2. Parcours B : installation d'un appareil déjà possédé (et d'un achat Hud Hud déjà livré)
-- ============================================================================

-- Catégorie du parc → type d'appareil du dossier (et donc métier du technicien).
create or replace function public.appareil_categorie(p_categorie text) returns text
language sql immutable set search_path = '' as $$
  select case p_categorie
    when 'informatique' then 'ordinateur-de-bureau'
    when 'telephone' then 'telephone-tablette'
    when 'reseau' then 'reseau-wifi'
    when 'securite' then 'camera'
    when 'domotique' then 'domotique-onduleur'
    when 'energie' then 'domotique-onduleur'
    when 'electromenager' then 'electromenager'
    else 'installation-materiel' end;
$$;
revoke all on function public.appareil_categorie(text) from public, anon, authenticated;

create or replace function public.demander_installation_equipement(
  p_equipement uuid, p_zone text, p_adresse text default '', p_creneau text default '', p_note text default ''
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_p public.profils;
  v_e public.equipements;
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_numero integer;
  v_code text;
  v_hudhud boolean;
  v_zone text := trim(coalesce(p_zone, ''));
  v_adresse text := trim(coalesce(p_adresse, ''));
  v_note text := trim(coalesce(p_note, ''));
  v_creneau text := trim(coalesce(p_creneau, ''));
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  select * into v_p from public.profils where user_id = v_uid;
  if v_p.telephone is null then
    raise exception 'profil_requis';
  end if;
  select * into v_e from public.equipements where id = p_equipement and compte_id = v_uid and statut <> 'archive';
  if not found then
    raise exception 'equipement_introuvable';
  end if;
  v_hudhud := v_e.origine = 'hudhud';
  -- Étapes du parcours B : infos techniques puis photo, avant la demande.
  if not v_hudhud and v_e.marque = '' and v_e.modele = '' then
    raise exception 'infos_requises';
  end if;
  if not v_hudhud and v_e.photo is null then
    raise exception 'photo_requise';
  end if;
  if char_length(v_zone) < 2 or char_length(v_zone) > 80 or char_length(v_adresse) > 300
    or char_length(v_note) > 500 or char_length(v_creneau) > 80 then
    raise exception 'champs_invalides';
  end if;
  if exists (select 1 from public.demandes where equipement_id = v_e.id and installation
    and statut not in ('terminee', 'annulee')) then
    raise exception 'installation_deja_demandee';
  end if;

  insert into public.compteurs_demandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;
  v_code := 'HH-' || v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0')
    || '-' || public.suffixe_aleatoire();

  insert into public.demandes
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max, mode, creneau,
     compte_id, equipement_id, installation, compatibilite)
  values
    (v_code, public.appareil_categorie(v_e.categorie), v_zone, v_p.telephone,
     left('Installation de : ' || v_e.nom
       || case when concat_ws(' ', nullif(v_e.marque, ''), nullif(v_e.modele, '')) <> ''
         then ' (' || concat_ws(' ', nullif(v_e.marque, ''), nullif(v_e.modele, '')) || ')' else '' end
       || case when v_hudhud then ', acheté chez Hud Hud' else ', déjà au client' end
       || case when v_adresse <> '' then E'\nAdresse : ' || v_adresse else '' end
       || case when v_note <> '' then E'\nNote du client : ' || v_note else '' end, 1000),
     'installation/' || v_code, 0, 0, 'sur_place', v_creneau, v_uid, v_e.id, true,
     case when v_hudhud then null else 'a_verifier' end);

  insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
  select id, 1, case when v_hudhud
      then 'Installation demandée pour ' || v_e.nom || '. Hud Hud vous appelle pour fixer le créneau et le tarif.'
      else 'Installation demandée pour ' || v_e.nom || '. Hud Hud vérifie d’abord que l’appareil peut être installé, '
        || 'à partir des informations et de la photo de votre parc.' end, clock_timestamp()
  from public.demandes where code = v_code;
  return v_code;
end;
$$;
revoke all on function public.demander_installation_equipement(uuid, text, text, text, text) from public, anon;
grant execute on function public.demander_installation_equipement(uuid, text, text, text, text) to authenticated;

-- Réponse de l'équipe (gérant ou secrétaire : ce n'est pas une question d'argent).
create or replace function public.admin_compatibilite(
  p_code text, p_compatible boolean, p_motif text default '', p_produit text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_motif text := trim(coalesce(p_motif, ''));
  v_produit public.produits;
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.compatibilite is distinct from 'a_verifier' or v_d.statut in ('terminee', 'annulee') then
    raise exception 'compatibilite_deja_donnee';
  end if;
  if (not p_compatible and char_length(v_motif) < 5) or char_length(v_motif) > 500 then
    raise exception 'motif_invalide';
  end if;
  if p_produit is not null and p_produit <> '' then
    if p_compatible then
      raise exception 'produit_inutile';
    end if;
    select * into v_produit from public.produits where id = p_produit and actif;
    if not found then
      raise exception 'produit_introuvable';
    end if;
  end if;

  update public.demandes set
    compatibilite = case when p_compatible then 'compatible' else 'incompatible' end,
    compatibilite_motif = nullif(v_motif, ''),
    compatibilite_par = v_nom,
    compatibilite_le = now(),
    produit_propose = v_produit.id,
    statut = case when p_compatible then statut else 'annulee' end
  where id = v_d.id;

  insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
  values (v_d.id, 1, left(case when p_compatible
      then 'Votre appareil peut être installé' || case when v_motif <> '' then ' : ' || v_motif else '.' end
        || ' Hud Hud recherche maintenant un technicien.'
      else 'Installation impossible : ' || v_motif
        || case when v_produit.id is not null then ' Hud Hud vous propose : ' || v_produit.nom || '.' else '' end end, 600),
    clock_timestamp());
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, case when p_compatible then 'COMPATIBLE' else 'PAS COMPATIBLE' end, v_d.code,
    left(coalesce(nullif(v_motif, ''), 'Sans motif') || case when v_produit.id is not null
      then ' · Article proposé : ' || v_produit.nom else '' end, 800));
end;
$$;
revoke all on function public.admin_compatibilite(text, boolean, text, text) from public, anon;
grant execute on function public.admin_compatibilite(text, boolean, text, text) to authenticated;

-- Dossiers en attente de vérification, pour le tableau de bord de l'équipe.
create or replace function public.admin_compatibilites() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', d.code, 'equipement_id', e.id, 'photo', e.photo, 'equipement', e.nom, 'marque', e.marque, 'modele', e.modele,
      'categorie', e.categorie, 'zone', d.zone, 'creee_le', d.creee_le) order by d.creee_le)
    from public.demandes d left join public.equipements e on e.id = d.equipement_id
    where d.compatibilite = 'a_verifier' and d.statut not in ('terminee', 'annulee')), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_compatibilites() from public, anon;
grant execute on function public.admin_compatibilites() to authenticated;

-- Aucun technicien sollicité ni affecté tant que la compatibilité n'est pas confirmée.
create or replace function public.demandes_bloquer_sans_compatibilite() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.compatibilite in ('a_verifier', 'incompatible') and (
    (new.prestataire_id is not null and new.prestataire_id is distinct from old.prestataire_id)
    or (new.statut in ('sollicite', 'affectee', 'diagnostic', 'en_cours') and new.statut is distinct from old.statut)) then
    raise exception 'compatibilite_a_verifier';
  end if;
  return new;
end;
$$;
revoke all on function public.demandes_bloquer_sans_compatibilite() from public, anon, authenticated;
drop trigger if exists demandes_bloquer_sans_compatibilite on public.demandes;
create trigger demandes_bloquer_sans_compatibilite before update of statut, prestataire_id on public.demandes
  for each row execute function public.demandes_bloquer_sans_compatibilite();

-- ============================================================================
-- 3. Validation des travaux par le client
-- ============================================================================

-- Depuis le suivi (le code du dossier suffit, comme pour le contact direct en 0045).
create or replace function public.valider_travaux(p_code text, p_tout_fonctionne boolean, p_reserve text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_t text := trim(coalesce(p_reserve, ''));
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if public.validation_etat(v_d) is distinct from 'attente' then
    raise exception 'validation_fermee';
  end if;
  if not p_tout_fonctionne and (char_length(v_t) < 5 or char_length(v_t) > 800) then
    raise exception 'reserve_invalide';
  end if;
  update public.demandes set
    validation_client = case when p_tout_fonctionne then 'confirmee' else 'reserve' end,
    validation_client_le = now(),
    reserve_texte = case when p_tout_fonctionne then null else v_t end
  where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', case when p_tout_fonctionne then 'TRAVAUX CONFIRMÉS PAR LE CLIENT' else 'RÉSERVE DU CLIENT' end, v_d.code,
    case when p_tout_fonctionne then 'Le client confirme que tout fonctionne.' else left('Réserve : ' || v_t, 800) end);
end;
$$;
revoke all on function public.valider_travaux(text, boolean, text) from public;
grant execute on function public.valider_travaux(text, boolean, text) to anon, authenticated;

-- Alerte téléphone à l'équipe pour une réserve (fonction alerte-equipe, à redéployer).
create or replace function public.alerter_reserve() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.validation_client = 'reserve' and old.validation_client is distinct from 'reserve' then
    begin
      perform net.http_post(
        url := 'https://vbjmzgfwtoosclfdnqic.supabase.co/functions/v1/alerte-equipe',
        body := jsonb_build_object('reserve', new.code),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', 'sb_publishable_OhMFpri6OQSKGlL_iXcweA_WhB4xeKg'
        )
      );
    exception when others then
      null;
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.alerter_reserve() from public, anon, authenticated;
drop trigger if exists alerter_reserve on public.demandes;
create trigger alerter_reserve after update of validation_client on public.demandes
  for each row execute function public.alerter_reserve();

-- Réserves ouvertes, et réglées depuis moins de 7 jours.
create or replace function public.admin_reserves(p_code text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', d.code, 'appareil', a.nom, 'zone', d.zone, 'texte', d.reserve_texte,
      'le', d.validation_client_le, 'reponse', d.reserve_reponse, 'reglee_le', d.reserve_reglee_le,
      'reglee_par', d.reserve_reglee_par, 'technicien', c.nom) order by d.validation_client_le desc)
    from public.demandes d
    join public.appareils a on a.id = d.appareil_id
    left join public.candidatures_prestataires c on c.id = d.prestataire_id
    where d.validation_client = 'reserve'
      and (case when p_code is null
        then d.reserve_reglee_le is null or d.reserve_reglee_le > now() - interval '7 days'
        else d.code = upper(trim(p_code)) end)), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_reserves(text) from public, anon;
grant execute on function public.admin_reserves(text) to authenticated;

create or replace function public.admin_regler_reserve(p_code text, p_reponse text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_r text := trim(coalesce(p_reponse, ''));
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found or v_d.validation_client is distinct from 'reserve' then
    raise exception 'reserve_introuvable';
  end if;
  if v_d.reserve_reglee_le is not null then
    raise exception 'deja_reglee';
  end if;
  if char_length(v_r) < 3 or char_length(v_r) > 800 then
    raise exception 'reponse_invalide';
  end if;
  update public.demandes set reserve_reponse = v_r, reserve_reglee_le = now(), reserve_reglee_par = v_nom where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'RÉSERVE RÉGLÉE', v_d.code, left(v_r, 800));
end;
$$;
revoke all on function public.admin_regler_reserve(text, text) from public, anon;
grant execute on function public.admin_regler_reserve(text, text) to authenticated;

-- ============================================================================
-- 4. Ce que le suivi du client montre en plus (public, par le code)
-- ============================================================================

create or replace function public.parcours_dossier(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_e public.equipements;
  v_pr public.produits;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    return null;
  end if;
  select * into v_e from public.equipements where id = v_d.equipement_id;
  select * into v_pr from public.produits where id = v_d.produit_propose;
  return jsonb_build_object(
    'type', public.type_dossier(v_d),
    'equipement', v_e.nom,
    'achat_hudhud', v_d.commande_id is not null or v_e.origine = 'hudhud',
    'compatibilite', case when v_d.compatibilite is not null then jsonb_build_object(
      'etat', v_d.compatibilite, 'motif', v_d.compatibilite_motif, 'le', v_d.compatibilite_le,
      'produit', case when v_pr.id is not null then jsonb_build_object('id', v_pr.id, 'nom', v_pr.nom, 'prix', v_pr.prix) end) end,
    'validation', case when v_d.statut = 'terminee' then jsonb_build_object(
      'etat', public.validation_etat(v_d), 'jusqu', public.fin_travaux(v_d) + interval '7 days',
      'le', v_d.validation_client_le, 'reserve', v_d.reserve_texte, 'reponse', v_d.reserve_reponse,
      'reglee_le', v_d.reserve_reglee_le) end,
    'fil', public.fil_etat(v_d));
end;
$$;
revoke all on function public.parcours_dossier(text) from public;
grant execute on function public.parcours_dossier(text) to anon, authenticated;

-- ============================================================================
-- 5. Fil à trois : client + technicien + Hud Hud
-- ============================================================================

create table if not exists public.messages_fil (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  auteur text not null check (auteur in ('client', 'technicien', 'equipe')),
  nom text not null default '' check (char_length(nom) <= 80),
  texte text not null check (char_length(texte) between 1 and 1000),
  cree_le timestamptz not null default now()
);
create index if not exists messages_fil_demande_idx on public.messages_fil (demande_id, cree_le);
alter table public.messages_fil enable row level security;
revoke all on public.messages_fil from public, anon, authenticated;

-- Le gérant propose le fil pour une mission en cours, avec un technicien affecté.
create or replace function public.admin_proposer_fil(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.prestataire_id is null or v_d.statut not in ('affectee', 'diagnostic', 'en_cours', 'suspendue') then
    raise exception 'mission_non_active';
  end if;
  if public.fil_etat(v_d) in ('propose', 'ouvert') then
    return;
  end if;
  update public.demandes set fil_propose_le = now(), fil_propose_par = v_nom, fil_client_reponse = null,
    fil_client_le = null, fil_ferme_le = null where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FIL À TROIS PROPOSÉ', v_d.code, 'Le client doit accepter sur son suivi.');
end;
$$;
revoke all on function public.admin_proposer_fil(text) from public, anon;
grant execute on function public.admin_proposer_fil(text) to authenticated;

create or replace function public.admin_fermer_fil(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if public.fil_etat(v_d) not in ('propose', 'ouvert') then
    return;
  end if;
  update public.demandes set fil_ferme_le = now() where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FIL À TROIS FERMÉ', v_d.code, 'Plus aucun message ne peut être écrit.');
end;
$$;
revoke all on function public.admin_fermer_fil(text) from public, anon;
grant execute on function public.admin_fermer_fil(text) to authenticated;

-- Le client accepte ou refuse depuis son suivi.
create or replace function public.repondre_fil(p_code text, p_accepte boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if public.fil_etat(v_d) not in ('propose', 'ouvert', 'refuse') then
    raise exception 'fil_non_propose';
  end if;
  update public.demandes set fil_client_reponse = case when p_accepte then 'accepte' else 'refuse' end,
    fil_client_le = now() where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', case when p_accepte then 'FIL À TROIS ACCEPTÉ' else 'FIL À TROIS REFUSÉ' end, v_d.code,
    case when p_accepte then 'Client, technicien et Hud Hud peuvent s’écrire jusqu’à la fin de la mission.'
      else 'Le client continue d’échanger avec Hud Hud seulement.' end);
end;
$$;
revoke all on function public.repondre_fil(text, boolean) from public;
grant execute on function public.repondre_fil(text, boolean) to anon, authenticated;

-- Messages lisibles par chacun : jamais de numéro ni de nom complet du technicien pour le client.
create or replace function public.lire_fil(p_d public.demandes, p_vue text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'auteur', m.auteur,
    'nom', case
      when m.auteur = 'equipe' then 'Hud Hud'
      when m.auteur = 'client' then case when p_vue = 'client' then 'Vous' else 'Client' end
      when p_vue = 'client' then 'Technicien'
      else m.nom end,
    'texte', m.texte, 'le', m.cree_le) order by m.cree_le), '[]'::jsonb)
  from public.messages_fil m where m.demande_id = p_d.id;
$$;
revoke all on function public.lire_fil(public.demandes, text) from public, anon, authenticated;

create or replace function public.fil_dossier(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found or public.fil_etat(v_d) = 'aucun' then
    return null;
  end if;
  return jsonb_build_object('etat', public.fil_etat(v_d),
    'messages', case when v_d.fil_client_reponse = 'accepte' then public.lire_fil(v_d, 'client') else '[]'::jsonb end);
end;
$$;
revoke all on function public.fil_dossier(text) from public;
grant execute on function public.fil_dossier(text) to anon, authenticated;

create or replace function public.ecrire_fil(p_code text, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_t text := trim(coalesce(p_texte, ''));
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if public.fil_etat(v_d) <> 'ouvert' then
    raise exception 'fil_ferme';
  end if;
  if char_length(v_t) < 1 or char_length(v_t) > 1000 then
    raise exception 'texte_invalide';
  end if;
  insert into public.messages_fil (demande_id, auteur, nom, texte) values (v_d.id, 'client', 'Client', v_t);
end;
$$;
revoke all on function public.ecrire_fil(text, text) from public;
grant execute on function public.ecrire_fil(text, text) to anon, authenticated;

-- Technicien affecté : lecture pendant la mission, écriture quand le fil est ouvert.
create or replace function public.prestataire_fil(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) and prestataire_id = v_p.id;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if public.fil_etat(v_d) not in ('ouvert', 'ferme') or v_d.fil_client_reponse is distinct from 'accepte'
    or (public.fil_etat(v_d) = 'ferme' and coalesce(v_d.fil_ferme_le, v_d.statut_le) < now() - interval '7 days') then
    return null;
  end if;
  return jsonb_build_object('etat', public.fil_etat(v_d), 'messages', public.lire_fil(v_d, 'technicien'));
end;
$$;
revoke all on function public.prestataire_fil(text) from public, anon;
grant execute on function public.prestataire_fil(text) to authenticated;

create or replace function public.prestataire_ecrire_fil(p_code text, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_t text := trim(coalesce(p_texte, ''));
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) and prestataire_id = v_p.id;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if public.fil_etat(v_d) <> 'ouvert' then
    raise exception 'fil_ferme';
  end if;
  if char_length(v_t) < 1 or char_length(v_t) > 1000 then
    raise exception 'texte_invalide';
  end if;
  insert into public.messages_fil (demande_id, auteur, nom, texte) values (v_d.id, 'technicien', left(v_p.nom, 80), v_t);
end;
$$;
revoke all on function public.prestataire_ecrire_fil(text, text) from public, anon;
grant execute on function public.prestataire_ecrire_fil(text, text) to authenticated;

-- L'équipe lit toujours le fil ; elle écrit quand il est ouvert.
create or replace function public.admin_fil(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  perform public.exiger_administrateur();
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  return jsonb_build_object('etat', public.fil_etat(v_d), 'propose_le', v_d.fil_propose_le, 'propose_par', v_d.fil_propose_par,
    'reponse', v_d.fil_client_reponse, 'repondu_le', v_d.fil_client_le, 'ferme_le', v_d.fil_ferme_le,
    'messages', public.lire_fil(v_d, 'equipe'));
end;
$$;
revoke all on function public.admin_fil(text) from public, anon;
grant execute on function public.admin_fil(text) to authenticated;

create or replace function public.admin_ecrire_fil(p_code text, p_texte text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_t text := trim(coalesce(p_texte, ''));
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if public.fil_etat(v_d) <> 'ouvert' then
    raise exception 'fil_ferme';
  end if;
  if char_length(v_t) < 1 or char_length(v_t) > 1000 then
    raise exception 'texte_invalide';
  end if;
  insert into public.messages_fil (demande_id, auteur, nom, texte) values (v_d.id, 'equipe', left(v_nom, 80), v_t);
end;
$$;
revoke all on function public.admin_ecrire_fil(text, text) from public, anon;
grant execute on function public.admin_ecrire_fil(text, text) to authenticated;

-- ============================================================================
-- 6. Espace du client (réécrite d'un seul tenant, à partir de 0043)
-- ============================================================================

create or replace function public.mon_espace() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_tel text;
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
  v_p public.profils;
  v_code text;
  v_r jsonb;
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  select * into v_p from public.profils where user_id = v_uid;
  v_tel := v_p.telephone;
  if v_tel is null then
    raise exception 'profil_requis';
  end if;

  v_r := jsonb_build_object(
    'demandes', coalesce((
      select jsonb_agg(x.j order by x.creee_le desc)
      from (
        select d.creee_le, jsonb_build_object(
          'complet', true, 'code', d.code, 'appareil', a.nom, 'statut', d.statut, 'creee_le', d.creee_le,
          'zone', d.zone, 'estimation_min', d.estimation_min, 'estimation_max', d.estimation_max,
          'montant', d.montant_confirme, 'creneau', d.creneau,
          -- 0047 : de quoi ranger le dossier et dire ce qui est attendu du client.
          'type', public.type_dossier(d),
          'equipement', (select e.nom from public.equipements e where e.id = d.equipement_id),
          'commande', (select c.numero from public.commandes c where c.id = d.commande_id),
          'compatibilite', d.compatibilite,
          'devis', case when public.devis_etat(d) is not null then jsonb_build_object(
            -- Le client ne voit pas le travail interne de l'équipe : brouillon et proposition = en préparation.
            'etat', case when public.devis_etat(d) in ('brouillon', 'attente_hudhud') then 'preparation' else public.devis_etat(d) end,
            'montant', case when public.devis_etat(d) in ('brouillon', 'attente_hudhud') then null else d.montant_confirme end,
            'jusqu', case when d.devis_envoye_le is not null then public.devis_valable_jusqu(d) end,
            'repondu_le', d.devis_repondu_le) end,
          'rapport_valide', d.rapport_controle = 'valide' and d.statut = 'terminee',
          'validation', public.validation_etat(d),
          'fil', public.fil_etat(d),
          'statut_le', d.statut_le) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id = v_uid
        union all
        select d.creee_le, jsonb_build_object(
          'complet', false, 'code', d.code, 'appareil', a.nom, 'statut', d.statut, 'creee_le', d.creee_le,
          'type', public.type_dossier(d)) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id is null and d.telephone = v_tel
        order by 1 desc
        limit 50
      ) x), '[]'),

    -- Interventions terminées du compte : reçu (après remise), garantie, pièces, signature.
    'interventions', coalesce((
      select jsonb_agg(
        (case when jsonb_typeof(x.j->'recu') = 'object' and public.remise_dossier(x.d) > 0
          then jsonb_set(x.j, '{recu,montant}', to_jsonb((x.j->'recu'->>'montant')::integer - public.remise_dossier(x.d)))
            || jsonb_build_object('remise', public.remise_dossier(x.d))
          else x.j end)
        || jsonb_build_object(
          'fin_le', coalesce((x.d).rapport_le, (x.d).garantie_debut::timestamptz, (x.d).paiement_le),
          'signature', case when (x.d).signature_le is not null
            then jsonb_build_object('le', (x.d).signature_le, 'nom', (x.d).signature_nom) end,
          -- Noms et quantités seulement : jamais les prix d'achat.
          'pieces', coalesce((
            select jsonb_agg(jsonb_build_object('nom', p.nom, 'quantite', pd.quantite) order by p.nom)
            from public.pieces_dossiers pd join public.pieces p on p.id = pd.piece_id
            where pd.demande_id = (x.d).id), '[]'::jsonb))
        || case when (x.d).devis_lignes is not null or (x.d).fidelite > 0
          then jsonb_strip_nulls(jsonb_build_object('lignes', (x.d).devis_lignes, 'fidelite', nullif((x.d).fidelite, 0)))
          else '{}'::jsonb end
        order by x.le desc)
      from (
        select coalesce(d.paiement_le, d.rapport_le, d.creee_le) as le, d, jsonb_build_object(
          'code', d.code, 'appareil', a.nom, 'service', a.service, 'creee_le', d.creee_le,
          'recu', case when d.paiement_moyen is not null then jsonb_build_object(
            'numero', d.recu_numero, 'le', d.paiement_le, 'moyen', d.paiement_moyen,
            'montant', d.montant_confirme + case when d.frais_livraison_moyen is not null
              then coalesce(d.frais_livraison_montant, 0) else 0 end) end,
          'garantie', case when d.garantie_debut is not null and coalesce(d.garantie_mois, 0) > 0 then jsonb_build_object(
            'mois', d.garantie_mois,
            'jusqu_au', (d.garantie_debut + make_interval(months => d.garantie_mois))::date,
            'active', v_jour <= (d.garantie_debut + make_interval(months => d.garantie_mois))::date) end,
          'retour_garantie', d.demande_origine is not null,
          -- 0047 : rapport lisible par le client (validé par Hud Hud, 0046).
          'rapport_valide', d.rapport_controle = 'valide' and not d.publication_bloquee,
          'rapport_le', d.rapport_le) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id = v_uid and d.statut = 'terminee'
        order by 1 desc
        limit 100
      ) x), '[]'),

    'commandes', coalesce((
      select jsonb_agg(x.j order by x.creee_le desc)
      from (
        select c.creee_le, jsonb_build_object(
          'complet', true, 'numero', c.numero, 'facture', c.facture, 'recu', c.recu, 'statut', c.statut,
          'creee_le', c.creee_le, 'nom', c.nom_client, 'telephone', c.telephone, 'mode', c.mode_reception,
          'zone', c.zone, 'adresse', c.adresse, 'creneau', c.creneau, 'note', c.note,
          'moyen', c.moyen_paiement, 'frais', c.frais_livraison, 'total', c.total_ttc,
          'lignes', coalesce((
            select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'qte', l.quantite) order by l.nom_produit)
            from public.lignes_commande l where l.commande_id = c.id), '[]'))
          || case when c.remise > 0 then jsonb_build_object('remise', c.remise, 'remise_code', c.remise_code)
            else '{}'::jsonb end as j
        from public.commandes c
        where c.compte_id = v_uid
        union all
        select c.creee_le, jsonb_build_object(
          'complet', false, 'numero', c.numero, 'statut', c.statut, 'creee_le', c.creee_le) as j
        from public.commandes c
        where c.compte_id is null and c.telephone = v_tel
        order by 1 desc
        limit 50
      ) x), '[]'),

    'abonnements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'complet', b.compte_id is not null, 'formule', b.formule, 'statut', b.statut, 'cree_le', b.cree_le,
        'entreprise', case when b.compte_id is not null then b.entreprise end,
        'contrat', case when b.compte_id is not null and b.debut is not null then jsonb_build_object(
          'nom', b.nom, 'telephone', b.telephone, 'adresse', b.adresse,
          'debut', b.debut, 'rythme', b.rythme, 'prix_mensuel', b.prix_mensuel, 'visites_mois', b.visites_mois,
          'referent', (select nom from public.candidatures_prestataires where id = b.referent_id),
          'visites', coalesce((
            select jsonb_agg(jsonb_build_object(
              'mois', v.mois, 'prevue_le', v.prevue_le, 'statut', v.statut, 'compte_rendu', v.compte_rendu,
              'faite_le', v.faite_le) order by v.mois desc, v.rang)
            from public.visites_contrats v where v.abonnement_id = b.id and v.statut <> 'annulee'), '[]'::jsonb),
          'factures', coalesce((
            select jsonb_agg(jsonb_build_object(
              'numero', f.numero, 'debut', f.debut, 'fin', f.fin, 'mois', f.mois, 'montant', f.montant,
              'emise_le', f.emise_le, 'paiement_moyen', f.paiement_moyen, 'paiement_le', f.paiement_le) order by f.debut desc)
            from public.factures_contrats f where f.abonnement_id = b.id), '[]'::jsonb)) end
      ) order by b.cree_le desc)
      from public.abonnements b
      where b.compte_id = v_uid or (b.compte_id is null and b.telephone = v_tel)), '[]'),

    'messages', coalesce((
      select jsonb_agg(x.j order by x.cree_le desc)
      from (
        select m.cree_le, jsonb_build_object(
          'objet', m.objet, 'dossier', m.dossier, 'message', m.message, 'cree_le', m.cree_le,
          'reponse', m.reponse, 'repondu_le', m.repondu_le) as j
        from public.messages_clients m
        where m.compte_id = v_uid
        order by m.cree_le desc
        limit 20
      ) x), '[]'),

    'fidelite', jsonb_build_object(
      'solde', public.solde_fidelite(v_uid),
      'gagnes', (select coalesce(sum(points), 0) from public.fidelite_gains where compte_id = v_uid),
      'en_cours', (select coalesce(sum(fidelite), 0) from public.demandes
        where compte_id = v_uid and fidelite > 0 and paiement_moyen is null and statut <> 'annulee')),
    'reprises', coalesce((
      select jsonb_agg(jsonb_build_object('code', r.code, 'modele', r.modele, 'statut', r.statut, 'offre', r.offre,
        'cree_le', r.cree_le) order by r.cree_le desc)
      from public.reprises r where r.compte_id = v_uid), '[]'),
    'installations', coalesce((
      select jsonb_agg(jsonb_build_object('numero', c.numero, 'code', d.code, 'statut', d.statut) order by d.creee_le desc)
      from public.demandes d join public.commandes c on c.id = d.commande_id
      where d.compte_id = v_uid or c.telephone = v_tel), '[]'::jsonb),

    -- 0047 : documents des équipements du compte (les fichiers restent privés : le lien se signe à l'ouverture).
    'documents_equipements', coalesce((
      select jsonb_agg(jsonb_build_object('equipement_id', e.id, 'equipement', e.nom, 'type', doc.type, 'nom', doc.nom,
        'le', doc.cree_le) order by doc.cree_le desc)
      from public.equipement_documents doc join public.equipements e on e.id = doc.equipement_id
      where e.compte_id = v_uid and e.statut <> 'archive'), '[]'::jsonb),
    'equipements', (select count(*) from public.equipements e where e.compte_id = v_uid and e.statut <> 'archive')
  );

  -- Parrainage : code créé à la première visite d'un client.
  if v_p.role = 'client' then
    v_code := v_p.code_parrainage;
    while v_code is null loop
      v_code := 'AMI-' || public.suffixe_aleatoire();
      begin
        update public.profils set code_parrainage = v_code where user_id = v_uid;
      exception when unique_violation then
        v_code := null;
      end;
    end loop;
    v_r := v_r || jsonb_build_object('parrainage', jsonb_build_object(
      'code', v_code,
      'filleuls', (select count(*) from public.demandes where parrain_id = v_uid),
      'gagnes', (select count(*) from public.avoirs where compte_id = v_uid),
      'disponible', (select coalesce(sum(montant), 0) from public.avoirs where compte_id = v_uid and utilise_sur is null),
      'en_cours', (select coalesce(sum(d.avoir), 0) from public.demandes d
        where d.compte_id = v_uid and d.avoir > 0 and d.paiement_moyen is null)));
  end if;
  return v_r;
end;
$$;

revoke all on function public.mon_espace() from public, anon;
grant execute on function public.mon_espace() to authenticated;
