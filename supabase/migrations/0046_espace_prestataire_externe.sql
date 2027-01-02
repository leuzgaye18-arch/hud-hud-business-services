-- Espace prestataire externe (V2).
-- À exécuter une seule fois, après 0045_espace_admin_central.sql.
--
--   1. Rapport complet : travaux ou diagnostic, date d'intervention, équipements concernés, pièces,
--      difficultés rencontrées (internes), recommandations, besoin de réparation complémentaire.
--      La fonction d'action du technicien est réécrite d'un seul tenant (elle remplace ses trois couches).
--   2. Détails du client transmis de façon contrôlée : avant d'accepter, appareil, service, zone et
--      consignes seulement ; après acceptation, la description complète ; 7 jours après la fin, elle
--      disparaît de sa liste (il garde le code, l'appareil, la date, son rapport et sa part).
--   3. Difficultés signalées par le technicien : alerte téléphone à l'équipe, réponse, « réglée ».
--   4. Créneaux : le technicien propose jusqu'à 3 créneaux ; l'équipe en choisit un, qui devient le rendez-vous.
--   5. Le client lit le rapport sur son suivi seulement une fois validé par l'équipe (les difficultés restent internes).
-- Rien n'est bloqué : la fin du dossier et le paiement suivent leur cours comme avant.

-- =====================================================================
-- 1. Action du technicien sur sa mission (réécrite en entier)
-- =====================================================================

-- p_valeurs pour « brouillon » et « terminer » :
--   travaux, materiel, duree, observations (recommandations), difficultes, equipements,
--   complementaire (vrai/faux), complementaire_texte ; pour « terminer » en plus :
--   signature ou sans_signature, signataire, controle.
create or replace function public.prestataire_agir(p_code text, p_action text, p_valeurs jsonb default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires;
  v_d public.demandes;
  v_texte text;
  v_motif text := trim(coalesce(p_valeurs->>'motif', ''));
  v_rapport jsonb;
  v_image text := coalesce(p_valeurs->>'signature', '');
  v_signataire text := left(btrim(coalesce(p_valeurs->>'signataire', '')), 80);
  v_refus text := btrim(coalesce(p_valeurs->>'sans_signature', ''));
  v_besoin boolean := coalesce(p_valeurs->>'complementaire', 'false') = 'true';
  v_besoin_texte text := left(trim(coalesce(p_valeurs->>'complementaire_texte', '')), 500);
  v_controle jsonb;
begin
  -- La signature se vérifie avant tout (comme depuis la note 0027).
  if p_action = 'terminer' then
    if v_image <> '' then
      if v_image not like 'data:image/png;base64,%' or char_length(v_image) not between 100 and 200000 then
        raise exception 'signature_invalide';
      end if;
    elsif char_length(v_refus) not between 5 and 300 then
      raise exception 'signature_requise';
    end if;
  end if;

  v_moi := public.mon_prestataire();
  select * into v_d from public.demandes where code = p_code and prestataire_id = v_moi.id for update;
  if not found then
    raise exception 'mission_introuvable';
  end if;

  if p_action in ('brouillon', 'terminer') then
    v_rapport := jsonb_build_object(
      'travaux', left(trim(coalesce(p_valeurs->>'travaux', '')), 1000),
      'materiel', left(trim(coalesce(p_valeurs->>'materiel', '')), 500),
      'duree', left(trim(coalesce(p_valeurs->>'duree', '')), 40),
      'observations', left(trim(coalesce(p_valeurs->>'observations', '')), 1000),
      'difficultes', left(trim(coalesce(p_valeurs->>'difficultes', '')), 1000),
      'equipements', left(trim(coalesce(p_valeurs->>'equipements', '')), 300),
      'complementaire', v_besoin,
      'complementaire_texte', case when v_besoin then v_besoin_texte else '' end,
      'valide', coalesce((p_valeurs->>'valide')::boolean, false));
  end if;

  if p_action = 'accepter' and v_d.statut = 'sollicite' then
    update public.demandes set statut = 'affectee', en_route = false where id = v_d.id;
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 2, 'Un technicien Hud Hud est affecté à votre dossier.', clock_timestamp());
    v_texte := 'Mission acceptée par le prestataire.';

  elsif p_action = 'refuser' and v_d.statut = 'sollicite' then
    if char_length(v_motif) not between 5 and 300 then
      raise exception 'motif_requis';
    end if;
    update public.demandes set statut = 'attente', prestataire_id = null, en_route = false where id = v_d.id;
    delete from public.creneaux_missions where demande_id = v_d.id;
    v_texte := 'Mission refusée. Motif : ' || v_motif;

  elsif p_action = 'en_route' and v_d.statut = 'affectee' and v_d.mode = 'sur_place' and not v_d.en_route then
    update public.demandes set en_route = true where id = v_d.id;
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 2, 'Votre technicien est en route. Merci de rester joignable.', clock_timestamp());
    v_texte := 'Prestataire en route vers le client.';

  elsif p_action = 'arrivee' and v_d.statut = 'affectee' and v_d.mode = 'sur_place' and v_d.en_route then
    update public.demandes set statut = 'en_cours', arrivee_le = now() where id = v_d.id;
    update public.candidatures_prestataires set dispo = 'intervention' where id = v_moi.id;
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 3, 'L’intervention est en cours.', clock_timestamp());
    v_texte := 'Arrivée sur site confirmée.';

  elsif p_action = 'commencer' and v_d.statut = 'affectee' and v_d.mode <> 'sur_place'
    and v_d.pris_en_charge_le is not null then
    update public.demandes set statut = 'en_cours', arrivee_le = now() where id = v_d.id;
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 3, 'La réparation de votre appareil a commencé à l’atelier.', clock_timestamp());
    v_texte := 'Réparation commencée à l’atelier.';

  elsif p_action = 'taches' and v_d.statut in ('diagnostic', 'en_cours') then
    if jsonb_typeof(p_valeurs->'taches') is distinct from 'array'
      or jsonb_array_length(p_valeurs->'taches') > 20
      or char_length((p_valeurs->'taches')::text) > 3000 then
      raise exception 'taches_invalides';
    end if;
    update public.demandes set taches = p_valeurs->'taches' where id = v_d.id;

  elsif p_action = 'brouillon' and v_d.statut in ('diagnostic', 'en_cours') then
    update public.demandes set rapport = v_rapport where id = v_d.id;

  elsif p_action = 'terminer' and v_d.statut in ('diagnostic', 'en_cours') then
    if v_rapport->>'travaux' = '' or v_rapport->>'duree' = '' then
      raise exception 'rapport_incomplet';
    end if;
    if v_besoin and char_length(v_besoin_texte) < 5 then
      raise exception 'complementaire_requis';
    end if;
    v_rapport := v_rapport || jsonb_build_object('intervention_le', coalesce(v_d.arrivee_le, now()));
    update public.demandes set statut = 'terminee', rapport = v_rapport, rapport_le = now() where id = v_d.id;
    update public.candidatures_prestataires set dispo = 'disponible' where id = v_moi.id and dispo = 'intervention';
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 4, public.texte_fin_mission(v_d.mode), clock_timestamp());
    v_texte := 'Rapport d’intervention envoyé. Mission terminée.'
      || case when v_besoin then ' Réparation complémentaire conseillée : ' || v_besoin_texte else '' end;

  elsif p_action in ('accepter', 'refuser', 'en_route', 'arrivee', 'commencer', 'taches', 'brouillon', 'terminer') then
    raise exception 'etape_invalide';
  else
    raise exception 'action_inconnue';
  end if;

  if v_texte is not null then
    insert into public.journal_admin (acteur, action, cible, details)
      values (v_moi.nom, 'MISE À JOUR INTERVENTION', v_d.code, left(v_texte, 800));
  end if;

  -- Clôture : signature du client (image gardée à part) ou raison écrite, puis liste de contrôle.
  if p_action = 'terminer' then
    if v_image <> '' then
      insert into public.signatures_dossiers (demande_id, image) values (v_d.id, v_image)
      on conflict (demande_id) do update set image = excluded.image, cree_le = now();
      update public.demandes set signature_le = now(), signature_nom = nullif(v_signataire, ''), signature_refus = null
      where id = v_d.id;
    else
      delete from public.signatures_dossiers where demande_id = v_d.id;
      update public.demandes set signature_le = null, signature_nom = null, signature_refus = v_refus where id = v_d.id;
      insert into public.journal_admin (acteur, action, cible, details)
      values (v_moi.nom, 'MISE À JOUR INTERVENTION', v_d.code, 'Clôturé sans signature du client : ' || v_refus);
    end if;
    v_controle := public.controle_propre(p_valeurs->'controle');
    update public.demandes set controle = v_controle where id = v_d.id;
  end if;
