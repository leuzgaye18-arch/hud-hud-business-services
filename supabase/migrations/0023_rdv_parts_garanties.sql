-- 0023 : rendez-vous datés, part des prestataires, garanties.
-- 1. Au devis, le client peut donner un moment souhaité (jour + matin/après-midi) ; l'équipe fixe
--    ensuite la date et l'heure exactes, que le client voit dans son suivi et le prestataire dans sa mission.
-- 2. Chaque prestataire a un pourcentage (70 % par défaut) : sa part est calculée quand la réparation
--    est encaissée ; l'équipe note les versements qu'elle lui fait.
-- 3. La garantie démarre quand le dossier passe « Terminée » (durée reprise du catalogue, modifiable) ;
--    pendant la garantie, le client peut signaler un problème : un dossier lié est créé, sans frais.

-- ---------- Outils ----------

-- « mardi 29 décembre 2026 à 10 h 00 », heure de Dakar (sans dépendre de la langue du serveur).
create or replace function public.date_fr(p_le timestamptz, p_heure boolean default true) returns text
language sql immutable
set search_path = ''
as $$
  select (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])[extract(isodow from l)::int]
    || ' ' || extract(day from l)::int
    || case when extract(day from l)::int = 1 then 'er' else '' end
    || ' ' || (array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month from l)::int]
    || ' ' || extract(year from l)::int
    || case when p_heure then ' à ' || to_char(l, 'HH24') || ' h ' || to_char(l, 'MI') else '' end
  from (select p_le at time zone 'Africa/Dakar' as l) x
$$;

-- « 28 000 »
create or replace function public.montant_fr(p_montant integer) returns text
language sql immutable
set search_path = ''
as $$
  select replace(to_char(p_montant, 'FM999,999,999'), ',', ' ')
$$;

-- ---------- 1. Rendez-vous ----------

alter table public.demandes
  add column if not exists rdv_souhait_jour date,
  add column if not exists rdv_souhait_moment text check (rdv_souhait_moment in ('matin', 'apres_midi')),
  add column if not exists rdv_le timestamptz;

drop function if exists public.creer_demande(text, text, text, text, text, text);

create function public.creer_demande(
  p_appareil text,
  p_zone text,
  p_telephone text,
  p_detail text,
  p_photo text,
  p_mode text default 'sur_place',
  p_jour date default null,
  p_moment text default ''
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_aujourdhui date := (now() at time zone 'Africa/Dakar')::date;
  v_telephone text := regexp_replace(p_telephone, '[^0-9+]', '', 'g');
  v_mode text := coalesce(nullif(trim(p_mode), ''), 'sur_place');
  v_moment text := nullif(trim(coalesce(p_moment, '')), '');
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

  -- Moment souhaité : facultatif, jamais pour un dépôt (le client vient aux heures d'ouverture).
  if v_mode = 'depot' or p_jour is null then
    p_jour := null;
    v_moment := null;
  elsif p_jour < v_aujourdhui or p_jour > v_aujourdhui + 60 then
    raise exception 'jour_invalide';
  elsif v_moment is not null and v_moment not in ('matin', 'apres_midi') then
    raise exception 'moment_invalide';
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
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max, mode,
     rdv_souhait_jour, rdv_souhait_moment)
  values
    (v_code, v_appareil.id, trim(p_zone), v_telephone, trim(coalesce(p_detail, '')), p_photo,
     v_appareil.estimation_min, v_appareil.estimation_max, v_mode, p_jour, v_moment);

  return v_code;
end;
$$;

revoke all on function public.creer_demande(text, text, text, text, text, text, date, text) from public;
grant execute on function public.creer_demande(text, text, text, text, text, text, date, text) to anon, authenticated;

-- p_le vide : rendez-vous retiré. Le texte du créneau suit, pour tous les écrans qui l'affichent déjà.
create function public.admin_rendez_vous(p_code text, p_le timestamptz) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_texte text;
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if p_le is not distinct from v_d.rdv_le then
    return;
  end if;
  if p_le is not null and (p_le < now() - interval '1 day' or p_le > now() + interval '1 year') then
    raise exception 'date_invalide';
  end if;

  update public.demandes set
    rdv_le = p_le,
    creneau = case when p_le is null then null else left(upper(left(public.date_fr(p_le), 1)) || substr(public.date_fr(p_le), 2), 80) end
  where id = v_d.id;

  v_texte := case
    when p_le is null then 'Rendez-vous annulé : nous vous recontactons pour en fixer un autre.'
    when v_d.mode = 'livraison' then 'Passage du livreur prévu le ' || public.date_fr(p_le) || '.'
    else 'Rendez-vous confirmé : ' || public.date_fr(p_le) || '.'
  end;
  if v_d.statut not in ('terminee', 'annulee') then
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
    values (v_d.id, 2, v_texte, clock_timestamp());
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'RENDEZ-VOUS', v_d.code, v_texte);
end;
$$;

