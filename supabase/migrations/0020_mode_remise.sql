-- 0020 : comment l'appareil arrive chez Hud Hud.
--  - sur_place : le technicien se déplace (entreprises, installations Wi-Fi, caméras, domotique, onduleur) ;
--  - livraison : un livreur choisi par l'équipe récupère l'appareil (2 500 FCFA payés par le client, retour offert) ;
--  - depot     : le client dépose l'appareil à l'atelier (Pikine-Icotaf Texaco) et vient le récupérer.
-- Le client garde un suivi en 4 étapes ; seules les phrases changent selon le mode.
-- Les demandes existantes deviennent « sur_place » : rien ne change pour elles.

alter table public.demandes
  add column if not exists mode text not null default 'sur_place'
    check (mode in ('sur_place', 'livraison', 'depot')),
  add column if not exists pris_en_charge_le timestamptz;

-- ---------- Phrases du suivi selon le mode ----------

create or replace function public.texte_fin_mission(p_mode text) returns text
language sql immutable
set search_path = ''
as $$
  select case p_mode
    when 'livraison' then 'Réparation terminée et contrôlée : votre appareil va vous être livré, sans frais.'
    when 'depot' then 'Réparation terminée et contrôlée : votre appareil est prêt à récupérer à l’atelier Hud Hud (Pikine-Icotaf Texaco).'
    else 'Intervention terminée et contrôlée par Hud Hud.'
  end
$$;

-- ---------- Création de la demande (avec le mode) ----------

drop function if exists public.creer_demande(text, text, text, text, text);

create function public.creer_demande(
  p_appareil text,
  p_zone text,
  p_telephone text,
  p_detail text,
  p_photo text,
  p_mode text default 'sur_place'
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_telephone text := regexp_replace(p_telephone, '[^0-9+]', '', 'g');
  v_mode text := coalesce(nullif(trim(p_mode), ''), 'sur_place');
  v_appareil public.appareils;
  v_numero integer;
  v_code text;
begin
  select * into v_appareil from public.appareils where id = p_appareil;
  if not found then
    raise exception 'appareil_inconnu';
  end if;

  if v_mode not in ('sur_place', 'livraison', 'depot') then
    raise exception 'mode_invalide';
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
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max, mode)
  values
    (v_code, v_appareil.id, trim(p_zone), v_telephone, trim(coalesce(p_detail, '')), p_photo,
     v_appareil.estimation_min, v_appareil.estimation_max, v_mode);

  return v_code;
end;
$$;

revoke all on function public.creer_demande(text, text, text, text, text, text) from public;
grant execute on function public.creer_demande(text, text, text, text, text, text) to anon, authenticated;

-- ---------- Suivi public : le mode en plus ----------

create or replace function public.consulter_dossier(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_a public.appareils;
  v_events jsonb;
  v_note smallint;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    return null;
  end if;

  select * into v_a from public.appareils where id = v_d.appareil_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', to_char(e.cree_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
    'etape', e.etape,
    'texte', e.texte
  ) order by e.cree_le), '[]')
  into v_events
  from public.suivi_evenements e
  where e.demande_id = v_d.id;

  select note into v_note from public.avis_demandes where demande_id = v_d.id;

  return jsonb_build_object(
    'code', v_d.code,
    'statut', v_d.statut,
    'mode', v_d.mode,
    'pris_en_charge', v_d.pris_en_charge_le is not null,
    'restitue', v_d.restitue,
    'zone', v_d.zone,
    'creneau', coalesce(v_d.creneau, 'Créneau à confirmer'),
    'service', v_a.service,
    'appareil', v_a.nom,
    'estimation_min', v_d.estimation_min,
    'estimation_max', v_d.estimation_max,
    'montant_confirme', v_d.montant_confirme,
    'creee_le', v_d.creee_le,
    'journal', jsonb_build_array(jsonb_build_object(
      'date', to_char(v_d.creee_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
      'etape', 1,
      'texte', 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.'
    )) || v_events,
    'note', v_note
  );
end;
$$;

-- ---------- Missions du prestataire : le mode en plus ----------

create or replace function public.mes_missions() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  return jsonb_build_object(
    'prestataire', (
      select jsonb_build_object(
        'id', v_moi.id,
        'nom', v_moi.nom,
        'experience', v_moi.experience,
        'specialites', to_jsonb(v_moi.specialites),
        'zones', to_jsonb(v_moi.zones),
        'dispo', v_moi.dispo,
        'terminees', count(*),
        'volume', coalesce(sum(d.montant_confirme), 0),
        'note', round(avg(v.note), 1))
      from public.demandes d
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id and d.statut = 'terminee'),
    'missions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', d.code,
        'creee_le', d.creee_le,
        'service', a.service,
        'appareil', a.nom,
        'zone', d.zone,
        'detail', d.detail,
        'creneau', d.creneau,
        'estimation_min', d.estimation_min,
        'estimation_max', d.estimation_max,
        'montant_confirme', d.montant_confirme,
        'statut', d.statut,
        'mode', d.mode,
        'pris_en_charge_le', d.pris_en_charge_le,
        'instructions', d.instructions,
        'en_route', d.en_route,
        'arrivee_le', d.arrivee_le,
        'taches', d.taches,
        'rapport', d.rapport,
        'rapport_le', d.rapport_le,
        'note', v.note,
        'commentaire', v.commentaire
      ) order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id), '[]'::jsonb)
  );