end;
$$;

revoke all on function public.prestataire_agir(text, text, jsonb) from public, anon;
grant execute on function public.prestataire_agir(text, text, jsonb) to authenticated;

-- =====================================================================
-- 3. Difficultés signalées (tables d'abord : la fonction d'action et la liste des missions s'en servent)
-- =====================================================================

create table if not exists public.difficultes_missions (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  type text not null check (type in ('client_absent', 'acces_impossible', 'piece_manquante', 'securite', 'autre')),
  texte text not null check (char_length(texte) between 5 and 800),
  cree_le timestamptz not null default now(),
  reponse text check (reponse is null or char_length(reponse) between 3 and 800),
  regle_le timestamptz,
  regle_par text,
  alerte_envoyee_le timestamptz
);
create index if not exists difficultes_missions_demande_idx on public.difficultes_missions (demande_id, cree_le);
create index if not exists difficultes_missions_ouvertes_idx on public.difficultes_missions (cree_le) where regle_le is null;
alter table public.difficultes_missions enable row level security;
revoke all on public.difficultes_missions from anon, authenticated;

-- =====================================================================
-- 4. Créneaux proposés par le technicien
-- =====================================================================

create table if not exists public.creneaux_missions (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  debut timestamptz not null,
  propose_le timestamptz not null default now(),
  choisi boolean not null default false
);
create index if not exists creneaux_missions_demande_idx on public.creneaux_missions (demande_id, debut);
alter table public.creneaux_missions enable row level security;
revoke all on public.creneaux_missions from anon, authenticated;

-- L'ancienne chaîne (notes 0020, 0027, 0031) n'est plus appelée.
drop function if exists public.prestataire_agir_v30(text, text, jsonb);
drop function if exists public.prestataire_agir_base(text, text, jsonb);

-- Libellé d'un type de difficulté, pour le journal et les alertes.
create or replace function public.libelle_difficulte(p_type text) returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'client_absent' then 'Client absent'
    when 'acces_impossible' then 'Accès impossible'
    when 'piece_manquante' then 'Pièce manquante'
    when 'securite' then 'Problème de sécurité'
    else 'Autre difficulté' end
$$;
revoke all on function public.libelle_difficulte(text) from public, anon, authenticated;

-- Le technicien signale une difficulté sur une de ses missions acceptées (3 ouvertes au plus par mission).
create or replace function public.prestataire_signaler_difficulte(p_code text, p_type text, p_texte text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_t text := trim(coalesce(p_texte, ''));
  v_id uuid;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and prestataire_id = v_p.id for update;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if v_d.statut not in ('affectee', 'diagnostic', 'en_cours', 'suspendue') then
    raise exception 'mission_non_active';
  end if;
  if p_type is null or p_type not in ('client_absent', 'acces_impossible', 'piece_manquante', 'securite', 'autre') then
    raise exception 'type_invalide';
  end if;
  if char_length(v_t) < 5 or char_length(v_t) > 800 then
    raise exception 'texte_invalide';
  end if;
  if (select count(*) from public.difficultes_missions where demande_id = v_d.id and regle_le is null) >= 3 then
    raise exception 'trop_de_difficultes';
  end if;
  insert into public.difficultes_missions (demande_id, prestataire_id, type, texte)
  values (v_d.id, v_p.id, p_type, v_t) returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_p.nom, 'DIFFICULTÉ SIGNALÉE', v_d.code, left(public.libelle_difficulte(p_type) || ' : ' || v_t, 800));
  return v_id;
end;
$$;
revoke all on function public.prestataire_signaler_difficulte(text, text, text) from public, anon;
grant execute on function public.prestataire_signaler_difficulte(text, text, text) to authenticated;

-- Alerte téléphone à l'équipe (fonction alerte-equipe), comme pour une nouvelle demande.
create or replace function public.alerter_difficulte() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform net.http_post(
      url := 'https://vbjmzgfwtoosclfdnqic.supabase.co/functions/v1/alerte-equipe',
      body := jsonb_build_object('difficulte', new.id),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_OhMFpri6OQSKGlL_iXcweA_WhB4xeKg'
      )
    );
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke all on function public.alerter_difficulte() from public, anon, authenticated;
drop trigger if exists alerter_difficulte on public.difficultes_missions;
create trigger alerter_difficulte after insert on public.difficultes_missions
  for each row execute function public.alerter_difficulte();