revoke all on function public.admin_rendez_vous(text, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_rendez_vous(text, timestamptz) to authenticated;

-- ---------- 2. Part des prestataires ----------

alter table public.candidatures_prestataires
  add column if not exists part_pourcent smallint not null default 70 check (part_pourcent between 0 and 100);

alter table public.demandes
  add column if not exists part_prestataire integer check (part_prestataire is null or part_prestataire >= 0);

create table if not exists public.versements_prestataires (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  montant integer not null check (montant between 1 and 100000000),
  moyen text not null check (moyen in ('especes', 'wave', 'orange_money')),
  note text not null default '' check (char_length(note) <= 200),
  cree_le timestamptz not null default now()
);
create index if not exists versements_prestataire_idx on public.versements_prestataires (prestataire_id, cree_le);
alter table public.versements_prestataires enable row level security;
revoke all on public.versements_prestataires from anon, authenticated;

create function public.admin_part_prestataire(p_id uuid, p_pourcent integer) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_p public.candidatures_prestataires;
begin
  if p_pourcent is null or p_pourcent < 0 or p_pourcent > 100 then
    raise exception 'pourcent_invalide';
  end if;
  select * into v_p from public.candidatures_prestataires where id = p_id for update;
  if not found then
    raise exception 'prestataire_introuvable';
  end if;
  if v_p.part_pourcent = p_pourcent then
    return;
  end if;
  update public.candidatures_prestataires set part_pourcent = p_pourcent where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'PART PRESTATAIRE', v_p.nom,
    'Part du technicien : ' || p_pourcent || ' % des réparations encaissées (avant : ' || v_p.part_pourcent || ' %).');
end;
$$;

revoke all on function public.admin_part_prestataire(uuid, integer) from public, anon, authenticated;
grant execute on function public.admin_part_prestataire(uuid, integer) to authenticated;

create function public.admin_versement(p_id uuid, p_montant integer, p_moyen text, p_note text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_p public.candidatures_prestataires;
  v_note text := left(btrim(coalesce(p_note, '')), 200);
begin
  if p_moyen is null or p_moyen not in ('especes', 'wave', 'orange_money') then
    raise exception 'moyen_invalide';
  end if;
  if p_montant is null or p_montant < 1 or p_montant > 100000000 then
    raise exception 'montant_invalide';
  end if;
  select * into v_p from public.candidatures_prestataires where id = p_id;
  if not found then
    raise exception 'prestataire_introuvable';
  end if;
  insert into public.versements_prestataires (prestataire_id, montant, moyen, note)
  values (p_id, p_montant, p_moyen, v_note);
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'VERSEMENT', v_p.nom,
    'Versement au technicien : ' || public.montant_fr(p_montant) || ' FCFA (' ||
    case p_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end || ').' ||
    case when v_note <> '' then ' ' || v_note else '' end);
end;
$$;

