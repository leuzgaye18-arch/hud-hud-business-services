-- 0037 : devis en six états (Figma page 03, « Phase 4 · Pilotage et devis »).
-- À exécuter une seule fois après 0036_passeport_corrections.sql.
--   Brouillon → En attente de Hud Hud → En attente du client → Accepté / Refusé / Expiré.
--   * le technicien envoie une proposition technique (constat, matériel) sans aucun prix ;
--   * le gérant seul fixe le prix, met en brouillon, valide et envoie (la secrétaire n'a pas accès à l'argent) ;
--   * un devis envoyé reste valable 15 jours ; ensuite le client ne peut plus l'accepter.
-- Le prix envoyé reste montant_confirme : paiements, parts, acompte et factures ne changent pas.

-- ============================================================================
-- 1. Colonnes du dossier
-- ============================================================================

alter table public.demandes
  -- Date d'envoi au client du prix en cours (null pour les anciens dossiers : ils n'expirent pas).
  add column if not exists devis_envoye_le timestamptz,
  -- Prix préparé par le gérant, pas encore envoyé : {"montant": 45000, "note": "…", "par": "…", "le": "…"}.
  add column if not exists devis_brouillon jsonb;

-- Le prix d'un dossier ne change que par le gérant ; la date d'envoi suit chaque nouveau prix de l'équipe.
-- Le choix d'une option par le client (choisir_devis) change aussi le prix : ce n'est pas un nouvel envoi.
create function public.demandes_envoi_devis() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Le client qui choisit une option (devis_choix) n'envoie pas de devis, même depuis un navigateur de l'équipe.
  if new.devis_choix is not null and new.devis_choix is distinct from old.devis_choix then
    return new;
  end if;
  if new.montant_confirme is distinct from old.montant_confirme and public.est_administrateur() then
    if public.mon_role_admin() is distinct from 'gerant' then
      raise exception 'reserve_gerant';
    end if;
    new.devis_envoye_le := case when new.montant_confirme is null then null else now() end;
    new.devis_brouillon := null;
  end if;
  return new;
end;
$$;
create trigger demandes_envoi_devis before update of montant_confirme on public.demandes
  for each row execute function public.demandes_envoi_devis();
revoke all on function public.demandes_envoi_devis() from public, anon, authenticated;

-- Options et lignes de devis : même règle que le prix.
create function public.demandes_devis_gerant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.devis_choix is not null and new.devis_choix is distinct from old.devis_choix then
    return new;
  end if;
  if (new.devis_options is distinct from old.devis_options or new.devis_lignes is distinct from old.devis_lignes
      or new.devis_brouillon is distinct from old.devis_brouillon)
    and public.est_administrateur() and public.mon_role_admin() is distinct from 'gerant' then
    raise exception 'reserve_gerant';
  end if;
  return new;
end;
$$;
create trigger demandes_devis_gerant before update of devis_options, devis_lignes, devis_brouillon on public.demandes
  for each row execute function public.demandes_devis_gerant();
revoke all on function public.demandes_devis_gerant() from public, anon, authenticated;

-- Propositions techniques (section 3) : la table vient d'abord, l'état du devis s'en sert.
create table public.propositions_devis (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  prestataire_id uuid references public.candidatures_prestataires (id) on delete set null,
  par text not null default '',
  constat text not null check (char_length(constat) between 5 and 1500),
  materiel text not null default '' check (char_length(materiel) <= 1000),
  -- attente : chez Hud Hud ; correction : renvoyée au technicien ; validee : prix envoyé au client ; refusee.
  statut text not null default 'attente' check (statut in ('attente', 'correction', 'validee', 'refusee')),
  note text not null default '' check (char_length(note) <= 500),
  le timestamptz not null default now(),
  decide_par text,
  decide_le timestamptz
);
create index propositions_devis_demande_idx on public.propositions_devis (demande_id, le desc);
-- Une seule proposition à l'étude par dossier.
create unique index propositions_devis_attente_idx on public.propositions_devis (demande_id) where statut = 'attente';