-- Pour l'équipe : les difficultés d'un dossier, ou (sans code) celles encore ouvertes et celles réglées cette semaine.
create or replace function public.admin_difficultes(p_code text default null) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', x.id, 'code', d.code, 'type', x.type, 'texte', x.texte, 'technicien', c.nom, 'le', x.cree_le,
      'reponse', x.reponse, 'regle_le', x.regle_le, 'regle_par', x.regle_par) order by x.regle_le is not null, x.cree_le desc)
    from public.difficultes_missions x
    join public.demandes d on d.id = x.demande_id
    left join public.candidatures_prestataires c on c.id = x.prestataire_id
    where case when p_code is null then x.regle_le is null or x.regle_le > now() - interval '7 days'
      else d.code = upper(trim(p_code)) end), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_difficultes(text) from public, anon;
grant execute on function public.admin_difficultes(text) to authenticated;

-- L'équipe répond et marque la difficulté « réglée » ; la réponse arrive dans la messagerie du technicien.
create or replace function public.admin_regler_difficulte(p_id uuid, p_reponse text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_x public.difficultes_missions;
  v_code text;
  v_r text := trim(coalesce(p_reponse, ''));
begin
  select * into v_x from public.difficultes_missions where id = p_id for update;
  if not found then
    raise exception 'difficulte_introuvable';
  end if;
  if v_x.regle_le is not null then
    raise exception 'deja_reglee';
  end if;
  if char_length(v_r) < 3 or char_length(v_r) > 800 then
    raise exception 'reponse_invalide';
  end if;
  select code into v_code from public.demandes where id = v_x.demande_id;
  update public.difficultes_missions set reponse = v_r, regle_le = now(), regle_par = v_nom where id = p_id;
  insert into public.messages_prestataires (prestataire_id, de, auteur, code, texte)
  values (v_x.prestataire_id, 'coordination', v_nom, v_code,
    left('Réponse à votre difficulté (' || public.libelle_difficulte(v_x.type) || ') : ' || v_r, 2000));
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'DIFFICULTÉ RÉGLÉE', v_code, left(public.libelle_difficulte(v_x.type) || ' : ' || v_r, 800));
end;
$$;
revoke all on function public.admin_regler_difficulte(uuid, text) from public, anon;
grant execute on function public.admin_regler_difficulte(uuid, text) to authenticated;