revoke all on function public.admin_versement(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.admin_versement(uuid, integer, text, text) to authenticated;

create function public.admin_supprimer_versement(p_versement uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_v public.versements_prestataires;
  v_presta text;
begin
  delete from public.versements_prestataires where id = p_versement returning * into v_v;
  if not found then
    raise exception 'versement_introuvable';
  end if;
  select nom into v_presta from public.candidatures_prestataires where id = v_v.prestataire_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'VERSEMENT', coalesce(v_presta, 'Prestataire'),
    'Versement de ' || public.montant_fr(v_v.montant) || ' FCFA supprimé (saisie erronée).');
end;
$$;

revoke all on function public.admin_supprimer_versement(uuid) from public, anon, authenticated;
grant execute on function public.admin_supprimer_versement(uuid) to authenticated;

-- Encaissement de la réparation (0022) : la part du technicien est fixée au moment de l'encaissement.
create or replace function public.admin_paiement(p_code text, p_moyen text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_rang integer;
  v_numero text;
  v_pourcent integer;
  v_part integer;
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_moyen is not distinct from v_d.paiement_moyen then
    return;
  end if;
  if v_moyen is not null and (v_d.statut <> 'terminee' or v_d.montant_confirme is null) then
    raise exception 'paiement_impossible';
  end if;

  v_numero := v_d.recu_numero;
  if v_moyen is not null and v_numero is null then
    insert into public.compteurs_recus as c values (v_annee, 1)
    on conflict (annee) do update set dernier = c.dernier + 1
    returning dernier into v_rang;
    v_numero := 'REC-' || v_annee || '-' || lpad(v_rang::text, 4, '0');
  end if;

  if v_moyen is not null and v_d.prestataire_id is not null then
    select part_pourcent into v_pourcent from public.candidatures_prestataires where id = v_d.prestataire_id;
    v_part := case
      when v_d.paiement_moyen is not null and v_d.part_prestataire is not null then v_d.part_prestataire
      else round(v_d.montant_confirme * coalesce(v_pourcent, 70) / 100.0)
    end;
  end if;

  update public.demandes set
    paiement_moyen = v_moyen,
    paiement_le = case
      when v_moyen is null then null
      when v_d.paiement_moyen is not null then v_d.paiement_le
      else now()
    end,
    recu_numero = v_numero,
    part_prestataire = v_part
  where id = v_d.id;

  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'PAIEMENT', v_d.code, case
    when v_moyen is null then 'Encaissement de l''intervention annulé.'
    else 'Intervention encaissée : ' || public.montant_fr(v_d.montant_confirme) || ' FCFA (' ||
      case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end ||
      '). Reçu ' || v_numero || '.' ||
      case when v_part is not null then ' Part du technicien : ' || public.montant_fr(v_part) || ' FCFA.' else '' end
  end);
end;
$$;

-- ---------- 3. Garanties ----------

alter table public.demandes
  add column if not exists garantie_debut date,
  add column if not exists garantie_mois smallint check (garantie_mois is null or garantie_mois between 0 and 60),
  add column if not exists demande_origine uuid references public.demandes (id) on delete set null;

create index if not exists demandes_origine_idx on public.demandes (demande_origine) where demande_origine is not null;

-- Durée lue dans le catalogue (« 3 mois », « 12 mois matériel & pose », « 1 an »…) ; 3 mois à défaut.
create or replace function public.garantie_mois_de(p_service text) returns smallint
language plpgsql stable
set search_path = ''
as $$
declare
  v_texte text;
  v_m text[];
begin
  select garantie into v_texte from public.services_site
  where nom = p_service
     or (p_service = 'Réseau et Wi-Fi' and nom ilike '%réseau%')
     or (p_service = 'Vidéosurveillance' and nom ilike '%caméra%')
     or (p_service ilike 'Domotique%' and nom ilike 'Domotique%')
  order by (nom = p_service) desc
  limit 1;
  v_m := regexp_match(coalesce(v_texte, ''), '(\d+)\s*mois', 'i');
  if v_m is not null then
    return least(v_m[1]::int, 60);
  end if;
  v_m := regexp_match(coalesce(v_texte, ''), '(\d+)\s*an', 'i');
  if v_m is not null then
    return least(v_m[1]::int * 12, 60);
  end if;
  return 3;
end;
$$;

create or replace function public.demarrer_garantie() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.statut = 'terminee' and old.statut is distinct from 'terminee'
     and new.garantie_debut is null and new.demande_origine is null then
    new.garantie_debut := (now() at time zone 'Africa/Dakar')::date;
    new.garantie_mois := public.garantie_mois_de((select service from public.appareils where id = new.appareil_id));
  end if;
  return new;
end;
$$;

revoke all on function public.demarrer_garantie() from public, anon, authenticated;

drop trigger if exists demandes_demarrer_garantie on public.demandes;
create trigger demandes_demarrer_garantie before update of statut on public.demandes
  for each row execute function public.demarrer_garantie();

create function public.admin_garantie(p_code text, p_mois integer) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
begin
  if p_mois is null or p_mois < 0 or p_mois > 60 then
    raise exception 'duree_invalide';
  end if;
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.garantie_debut is null then
    raise exception 'garantie_non_demarree';
  end if;
  if v_d.garantie_mois = p_mois then
    return;
  end if;
  update public.demandes set garantie_mois = p_mois where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'GARANTIE', v_d.code, case when p_mois = 0 then 'Intervention sans garantie.'
    else 'Garantie : ' || p_mois || ' mois, jusqu''au ' ||
      public.date_fr((v_d.garantie_debut + make_interval(months => p_mois))::timestamp at time zone 'Africa/Dakar', false) || '.' end);