end;
$$;

-- ---------- Actions du prestataire selon le mode ----------
-- Sur place : en_route puis arrivee. Atelier (livraison, dépôt) : commencer, une fois l'appareil arrivé.

create or replace function public.prestataire_agir(p_code text, p_action text, p_valeurs jsonb default '{}')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_texte text;
  v_motif text := trim(coalesce(p_valeurs->>'motif', ''));
  v_rapport jsonb;
begin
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
    update public.demandes set statut = 'terminee', rapport = v_rapport, rapport_le = now() where id = v_d.id;
    update public.candidatures_prestataires set dispo = 'disponible' where id = v_moi.id and dispo = 'intervention';
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 4, public.texte_fin_mission(v_d.mode), clock_timestamp());
    v_texte := 'Rapport d’intervention envoyé. Mission terminée.';

  elsif p_action in ('accepter', 'refuser', 'en_route', 'arrivee', 'commencer', 'taches', 'brouillon', 'terminer') then
    raise exception 'etape_invalide';
  else
    raise exception 'action_inconnue';
  end if;

  if v_texte is not null then
    insert into public.journal_admin (acteur, action, cible, details)
      values (v_moi.nom, 'MISE À JOUR INTERVENTION', v_d.code, v_texte);
  end if;
end;
$$;

-- ---------- Administration : fin et restitution selon le mode ----------

create or replace function public.admin_maj_demande(p_code text, p_changement jsonb, p_texte text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_avant public.demandes;
  v_apres public.demandes;
  v_etape integer;
  v_message text;
begin
  select * into v_avant from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;

  update public.demandes set
    statut = coalesce(p_changement->>'statut', statut),
    montant_confirme = case when p_changement ? 'montant' then (p_changement->>'montant')::integer else montant_confirme end,
    prestataire_id = case when p_changement ? 'prestataire' then (p_changement->>'prestataire')::uuid else prestataire_id end,
    instructions = coalesce(p_changement->>'instructions', instructions),
    publication_bloquee = coalesce((p_changement->>'publication_bloquee')::boolean, publication_bloquee),
    restitue = coalesce((p_changement->>'restitue')::boolean, restitue)
  where id = v_avant.id
  returning * into v_apres;

  if v_apres.prestataire_id is distinct from v_avant.prestataire_id
    and v_apres.prestataire_id is not null
    and not exists (
      select 1 from public.candidatures_prestataires
      where id = v_apres.prestataire_id and statut = 'acceptee')
  then
    raise exception 'prestataire_non_valide';
  end if;

  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'MISE À JOUR INTERVENTION', v_avant.code, coalesce(p_texte, ''));

  -- Ce que le client lit dans son suivi. Les notes internes n'y vont jamais.
  if v_apres.montant_confirme is distinct from v_avant.montant_confirme and v_apres.montant_confirme is not null then
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values
      (v_avant.id, 2, 'Tarif confirmé : ' || replace(to_char(v_apres.montant_confirme, 'FM999,999,999'), ',', ' ') || ' FCFA.', clock_timestamp());
  end if;

  if v_apres.statut <> v_avant.statut then
    select e, m into v_etape, v_message from (values
      ('affectee', 2, 'Un technicien Hud Hud est affecté à votre dossier.'),
      ('diagnostic', 2, 'Le diagnostic de votre appareil est en cours.'),
      ('en_cours', 3, 'L’intervention est en cours.'),
      ('suspendue', 2, 'L’intervention est suspendue. Notre équipe vous contacte.'),
      ('terminee', 4, public.texte_fin_mission(v_apres.mode)),
      ('annulee', 1, 'La demande est annulée.')
    ) t (s, e, m) where s = v_apres.statut;
    if found then
      insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values (v_avant.id, v_etape, v_message, clock_timestamp());
    end if;
  end if;

  -- Appareil rendu au client (atelier) : dernière phrase du suivi.
  if v_apres.restitue and not v_avant.restitue and v_apres.mode <> 'sur_place' then
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values (v_avant.id, 4,
      case v_apres.mode
        when 'livraison' then 'Votre appareil réparé vous a été livré. Merci de votre confiance.'
        else 'Appareil récupéré à l’atelier. Merci de votre confiance.'
      end, clock_timestamp());
  end if;
end;
$$;

-- L'appareil est arrivé à l'atelier (récupéré par le livreur, ou déposé par le client).
create function public.admin_prise_en_charge(p_code text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.mode = 'sur_place' or v_d.pris_en_charge_le is not null
    or v_d.statut in ('en_cours', 'terminee', 'annulee') then
    raise exception 'etape_invalide';
  end if;

  update public.demandes set pris_en_charge_le = now() where id = v_d.id;
  insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values (v_d.id, 2,
    case v_d.mode
      when 'livraison' then 'Le livreur a récupéré votre appareil. Direction l’atelier Hud Hud.'
      else 'Votre appareil est bien déposé à l’atelier Hud Hud.'
    end, clock_timestamp());
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'MISE À JOUR INTERVENTION', v_d.code,
    case v_d.mode when 'livraison' then 'Appareil récupéré par le livreur.' else 'Appareil déposé à l’atelier.' end);
end;
$$;

revoke all on function public.texte_fin_mission(text) from public, anon, authenticated;
revoke all on function public.admin_prise_en_charge(text) from public, anon, authenticated;
grant execute on function public.admin_prise_en_charge(text) to authenticated;