-- Le technicien propose de 1 à 3 créneaux pour une mission acceptée, avant son départ.
-- Une nouvelle proposition remplace la précédente.
create or replace function public.prestataire_proposer_creneaux(p_code text, p_creneaux timestamptz[]) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_n integer := coalesce(cardinality(p_creneaux), 0);
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and prestataire_id = v_p.id for update;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if v_d.statut <> 'affectee' or v_d.en_route then
    raise exception 'etape_invalide';
  end if;
  if v_n < 1 or v_n > 3 or (select count(distinct c) from unnest(p_creneaux) c) <> v_n
    or exists (select 1 from unnest(p_creneaux) c
      where c is null or c < now() + interval '1 hour' or c > now() + interval '60 days') then
    raise exception 'creneaux_invalides';
  end if;
  delete from public.creneaux_missions where demande_id = v_d.id;
  insert into public.creneaux_missions (demande_id, prestataire_id, debut)
  select v_d.id, v_p.id, c from unnest(p_creneaux) c;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_p.nom, 'CRÉNEAUX PROPOSÉS', v_d.code, left('Créneaux proposés : ' || (
    select string_agg(public.date_fr(c), ' ; ' order by c) from unnest(p_creneaux) c), 800));
end;
$$;
revoke all on function public.prestataire_proposer_creneaux(text, timestamptz[]) from public, anon;
grant execute on function public.prestataire_proposer_creneaux(text, timestamptz[]) to authenticated;

