-- Espace prestataire : les missions confiées par l'administration, suivies par le prestataire connecté avec Google.
-- À exécuter une seule fois après 0007_boutique.sql.
-- Le prestataire ne voit que ses missions, sans le nom, le numéro ni la photo du client.

alter table public.demandes
  add column en_route boolean not null default false,
  add column arrivee_le timestamptz,
  add column taches jsonb not null default '[]',
  add column rapport jsonb,
  add column rapport_le timestamptz;

alter table public.candidatures_prestataires
  add column dispo text not null default 'disponible'
    check (dispo in ('disponible', 'occupe', 'intervention', 'indisponible', 'conge'));

-- Le profil prestataire validé relié au compte connecté (migration 0005), sinon refus.
create function public.mon_prestataire() returns public.candidatures_prestataires
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v public.candidatures_prestataires;
begin
  select c.* into v
  from public.profils p
  join public.candidatures_prestataires c on c.id = p.prestataire_id
  where p.user_id = (select auth.uid()) and c.statut = 'acceptee';
  if not found then
    raise exception 'acces_refuse';
  end if;
  return v;
end;
$$;

-- ---------- Lecture ----------

create function public.mes_missions() returns jsonb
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

-- ---------- Actions sur une mission ----------
-- accepter, refuser (motif), en_route, arrivee, taches, brouillon, terminer (rapport).
-- Chaque étape n'est possible qu'au bon moment ; l'administration la voit dans l'historique du dossier.

create function public.prestataire_agir(p_code text, p_action text, p_valeurs jsonb default '{}')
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

  elsif p_action = 'en_route' and v_d.statut = 'affectee' then
    update public.demandes set en_route = true where id = v_d.id;
    v_texte := 'Prestataire en route vers le client.';

  elsif p_action = 'arrivee' and v_d.statut = 'affectee' and v_d.en_route then
    update public.demandes set statut = 'en_cours', arrivee_le = now() where id = v_d.id;
    update public.candidatures_prestataires set dispo = 'intervention' where id = v_moi.id;
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, 3, 'L’intervention est en cours.', clock_timestamp());
    v_texte := 'Arrivée sur site confirmée.';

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
      values (v_d.id, 4, 'Intervention terminée et contrôlée par Hud Hud.', clock_timestamp());
    v_texte := 'Rapport d’intervention envoyé. Mission terminée.';

  elsif p_action in ('accepter', 'refuser', 'en_route', 'arrivee', 'taches', 'brouillon', 'terminer') then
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

-- Statut de disponibilité et zones couvertes, visibles par l'administration.
create function public.prestataire_disponibilite(p_dispo text, p_zones text[]) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if coalesce(array_length(p_zones, 1), 0) not between 1 and 20
    or exists (select 1 from unnest(p_zones) z where char_length(z) not between 1 and 60) then
    raise exception 'zones_invalides';
  end if;
  update public.candidatures_prestataires set dispo = p_dispo, zones = p_zones where id = v_moi.id;
end;
$$;

revoke all on function public.mon_prestataire, public.mes_missions, public.prestataire_agir,
  public.prestataire_disponibilite from public, anon, authenticated;
grant execute on function public.mes_missions, public.prestataire_agir, public.prestataire_disponibilite to authenticated;