end;
$$;

revoke all on function public.admin_garantie(text, integer) from public, anon, authenticated;
grant execute on function public.admin_garantie(text, integer) to authenticated;

-- Le client (qui détient le code de suivi) signale un problème pendant la garantie : dossier lié, sans frais.
create function public.signaler_garantie(p_code text, p_detail text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_detail text := left(btrim(coalesce(p_detail, '')), 800);
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_numero integer;
  v_code text;
begin
  if char_length(v_detail) < 5 then
    raise exception 'detail_trop_court';
  end if;
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee
  for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut <> 'terminee' or v_d.garantie_debut is null or coalesce(v_d.garantie_mois, 0) = 0
     or (now() at time zone 'Africa/Dakar')::date > v_d.garantie_debut + make_interval(months => v_d.garantie_mois) then
    raise exception 'hors_garantie';
  end if;
  if exists (
    select 1 from public.demandes
    where demande_origine = v_d.id and statut not in ('terminee', 'annulee')
  ) then
    raise exception 'retour_deja_ouvert';
  end if;

  insert into public.compteurs_demandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;
  v_code := 'HH-' || v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0')
    || '-' || public.suffixe_aleatoire();

  insert into public.demandes
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max, mode,
     demande_origine, prestataire_id, compte_id)
  values
    (v_code, v_d.appareil_id, v_d.zone, v_d.telephone,
     left('Retour sous garantie (dossier ' || split_part(v_d.code, '-', 1) || '-' || split_part(v_d.code, '-', 2) || '-' ||
       split_part(v_d.code, '-', 3) || ') : ' || v_detail, 1000),
     -- Pas de nouvelle photo : un repère unique tient la place exigée par la table.
     'garantie/' || v_code, 0, 0, v_d.mode, v_d.id, null, v_d.compte_id);

  return v_code;
end;
$$;

revoke all on function public.signaler_garantie(text, text) from public;
grant execute on function public.signaler_garantie(text, text) to anon, authenticated;

-- ---------- Lecture administration ----------