-- Créneaux d'un dossier, pour l'équipe.
create or replace function public.admin_creneaux(p_code text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'debut', x.debut, 'propose_le', x.propose_le, 'choisi', x.choisi,
      'technicien', c.nom, 'actuel', x.prestataire_id is not distinct from d.prestataire_id) order by x.debut)
    from public.creneaux_missions x
    join public.demandes d on d.id = x.demande_id
    left join public.candidatures_prestataires c on c.id = x.prestataire_id
    where d.code = upper(trim(coalesce(p_code, '')))), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_creneaux(text) from public, anon;
grant execute on function public.admin_creneaux(text) to authenticated;

-- L'équipe choisit un créneau : il devient le rendez-vous (le client est prévenu comme d'habitude).
create or replace function public.admin_choisir_creneau(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_x public.creneaux_missions;
  v_d public.demandes;
begin
  select * into v_x from public.creneaux_missions where id = p_id;
  if not found then
    raise exception 'creneau_introuvable';
  end if;
  select * into v_d from public.demandes where id = v_x.demande_id for update;
  if v_d.prestataire_id is distinct from v_x.prestataire_id or v_d.statut in ('terminee', 'annulee') then
    raise exception 'creneau_perime';
  end if;
  if v_x.debut < now() then
    raise exception 'creneau_passe';
  end if;
  perform public.admin_rendez_vous(v_d.code, v_x.debut);
  update public.creneaux_missions set choisi = (id = p_id) where demande_id = v_d.id;
  insert into public.messages_prestataires (prestataire_id, de, auteur, code, texte)
  values (v_x.prestataire_id, 'coordination', v_nom, v_d.code,
    'Rendez-vous fixé pour ' || v_d.code || ' : ' || public.date_fr(v_x.debut) || '.');
end;
$$;
revoke all on function public.admin_choisir_creneau(uuid) from public, anon;
grant execute on function public.admin_choisir_creneau(uuid) to authenticated;

-- =====================================================================
-- 2. Missions du technicien (réécrite en entier) : détails du client contrôlés
-- =====================================================================

-- Ce que le technicien ne voit pas encore (avant acceptation) ou plus (7 jours après la fin).
create or replace function public.infos_client_masquees(d public.demandes) returns text
language sql
stable
set search_path = ''
as $$
  select case
    when d.statut = 'sollicite' then 'avant_acceptation'
    when d.statut in ('terminee', 'annulee') and coalesce(d.rapport_le, d.creee_le) < now() - interval '7 days' then 'mission_close'
  end
$$;
revoke all on function public.infos_client_masquees(public.demandes) from public, anon, authenticated;

create or replace function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_mois date := date_trunc('month', now() at time zone 'Africa/Dakar')::date;
  v_o public.objectifs_techniciens;
  v_r jsonb;
begin
  v_r := jsonb_build_object(
    'prestataire', (
      select jsonb_build_object(
        'id', v_moi.id,
        'nom', v_moi.nom,
        'experience', v_moi.experience,
        'specialites', to_jsonb(v_moi.specialites),
        'zones', to_jsonb(v_moi.zones),
        'dispo', v_moi.dispo,
        'terminees', count(*),
        'volume', coalesce(sum(d.part_prestataire), 0),
        'part_pourcent', v_moi.part_pourcent,
        'recu', (select coalesce(sum(montant), 0) from public.versements_prestataires w where w.prestataire_id = v_moi.id),
        'note', round(avg(v.note), 1))
      from public.demandes d
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id and d.statut = 'terminee'),
    'versements', coalesce((
      select jsonb_agg(jsonb_build_object('montant', w.montant, 'moyen', w.moyen, 'le', w.cree_le) order by w.cree_le desc)
      from public.versements_prestataires w where w.prestataire_id = v_moi.id), '[]'::jsonb),
    -- Pièces disponibles à l'atelier, pour le rapport (sans les prix).
    'pieces', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom, 'categorie', p.categorie, 'quantite', p.quantite)
        order by lower(p.nom))
      from public.pieces p where p.actif), '[]'::jsonb),
    'visites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'mois', x.mois, 'prevue_le', x.prevue_le, 'statut', x.statut, 'compte_rendu', x.compte_rendu,
        'faite_le', x.faite_le, 'entreprise', b.entreprise, 'formule', b.formule, 'contact', b.nom,
        -- Le numéro du client reste à la coordination.
        'adresse', b.adresse, 'note', b.note_contrat
      ) order by x.prevue_le nulls last, x.mois, x.rang)
      from public.visites_contrats x join public.abonnements b on b.id = x.abonnement_id
      where x.prestataire_id = v_moi.id and x.statut <> 'annulee'
        and x.mois >= (date_trunc('month', now() at time zone 'Africa/Dakar') - interval '2 months')::date), '[]'::jsonb),
    'conges', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'du', c.du, 'au', c.au, 'motif', c.motif, 'statut', c.statut,
        'note', c.note) order by c.du desc)
      from public.conges c
      where c.prestataire_id = v_moi.id and c.au >= (now() at time zone 'Africa/Dakar')::date - 90), '[]'),
    -- Jamais le prix payé par le client : seulement s'il est confirmé, et la part du technicien (note 0042).
    -- Description du client et notes du dossier : après acceptation, et jusqu'à 7 jours après la fin (note 0046).
    'missions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'code', d.code,
          'creee_le', d.creee_le,
          'service', a.service,
          'appareil', a.nom,
          'zone', d.zone,
          'detail', case when public.infos_client_masquees(d) is null then d.detail else '' end,
          'infos_masquees', public.infos_client_masquees(d),
          'creneau', d.creneau,
          'rdv_le', d.rdv_le,
          'part_prestataire', d.part_prestataire,
          'retour_garantie', d.demande_origine is not null,
          'statut', d.statut,
          'mode', d.mode,
          'pris_en_charge_le', d.pris_en_charge_le,
          'instructions', d.instructions,
          'en_route', d.en_route,
          'arrivee_le', d.arrivee_le,
          'taches', d.taches,
          'rapport', d.rapport,
          'rapport_le', d.rapport_le,
          'rapport_controle', d.rapport_controle,
          'note', v.note,
          'commentaire', v.commentaire,
          'pieces', coalesce((
            select jsonb_agg(jsonb_build_object('piece', x.piece_id, 'nom', p.nom, 'quantite', x.quantite) order by p.nom)
            from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
            where x.demande_id = d.id), '[]'::jsonb))
        || jsonb_build_object(
          'devis_reponse', d.devis_reponse,
          'devis_repondu_le', d.devis_repondu_le,
          'depot', d.depot - 'par',
          'attente_piece', case when d.attente_piece_le is not null then jsonb_build_object(
            'depuis', d.attente_piece_le, 'arrivee', d.piece_arrivee_le, 'note', d.attente_piece_note) end,
          'acompte_attendu', d.acompte_le is null and public.acompte_du(d) > 0
            and d.statut not in ('en_cours', 'terminee', 'annulee'),
          'notes', case when public.infos_client_masquees(d) is null then coalesce((
            select jsonb_agg(jsonb_build_object('id', n.id, 'auteur', n.auteur, 'role', n.role, 'texte', n.texte,
              'le', n.cree_le, 'moi', n.auteur_id = (select auth.uid())) order by n.cree_le)
            from public.notes_dossiers n where n.demande_id = d.id), '[]'::jsonb) else '[]'::jsonb end,
          'option_choisie', case when d.devis_choix is not null then d.devis_options->(d.devis_choix - 1)->>'libelle' end,
          'options_en_attente', d.devis_options is not null and d.devis_choix is null,
          'controle', d.controle,
          'pieces_recuperees', coalesce((
            select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.nom, 'quantite', r.quantite, 'note', r.note,
              'statut', r.statut, 'le', r.propose_le) order by r.propose_le)
            from public.pieces_recuperees r where r.demande_id = d.id), '[]'::jsonb),
          'propositions', coalesce((
            select jsonb_agg(jsonb_build_object('id', p.id, 'constat', p.constat, 'materiel', p.materiel, 'statut', p.statut,
              'note', p.note, 'le', p.le, 'decide_le', p.decide_le) order by p.le desc)
            from public.propositions_devis p where p.demande_id = d.id), '[]'::jsonb),
          'difficultes', coalesce((
            select jsonb_agg(jsonb_build_object('id', x.id, 'type', x.type, 'texte', x.texte, 'le', x.cree_le,
              'reponse', x.reponse, 'regle_le', x.regle_le) order by x.cree_le desc)
            from public.difficultes_missions x where x.demande_id = d.id and x.prestataire_id = v_moi.id), '[]'::jsonb),
          'creneaux', coalesce((
            select jsonb_agg(jsonb_build_object('id', x.id, 'debut', x.debut, 'choisi', x.choisi) order by x.debut)
            from public.creneaux_missions x where x.demande_id = d.id and x.prestataire_id = v_moi.id), '[]'::jsonb),
          'prix_confirme', d.montant_confirme is not null,
          'ma_part', case
            when d.part_prestataire is not null then d.part_prestataire
            when d.montant_confirme is not null and d.demande_origine is null
              then public.part_apres_pieces(d.id, d.montant_confirme, coalesce(d.part_taux, v_moi.part_pourcent, 70))
          end)
        -- Contact direct ouvert (notes 0039 et 0045) : le numéro du client.
        || case when public.contact_direct_ouvert(d)
          then jsonb_build_object('telephone_client', d.telephone) else '{}'::jsonb end
        order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id), '[]'::jsonb)
  );

  select * into v_o from public.objectifs_techniciens where prestataire_id = v_moi.id and mois = v_mois;
  if found then
    v_r := v_r || jsonb_build_object('objectif', (
      select jsonb_build_object(
        'mois', v_mois, 'missions', v_o.missions, 'note_min', v_o.note_min, 'retours_max', v_o.retours_max,
        'faites', count(d.id), 'note', round(avg(v.note), 1),
        'retours', (select count(*) from public.demandes r join public.demandes og on og.id = r.demande_origine
          where og.prestataire_id = v_moi.id
            and date_trunc('month', r.creee_le at time zone 'Africa/Dakar')::date = v_mois))
      from public.demandes d
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id and d.statut = 'terminee' and d.demande_origine is null
        and date_trunc('month', coalesce(d.rapport_le, d.creee_le) at time zone 'Africa/Dakar')::date = v_mois));
  end if;
  return v_r;