alter table public.propositions_devis enable row level security;
revoke all on public.propositions_devis from anon, authenticated;

-- ============================================================================
-- 2. État du devis
-- ============================================================================

-- 15 jours de validité.
create function public.devis_valable_jusqu(p_d public.demandes) returns timestamptz
language sql stable set search_path = '' as $$
  select p_d.devis_envoye_le + interval '15 days';
$$;

-- Tant que le travail n'a pas commencé, un devis sans réponse attend le client, puis expire.
create function public.devis_expire(p_d public.demandes) returns boolean
language sql stable set search_path = '' as $$
  select p_d.montant_confirme is not null and p_d.devis_reponse is null and p_d.devis_envoye_le is not null
    and p_d.statut in ('recue', 'attente', 'sollicite', 'affectee', 'diagnostic', 'suspendue')
    and now() > public.devis_valable_jusqu(p_d);
$$;

-- brouillon, attente_hudhud, attente_client, accepte, refuse, expire ; null sans devis en cours.
create function public.devis_etat(p_d public.demandes) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.propositions_devis p where p.demande_id = p_d.id and p.statut = 'attente') then 'attente_hudhud'
    when p_d.devis_brouillon is not null then 'brouillon'
    when p_d.devis_reponse = 'acceptee' then 'accepte'
    when p_d.devis_reponse = 'refusee' then 'refuse'
    when public.devis_expire(p_d) then 'expire'
    when p_d.montant_confirme is not null and p_d.devis_envoye_le is not null
      and p_d.statut in ('recue', 'attente', 'sollicite', 'affectee', 'diagnostic', 'suspendue') then 'attente_client'
  end;
$$;

-- ============================================================================
-- 3. Propositions techniques (technicien → Hud Hud), sans prix
-- ============================================================================


-- Le technicien propose sur une mission qui lui est confiée et pas encore terminée.
-- Une proposition déjà à l'étude est remplacée ; une demande de correction appelle une nouvelle proposition.
create function public.prestataire_proposer_devis(p_code text, p_constat text, p_materiel text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_constat text := left(btrim(coalesce(p_constat, '')), 1500);
  v_materiel text := left(btrim(coalesce(p_materiel, '')), 1000);
  v_id uuid;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found or v_d.prestataire_id is distinct from v_moi.id then
    raise exception 'mission_introuvable';
  end if;
  if v_d.statut not in ('affectee', 'diagnostic', 'en_cours', 'suspendue') then
    raise exception 'mission_close';
  end if;
  if char_length(v_constat) < 5 then
    raise exception 'constat_requis';
  end if;
  update public.propositions_devis set constat = v_constat, materiel = v_materiel, le = now(), par = v_moi.nom
  where demande_id = v_d.id and statut = 'attente'
  returning id into v_id;
  if v_id is null then
    insert into public.propositions_devis (demande_id, prestataire_id, par, constat, materiel)
    values (v_d.id, v_moi.id, v_moi.nom, v_constat, v_materiel)
    returning id into v_id;
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi.nom, 'PROPOSITION DEVIS', v_d.code, 'Proposition technique envoyée à Hud Hud.');
  return v_id;
end;
$$;
revoke all on function public.prestataire_proposer_devis(text, text, text) from public, anon, authenticated;
grant execute on function public.prestataire_proposer_devis(text, text, text) to authenticated;