create or replace function public.admin_donnees() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  return jsonb_build_object(
    'nom', v_nom,
    'demandes', coalesce((
      select jsonb_agg(to_jsonb(d) - 'id' - 'appareil_id' - 'demande_origine' || jsonb_build_object(
        'appareil', a.nom, 'service', a.service, 'note', v.note, 'commentaire', v.commentaire,
        'avis_prenom', v.prenom, 'avis_accord', v.accord_publication, 'avis_publie', v.publie, 'avis_le', v.cree_le,
        'retour_de', o.code
      ) order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id
      left join public.demandes o on o.id = d.demande_origine), '[]'),
    'commandes', coalesce((
      select jsonb_agg(to_jsonb(c) - 'id' || jsonb_build_object('lignes', (
        select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'quantite', l.quantite))
        from public.lignes_commande l where l.commande_id = c.id)
      ) order by c.creee_le desc)
      from public.commandes c), '[]'),
    'prestataires', coalesce((
      select jsonb_agg(to_jsonb(p) || (
        select jsonb_build_object(
          'terminees', count(*), 'volume', coalesce(sum(d.montant_confirme), 0), 'note', round(avg(v.note), 1),
          'gagne', coalesce(sum(d.part_prestataire), 0))
        from public.demandes d
        left join public.avis_demandes v on v.demande_id = d.id
        where d.prestataire_id = p.id and d.statut = 'terminee'
      ) || jsonb_build_object('recu', (
        select coalesce(sum(montant), 0) from public.versements_prestataires w where w.prestataire_id = p.id)
      ) order by p.creee_le desc)
      from public.candidatures_prestataires p), '[]'),
    'versements', coalesce((
      select jsonb_agg(to_jsonb(w) order by w.cree_le desc) from public.versements_prestataires w), '[]'),
    'journal', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.id desc) from public.journal_admin j), '[]')
  );
end;
$$;

-- ---------- Suivi public : rendez-vous, garantie, retour ----------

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
  v_fin date;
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
  v_fin := case when v_d.garantie_debut is not null and coalesce(v_d.garantie_mois, 0) > 0
    then (v_d.garantie_debut + make_interval(months => v_d.garantie_mois))::date end;

  return jsonb_build_object(
    'code', v_d.code,
    'statut', v_d.statut,
    'mode', v_d.mode,
    'pris_en_charge', v_d.pris_en_charge_le is not null,
    'restitue', v_d.restitue,
    'zone', v_d.zone,
    'creneau', coalesce(v_d.creneau, 'Créneau à confirmer'),
    'rdv_le', v_d.rdv_le,
    'service', v_a.service,
    'appareil', v_a.nom,
    'estimation_min', v_d.estimation_min,
    'estimation_max', v_d.estimation_max,
    'montant_confirme', v_d.montant_confirme,
    'creee_le', v_d.creee_le,
    'journal', jsonb_build_array(jsonb_build_object(
      'date', to_char(v_d.creee_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
      'etape', 1,
      'texte', case when v_d.demande_origine is not null
        then 'Retour sous garantie reçu par Hud Hud. Sans frais : nous vous recontactons très vite.'
        else 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.' end
    )) || v_events,
    'note', v_note,
    'recu', case when v_d.paiement_moyen is not null then jsonb_build_object(
      'numero', v_d.recu_numero,
      'le', v_d.paiement_le,
      'moyen', v_d.paiement_moyen,
      'montant', v_d.montant_confirme,
      'frais_livraison', case when v_d.frais_livraison_moyen is not null then jsonb_build_object(
        'montant', v_d.frais_livraison_montant,
        'moyen', v_d.frais_livraison_moyen,
        'le', v_d.frais_livraison_payes_le) end
    ) end,
    'garantie', case when v_fin is not null then jsonb_build_object(
      'mois', v_d.garantie_mois,
      'jusqu_au', v_fin,
      'active', (now() at time zone 'Africa/Dakar')::date <= v_fin) end,
    'retour_garantie', v_d.demande_origine is not null,
    -- Retour déjà ouvert sur ce dossier : le client suit celui-là au lieu d'en créer un autre.
    'retour_ouvert', (select r.code from public.demandes r
      where r.demande_origine = v_d.id and r.statut not in ('terminee', 'annulee')
      order by r.creee_le desc limit 1)
  );
end;
$$;

-- ---------- Missions du prestataire : sa part, ses versements, le rendez-vous ----------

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
        -- « Rémunérations » : sa part des réparations encaissées, et non plus le prix payé par le client.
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
    'missions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', d.code,
        'creee_le', d.creee_le,
        'service', a.service,
        'appareil', a.nom,
        'zone', d.zone,
        'detail', d.detail,
        'creneau', d.creneau,
        'rdv_le', d.rdv_le,
        'estimation_min', d.estimation_min,
        'estimation_max', d.estimation_max,
        'montant_confirme', d.montant_confirme,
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