end;
$$;

revoke all on function public.mes_missions() from public, anon, authenticated;
grant execute on function public.mes_missions() to authenticated;

-- =====================================================================
-- 5. Rapport lu par le client, une fois validé par l'équipe
-- =====================================================================

-- Sans difficultés, sans durée, sans nom de technicien : ce que le client doit savoir de l'intervention.
create or replace function public.rapport_dossier(p_code text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found or v_d.rapport_le is null or v_d.rapport_controle is distinct from 'valide' then
    return null;
  end if;
  return jsonb_build_object(
    'intervention_le', coalesce(v_d.rapport->>'intervention_le', v_d.arrivee_le::text, v_d.rapport_le::text),
    'valide_le', v_d.rapport_controle_le,
    'travaux', coalesce(v_d.rapport->>'travaux', ''),
    'equipements', coalesce(v_d.rapport->>'equipements', ''),
    'materiel', coalesce(v_d.rapport->>'materiel', ''),
    'recommandations', coalesce(v_d.rapport->>'observations', ''),
    'complement', coalesce(v_d.rapport->>'complement', ''),
    'complementaire', coalesce((v_d.rapport->>'complementaire')::boolean, false),
    'complementaire_texte', coalesce(v_d.rapport->>'complementaire_texte', ''),
    'pieces', coalesce((
      select jsonb_agg(jsonb_build_object('nom', p.nom, 'quantite', x.quantite) order by p.nom)
      from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
      where x.demande_id = v_d.id), '[]'::jsonb));
end;
$$;
revoke all on function public.rapport_dossier(text) from public;
grant execute on function public.rapport_dossier(text) to anon, authenticated;

-- Rapports à relire (réécrite) : en plus, réparation complémentaire conseillée et difficultés notées.
create or replace function public.admin_rapports_a_controler() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', d.code, 'rapport_le', d.rapport_le, 'etat', coalesce(d.rapport_controle, 'a_controler'),
      'complete_le', d.rapport_complete_le, 'technicien', c.nom,
      'complementaire', coalesce((d.rapport->>'complementaire')::boolean, false),
      'difficultes', coalesce(d.rapport->>'difficultes', '') <> '') order by d.rapport_le desc)
    from public.demandes d
    left join public.candidatures_prestataires c on c.id = d.prestataire_id
    where d.rapport_le is not null and d.rapport_le > now() - interval '60 days'
      and (d.rapport_controle is null or d.rapport_controle = 'a_completer')), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_rapports_a_controler() from public, anon;
grant execute on function public.admin_rapports_a_controler() to authenticated;