-- Gérant : valider (prix fixé et envoyé au client), demander une correction (note obligatoire) ou refuser.
create function public.admin_decider_proposition(p_id uuid, p_decision text, p_note text default '', p_montant integer default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_p public.propositions_devis;
  v_code text;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  select * into v_p from public.propositions_devis where id = p_id for update;
  if not found then
    raise exception 'proposition_introuvable';
  end if;
  if v_p.statut <> 'attente' then
    raise exception 'proposition_deja_traitee';
  end if;
  select code into v_code from public.demandes where id = v_p.demande_id;
  if p_decision = 'valider' then
    if p_montant is null or p_montant < 1 or p_montant > 10000000 then
      raise exception 'montant_requis';
    end if;
    update public.propositions_devis set statut = 'validee', note = v_note, decide_par = v_nom, decide_le = now() where id = p_id;
    -- Même prix qu'avant : on renvoie quand même (nouvelle date d'envoi, nouvelle réponse attendue).
    update public.demandes set montant_confirme = null where id = v_p.demande_id and montant_confirme = p_montant;
    perform public.admin_maj_demande(v_code, jsonb_build_object('montant', p_montant), 'Devis validé et envoyé au client');
  elsif p_decision = 'corriger' then
    if char_length(v_note) < 3 then
      raise exception 'note_requise';
    end if;
    update public.propositions_devis set statut = 'correction', note = v_note, decide_par = v_nom, decide_le = now() where id = p_id;
  elsif p_decision = 'refuser' then
    update public.propositions_devis set statut = 'refusee', note = v_note, decide_par = v_nom, decide_le = now() where id = p_id;
  else
    raise exception 'decision_inconnue';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'PROPOSITION DEVIS', v_code, case p_decision
    when 'valider' then 'Proposition validée, devis envoyé au client.'
    when 'corriger' then 'Correction demandée au technicien.'
    else 'Proposition refusée.' end);
end;
$$;
revoke all on function public.admin_decider_proposition(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.admin_decider_proposition(uuid, text, text, integer) to authenticated;

-- ============================================================================
-- 4. Brouillon et envoi (gérant)
-- ============================================================================

-- Montant null : le brouillon est effacé.
create function public.admin_devis_brouillon(p_code text, p_montant integer, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut in ('terminee', 'annulee') then
    raise exception 'devis_clos';
  end if;
  if p_montant is not null and (p_montant < 1 or p_montant > 10000000) then
    raise exception 'montant_requis';
  end if;
  update public.demandes set devis_brouillon = case when p_montant is null then null else jsonb_build_object(
    'montant', p_montant, 'note', left(btrim(coalesce(p_note, '')), 300), 'par', v_nom, 'le', now()) end
  where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'DEVIS', v_d.code, case when p_montant is null then 'Brouillon de devis effacé.' else 'Brouillon de devis enregistré.' end);
end;
$$;
revoke all on function public.admin_devis_brouillon(text, integer, text) from public, anon, authenticated;
grant execute on function public.admin_devis_brouillon(text, integer, text) to authenticated;

create function public.admin_envoyer_devis(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.devis_brouillon is null then
    raise exception 'pas_de_brouillon';
  end if;
  if v_d.statut in ('terminee', 'annulee') then
    raise exception 'devis_clos';
  end if;
  -- Même prix qu'avant : on renvoie quand même (nouvelle date d'envoi, nouvelle réponse attendue).
  if v_d.montant_confirme = (v_d.devis_brouillon->>'montant')::integer then
    update public.demandes set montant_confirme = null where id = v_d.id;
  end if;
  perform public.admin_maj_demande(v_d.code, jsonb_build_object('montant', (v_d.devis_brouillon->>'montant')::integer),
    'Devis envoyé au client');
end;
$$;
revoke all on function public.admin_envoyer_devis(text) from public, anon, authenticated;
grant execute on function public.admin_envoyer_devis(text) to authenticated;

-- ============================================================================
-- 5. Le client ne peut plus répondre à un devis expiré
-- ============================================================================

alter function public.repondre_devis(text, text, text, boolean) rename to repondre_devis_v36;
revoke all on function public.repondre_devis_v36(text, text, text, boolean) from public, anon, authenticated;

create function public.repondre_devis(p_code text, p_reponse text, p_motif text default '', p_rappel boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, '')));
  if found and public.devis_expire(v_d) then
    raise exception 'devis_expire';
  end if;
  perform public.repondre_devis_v36(p_code, p_reponse, p_motif, p_rappel);
end;
$$;
revoke all on function public.repondre_devis(text, text, text, boolean) from public;
grant execute on function public.repondre_devis(text, text, text, boolean) to anon, authenticated;

alter function public.choisir_devis(text, integer) rename to choisir_devis_v36;
revoke all on function public.choisir_devis_v36(text, integer) from public, anon, authenticated;

create function public.choisir_devis(p_code text, p_choix integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, '')));
  if found and public.devis_expire(v_d) then
    raise exception 'devis_expire';
  end if;
  perform public.choisir_devis_v36(p_code, p_choix);
end;
$$;
revoke all on function public.choisir_devis(text, integer) from public;
grant execute on function public.choisir_devis(text, integer) to anon, authenticated;

-- ============================================================================
-- 6. Ce que voit chacun
-- ============================================================================

-- Client (suivi) : état et date limite. Jamais le brouillon ni la proposition du technicien.
alter function public.consulter_dossier(text) rename to consulter_dossier_v36;
revoke all on function public.consulter_dossier_v36(text) from public, anon, authenticated;

create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v36(p_code);
  v_d public.demandes;
  v_etat text;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  v_etat := public.devis_etat(v_d);
  -- Brouillon ou proposition à l'étude : côté client, rien de nouveau tant que le gérant n'a pas envoyé.
  if v_etat in ('brouillon', 'attente_hudhud') then
    v_etat := case
      when v_d.devis_reponse = 'acceptee' then 'accepte'
      when v_d.devis_reponse = 'refusee' then 'refuse'
      when public.devis_expire(v_d) then 'expire'
      when v_d.montant_confirme is not null and v_d.devis_envoye_le is not null then 'attente_client' end;
  end if;
  return v_r || jsonb_strip_nulls(jsonb_build_object(
    'devis_etat', v_etat,
    'devis_valable_jusqu', case when v_d.devis_envoye_le is not null then public.devis_valable_jusqu(v_d) end));
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

-- Technicien : ses propositions et la réponse de Hud Hud, sans aucun prix.
alter function public.mes_missions() rename to mes_missions_v36;
revoke all on function public.mes_missions_v36() from public, anon, authenticated;

create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v36();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(e || jsonb_build_object('propositions', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'constat', p.constat, 'materiel', p.materiel, 'statut', p.statut,
          'note', p.note, 'le', p.le, 'decide_le', p.decide_le) order by p.le desc)
        from public.propositions_devis p where p.demande_id = d.id), '[]'::jsonb)) order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      join public.demandes d on d.code = e->>'code' and d.prestataire_id = v_moi.id), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon;
grant execute on function public.mes_missions() to authenticated;

-- Équipe : propositions à l'étude et décidées depuis 90 jours. Les colonnes du devis passent avec les demandes.
alter function public.admin_donnees() rename to admin_donnees_v36;
revoke all on function public.admin_donnees_v36() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v36();
begin
  return v_r || jsonb_build_object(
    'propositions_devis', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'code', d.code, 'appareil', a.nom, 'par', p.par,
        'constat', p.constat, 'materiel', p.materiel, 'statut', p.statut, 'note', p.note, 'le', p.le,
        'decide_par', p.decide_par, 'decide_le', p.decide_le) order by p.le desc)
      from public.propositions_devis p
      join public.demandes d on d.id = p.demande_id
      join public.appareils a on a.id = d.appareil_id
      where p.statut = 'attente' or p.decide_le > now() - interval '90 days'), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;

revoke all on function public.devis_valable_jusqu(public.demandes), public.devis_expire(public.demandes),
  public.devis_etat(public.demandes) from public, anon, authenticated;
