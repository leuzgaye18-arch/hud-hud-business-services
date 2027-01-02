-- Espace administrateur central (V2).
-- Quatre ajouts, sans rien supprimer de ce qui existe :
--   1. Le contact direct devient une autorisation par mission : un motif, une durée (48 h par défaut),
--      le technicien du moment, et l'accord du client donné sur son suivi de dossier. L'accord général
--      des paramètres du compte (note 0039) vaut toujours accord, sauf refus pour cette mission.
--   2. La demande de précisions : l'équipe pose une question, le client répond sur son suivi.
--   3. Le contrôle du rapport d'intervention : validé ou à compléter, sans bloquer la clôture.
--   4. La fiche technicien complète : justificatifs déposés, observations internes datées,
--      historique des missions avec les notes des clients, et ajout d'un technicien par l'équipe.
-- Toutes les actions sont écrites au journal ; une ligne dont la cible est un code de dossier
-- rejoint automatiquement l'historique commun du dossier (note 0040).

-- =====================================================================
-- 1. Autorisation de contact par mission
-- =====================================================================

alter table public.demandes
  add column if not exists contact_motif text check (contact_motif is null or char_length(contact_motif) between 5 and 300),
  add column if not exists contact_jusqu timestamptz,
  add column if not exists contact_prestataire uuid references public.candidatures_prestataires (id) on delete set null,
  add column if not exists contact_client_reponse text check (contact_client_reponse is null or contact_client_reponse in ('accepte', 'refuse')),
  add column if not exists contact_client_le timestamptz;

-- Le numéro du client n'est donné au technicien que si tout est réuni : autorisation du gérant,
-- pour ce technicien-là, pas encore expirée, acceptée par le client (pour cette mission, ou par son
-- accord général s'il n'a pas refusé cette mission), pendant la mission.
create or replace function public.contact_direct_ouvert(d public.demandes) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select d.contact_direct_le is not null
    and d.prestataire_id is not null
    and d.contact_prestataire is not distinct from d.prestataire_id
    and d.contact_jusqu is not null and now() < d.contact_jusqu
    and (d.contact_client_reponse = 'accepte'
      or (d.contact_client_reponse is null and public.accord_contact_direct(d)))
    and d.statut in ('affectee', 'diagnostic', 'en_cours', 'suspendue');
$$;

revoke all on function public.contact_direct_ouvert(public.demandes) from public, anon, authenticated;

-- L'ancienne forme (code, oui/non) est remplacée par la forme avec motif et durée.
drop function if exists public.admin_contact_direct(text, boolean);

create or replace function public.admin_contact_direct(
  p_code text, p_autoriser boolean, p_motif text default '', p_heures integer default 48
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_gerant();
  v_d public.demandes;
  v_motif text := trim(coalesce(p_motif, ''));
  v_heures integer := coalesce(p_heures, 48);
  v_jusqu timestamptz;
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if p_autoriser then
    if v_d.statut in ('terminee', 'annulee') then
      raise exception 'dossier_clos';
    end if;
    if v_d.prestataire_id is null then
      raise exception 'technicien_absent';
    end if;
    if char_length(v_motif) < 5 or char_length(v_motif) > 300 then
      raise exception 'motif_requis';
    end if;
    if v_heures < 1 or v_heures > 720 then
      raise exception 'duree_invalide';
    end if;
    v_jusqu := now() + make_interval(hours => v_heures);
    update public.demandes set
      contact_direct_par = v_moi, contact_direct_le = now(),
      contact_motif = v_motif, contact_jusqu = v_jusqu, contact_prestataire = v_d.prestataire_id,
      contact_client_reponse = null, contact_client_le = null
    where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_moi, 'CONTACT DIRECT DEMANDÉ', v_d.code, left(
      'Motif : ' || v_motif || '. Jusqu’au '
      || to_char(v_jusqu at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI') || '. '
      || case when public.accord_contact_direct(v_d) then 'Accord général du client déjà donné.'
        else 'En attente de l’accord du client.' end, 800));
  else
    update public.demandes set
      contact_direct_par = null, contact_direct_le = null, contact_motif = null, contact_jusqu = null,
      contact_prestataire = null, contact_client_reponse = null, contact_client_le = null
    where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_moi, 'CONTACT DIRECT RETIRÉ', v_d.code, 'Le technicien ne voit plus le numéro du client.');
  end if;
end;
$$;

revoke all on function public.admin_contact_direct(text, boolean, text, integer) from public, anon;
grant execute on function public.admin_contact_direct(text, boolean, text, integer) to authenticated;

-- État du contact pour le client, par le code du dossier. Jamais de numéro ni de nom de technicien.
create or replace function public.contact_dossier(p_code text) returns jsonb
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
  if not found or v_d.contact_direct_le is null then
    return null;
  end if;
  return jsonb_build_object(
    'etat', case
      when v_d.statut not in ('affectee', 'diagnostic', 'en_cours', 'suspendue') then 'termine'
      when v_d.contact_jusqu is null or now() >= v_d.contact_jusqu then 'expire'
      when v_d.contact_client_reponse is not null then v_d.contact_client_reponse
      when public.accord_contact_direct(v_d) then 'accepte'
      else 'demande' end,
    'general', v_d.contact_client_reponse is null and public.accord_contact_direct(v_d),
    'motif', v_d.contact_motif,
    'jusqu', v_d.contact_jusqu,
    'repondu_le', v_d.contact_client_le);
end;
$$;

revoke all on function public.contact_dossier(text) from public;
grant execute on function public.contact_dossier(text) to anon, authenticated;

-- Le client accepte ou refuse, depuis son suivi de dossier. Il peut changer d'avis tant que c'est ouvert.
create or replace function public.repondre_contact_direct(p_code text, p_accepte boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_rep text := case when p_accepte then 'accepte' else 'refuse' end;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee
  for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.contact_direct_le is null or v_d.contact_jusqu is null or now() >= v_d.contact_jusqu
    or v_d.statut not in ('affectee', 'diagnostic', 'en_cours', 'suspendue') then
    raise exception 'contact_non_demande';
  end if;
  if v_d.contact_client_reponse is not distinct from v_rep then
    return;
  end if;
  update public.demandes set contact_client_reponse = v_rep, contact_client_le = now() where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', case when p_accepte then 'CONTACT ACCEPTÉ PAR LE CLIENT' else 'CONTACT REFUSÉ PAR LE CLIENT' end, v_d.code,
    case when p_accepte then 'Le technicien voit le numéro jusqu’au '
      || to_char(v_d.contact_jusqu at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI') || '.'
      else 'Le numéro du client reste caché au technicien.' end);
end;
$$;

revoke all on function public.repondre_contact_direct(text, boolean) from public;
grant execute on function public.repondre_contact_direct(text, boolean) to anon, authenticated;

-- Vue complète pour l'équipe (gérant et secrétaire).
create or replace function public.admin_contact_dossier(p_code text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_nom text;
begin
  perform public.exiger_administrateur();
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  select nom into v_nom from public.candidatures_prestataires where id = v_d.contact_prestataire;
  return jsonb_build_object(
    'preference', public.accord_contact_direct(v_d),
    'technicien', v_d.prestataire_id is not null,
    'demande', v_d.contact_direct_le is not null,
    'par', v_d.contact_direct_par,
    'le', v_d.contact_direct_le,
    'motif', v_d.contact_motif,
    'jusqu', v_d.contact_jusqu,
    'pour', v_nom,
    'autre_technicien', v_d.contact_direct_le is not null and v_d.contact_prestataire is distinct from v_d.prestataire_id,
    'expire', v_d.contact_jusqu is not null and now() >= v_d.contact_jusqu,
    'reponse', v_d.contact_client_reponse,
    'repondu_le', v_d.contact_client_le,
    'ouvert', public.contact_direct_ouvert(v_d));
end;
$$;

revoke all on function public.admin_contact_dossier(text) from public, anon;
grant execute on function public.admin_contact_dossier(text) to authenticated;

-- =====================================================================
-- 2. Demande de précisions au client
-- =====================================================================

create table if not exists public.precisions_dossiers (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  question text not null check (char_length(question) between 5 and 500),
  par text not null check (char_length(par) <= 120),
  pose_le timestamptz not null default now(),
  reponse text check (reponse is null or char_length(reponse) between 1 and 1000),
  repondu_le timestamptz
);

create index if not exists precisions_dossiers_demande_idx on public.precisions_dossiers (demande_id, pose_le);

alter table public.precisions_dossiers enable row level security;
revoke all on public.precisions_dossiers from anon, authenticated;

create or replace function public.admin_demander_precision(p_code text, p_question text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_administrateur();
  v_d public.demandes;
  v_q text := trim(coalesce(p_question, ''));
  v_id uuid;
begin
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut in ('terminee', 'annulee') then
    raise exception 'dossier_clos';
  end if;
  if char_length(v_q) < 5 or char_length(v_q) > 500 then
    raise exception 'question_invalide';
  end if;
  if (select count(*) from public.precisions_dossiers where demande_id = v_d.id and reponse is null) >= 5 then
    raise exception 'trop_de_questions';
  end if;
  insert into public.precisions_dossiers (demande_id, question, par) values (v_d.id, v_q, v_moi) returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'PRÉCISION DEMANDÉE', v_d.code, left(v_q, 800));
  return v_id;
end;
$$;

revoke all on function public.admin_demander_precision(text, text) from public, anon;
grant execute on function public.admin_demander_precision(text, text) to authenticated;

-- Questions et réponses, pour l'équipe (avec l'auteur de la question).
create or replace function public.admin_precisions(p_code text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.exiger_administrateur();
  select id into v_id from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'question', p.question, 'par', p.par, 'pose_le', p.pose_le,
      'reponse', p.reponse, 'repondu_le', p.repondu_le) order by p.pose_le)
    from public.precisions_dossiers p where p.demande_id = v_id), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_precisions(text) from public, anon;
grant execute on function public.admin_precisions(text) to authenticated;

-- Questions vues par le client sur son suivi (sans le nom de la personne de l'équipe).
create or replace function public.precisions_dossier(p_code text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'question', p.question, 'pose_le', p.pose_le,
      'reponse', p.reponse, 'repondu_le', p.repondu_le) order by p.pose_le)
    from public.precisions_dossiers p where p.demande_id = v_id), '[]'::jsonb);
end;
$$;

revoke all on function public.precisions_dossier(text) from public;
grant execute on function public.precisions_dossier(text) to anon, authenticated;

create or replace function public.repondre_precision(p_code text, p_id uuid, p_reponse text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_p public.precisions_dossiers;
  v_r text := trim(coalesce(p_reponse, ''));
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  select * into v_p from public.precisions_dossiers where id = p_id and demande_id = v_d.id for update;
  if not found then
    raise exception 'question_introuvable';
  end if;
  if v_p.reponse is not null then
    raise exception 'deja_repondu';
  end if;
  if char_length(v_r) < 1 or char_length(v_r) > 1000 then
    raise exception 'reponse_invalide';
  end if;
  update public.precisions_dossiers set reponse = v_r, repondu_le = now() where id = v_p.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', 'PRÉCISION REÇUE', v_d.code, left('Question : ' || v_p.question || ' Réponse : ' || v_r, 800));
end;
$$;

revoke all on function public.repondre_precision(text, uuid, text) from public;
grant execute on function public.repondre_precision(text, uuid, text) to anon, authenticated;

-- =====================================================================
-- 3. Contrôle du rapport d'intervention (sans bloquer la clôture)
-- =====================================================================

alter table public.demandes
  add column if not exists rapport_controle text check (rapport_controle is null or rapport_controle in ('valide', 'a_completer')),
  add column if not exists rapport_controle_note text check (rapport_controle_note is null or char_length(rapport_controle_note) <= 500),
  add column if not exists rapport_controle_par text,
  add column if not exists rapport_controle_le timestamptz,
  add column if not exists rapport_complete_le timestamptz;

create or replace function public.admin_controler_rapport(p_code text, p_decision text, p_note text default '') returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_administrateur();
  v_d public.demandes;
  v_note text := trim(coalesce(p_note, ''));
begin
  if p_decision is null or p_decision not in ('valide', 'a_completer') then
    raise exception 'decision_invalide';
  end if;
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.rapport is null or v_d.rapport_le is null then
    raise exception 'rapport_absent';
  end if;
  if p_decision = 'a_completer' and (char_length(v_note) < 5 or char_length(v_note) > 500) then
    raise exception 'note_requise';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'note_trop_longue';
  end if;
  update public.demandes set
    rapport_controle = p_decision, rapport_controle_note = nullif(v_note, ''),
    rapport_controle_par = v_moi, rapport_controle_le = now()
  where id = v_d.id;
  if p_decision = 'a_completer' and v_d.prestataire_id is not null then
    insert into public.messages_prestataires (prestataire_id, de, auteur, code, texte)
    values (v_d.prestataire_id, 'coordination', v_moi, v_d.code,
      left('Rapport à compléter pour ' || v_d.code || ' : ' || v_note, 2000));
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, case when p_decision = 'valide' then 'RAPPORT VALIDÉ' else 'RAPPORT À COMPLÉTER' end, v_d.code,
    coalesce(nullif(v_note, ''), 'Rapport relu et validé.'));
end;
$$;

revoke all on function public.admin_controler_rapport(text, text, text) from public, anon;
grant execute on function public.admin_controler_rapport(text, text, text) to authenticated;

-- État du contrôle d'un dossier, pour sa fiche.
create or replace function public.admin_controle_rapport(p_code text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
begin
  perform public.exiger_administrateur();
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  return jsonb_build_object(
    'recu', v_d.rapport_le is not null,
    'recu_le', v_d.rapport_le,
    'etat', case when v_d.rapport_le is null then null else coalesce(v_d.rapport_controle, 'a_controler') end,
    'note', v_d.rapport_controle_note,
    'par', v_d.rapport_controle_par,
    'le', v_d.rapport_controle_le,
    'complement', v_d.rapport->>'complement',
    'complete_le', v_d.rapport_complete_le);
end;
$$;

revoke all on function public.admin_controle_rapport(text) from public, anon;
grant execute on function public.admin_controle_rapport(text) to authenticated;

-- Rapports reçus ces 60 derniers jours qui attendent une relecture (ou un complément).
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
      'complete_le', d.rapport_complete_le, 'technicien', c.nom) order by d.rapport_le desc)
    from public.demandes d
    left join public.candidatures_prestataires c on c.id = d.prestataire_id
    where d.rapport_le is not null and d.rapport_le > now() - interval '60 days'
      and (d.rapport_controle is null or d.rapport_controle = 'a_completer')), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_rapports_a_controler() from public, anon;
grant execute on function public.admin_rapports_a_controler() to authenticated;

-- Côté technicien : ses rapports à compléter.
create or replace function public.mes_rapports_a_completer() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_p public.candidatures_prestataires := public.mon_prestataire();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', d.code, 'note', d.rapport_controle_note, 'le', d.rapport_controle_le)
      order by d.rapport_controle_le desc)
    from public.demandes d
    where d.prestataire_id = v_p.id and d.rapport_controle = 'a_completer'), '[]'::jsonb);
end;
$$;

revoke all on function public.mes_rapports_a_completer() from public, anon;
grant execute on function public.mes_rapports_a_completer() to authenticated;

-- Le technicien ajoute un complément ; le rapport repasse « à relire ».
create or replace function public.prestataire_completer_rapport(p_code text, p_texte text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_t text := trim(coalesce(p_texte, ''));
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and prestataire_id = v_p.id
  for update;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if v_d.rapport_controle is distinct from 'a_completer' then
    raise exception 'rien_a_completer';
  end if;
  if char_length(v_t) < 5 or char_length(v_t) > 1000 then
    raise exception 'texte_invalide';
  end if;
  update public.demandes set
    rapport = coalesce(rapport, '{}'::jsonb) || jsonb_build_object('complement', v_t),
    rapport_controle = null, rapport_complete_le = now()
  where id = v_d.id;
  insert into public.messages_prestataires (prestataire_id, de, auteur, code, texte)
  values (v_p.id, 'prestataire', v_p.nom, v_d.code, left('Complément du rapport : ' || v_t, 2000));
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_p.nom, 'RAPPORT COMPLÉTÉ', v_d.code, left(v_t, 800));
end;
$$;

revoke all on function public.prestataire_completer_rapport(text, text) from public, anon;
grant execute on function public.prestataire_completer_rapport(text, text) to authenticated;

-- =====================================================================
-- 4. Fiche technicien complète
-- =====================================================================

-- Justificatifs : stockage privé, lisible par l'équipe seulement.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prestataires', 'prestataires', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create table if not exists public.prestataire_documents (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  type text not null check (type in ('identite', 'diplome', 'attestation', 'assurance', 'autre')),
  nom text not null check (char_length(nom) between 1 and 120),
  chemin text not null unique
    check (chemin ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$'),
  ajoute_par text not null,
  ajoute_le timestamptz not null default now()
);

create index if not exists prestataire_documents_idx on public.prestataire_documents (prestataire_id, ajoute_le);

alter table public.prestataire_documents enable row level security;
revoke all on public.prestataire_documents from anon, authenticated;

drop policy if exists "Dépôt des justificatifs de technicien" on storage.objects;
create policy "Dépôt des justificatifs de technicien" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'prestataires' and (select public.est_administrateur()));

drop policy if exists "Lecture des justificatifs de technicien" on storage.objects;
create policy "Lecture des justificatifs de technicien" on storage.objects
  for select to authenticated
  using (bucket_id = 'prestataires' and (select public.est_administrateur()));

-- Un fichier ne peut être effacé qu'une fois retiré de la fiche.
create or replace function public.justificatif_libre(p_chemin text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.prestataire_documents d where d.chemin = p_chemin);
$$;

revoke all on function public.justificatif_libre(text) from public, anon;
grant execute on function public.justificatif_libre(text) to authenticated;

drop policy if exists "Retrait des justificatifs de technicien" on storage.objects;
create policy "Retrait des justificatifs de technicien" on storage.objects
  for delete to authenticated
  using (bucket_id = 'prestataires' and (select public.est_administrateur())
    and (select public.justificatif_libre(name)));

create or replace function public.admin_ajouter_document_prestataire(
  p_prestataire uuid, p_type text, p_nom text, p_chemin text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_administrateur();
  v_nom text;
  v_id uuid;
begin
  select nom into v_nom from public.candidatures_prestataires where id = p_prestataire;
  if not found then
    raise exception 'technicien_introuvable';
  end if;
  if p_chemin is null or split_part(p_chemin, '/', 1) <> p_prestataire::text
    or not exists (select 1 from storage.objects where bucket_id = 'prestataires' and name = p_chemin) then
    raise exception 'fichier_introuvable';
  end if;
  if (select count(*) from public.prestataire_documents where prestataire_id = p_prestataire) >= 20 then
    raise exception 'trop_de_documents';
  end if;
  insert into public.prestataire_documents (prestataire_id, type, nom, chemin, ajoute_par)
  values (p_prestataire, p_type, left(trim(coalesce(p_nom, '')), 120), p_chemin, v_moi)
  returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'JUSTIFICATIF AJOUTÉ', v_nom, left(p_type || ' : ' || trim(p_nom), 800));
  return v_id;
end;
$$;

revoke all on function public.admin_ajouter_document_prestataire(uuid, text, text, text) from public, anon;
grant execute on function public.admin_ajouter_document_prestataire(uuid, text, text, text) to authenticated;

-- Retire un justificatif de la fiche et rend le chemin, pour effacer le fichier ensuite.
create or replace function public.admin_retirer_document_prestataire(p_id uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_administrateur();
  v_doc public.prestataire_documents;
  v_nom text;
begin
  delete from public.prestataire_documents where id = p_id returning * into v_doc;
  if not found then
    raise exception 'document_introuvable';
  end if;
  select nom into v_nom from public.candidatures_prestataires where id = v_doc.prestataire_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'JUSTIFICATIF RETIRÉ', coalesce(v_nom, 'Technicien'), left(v_doc.type || ' : ' || v_doc.nom, 800));
  return v_doc.chemin;
end;
$$;

revoke all on function public.admin_retirer_document_prestataire(uuid) from public, anon;
grant execute on function public.admin_retirer_document_prestataire(uuid) to authenticated;

-- Observations internes datées (jamais visibles du technicien ni du client).
create table if not exists public.observations_prestataires (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  texte text not null check (char_length(texte) between 3 and 800),
  par text not null,
  le timestamptz not null default now()
);

create index if not exists observations_prestataires_idx on public.observations_prestataires (prestataire_id, le);

alter table public.observations_prestataires enable row level security;
revoke all on public.observations_prestataires from anon, authenticated;

create or replace function public.admin_observer_prestataire(p_prestataire uuid, p_texte text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_administrateur();
  v_nom text;
  v_t text := trim(coalesce(p_texte, ''));
  v_id uuid;
begin
  select nom into v_nom from public.candidatures_prestataires where id = p_prestataire;
  if not found then
    raise exception 'technicien_introuvable';
  end if;
  if char_length(v_t) < 3 or char_length(v_t) > 800 then
    raise exception 'texte_invalide';
  end if;
  insert into public.observations_prestataires (prestataire_id, texte, par) values (p_prestataire, v_t, v_moi)
  returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'OBSERVATION TECHNICIEN', v_nom, left(v_t, 800));
  return v_id;
end;
$$;

revoke all on function public.admin_observer_prestataire(uuid, text) from public, anon;
grant execute on function public.admin_observer_prestataire(uuid, text) to authenticated;

-- Fiche complète : missions (avec la note du client), moyenne réelle, justificatifs, observations.
-- Aucun montant : la fiche sert au suivi de la qualité, pas à l'argent.
create or replace function public.admin_fiche_prestataire(p_prestataire uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_c public.candidatures_prestataires;
begin
  perform public.exiger_administrateur();
  select * into v_c from public.candidatures_prestataires where id = p_prestataire;
  if not found then
    raise exception 'technicien_introuvable';
  end if;
  return jsonb_build_object(
    'missions', coalesce((
      select jsonb_agg(m order by m->>'creee_le' desc) from (
        select jsonb_build_object('code', d.code, 'statut', d.statut, 'service', a.service, 'appareil', a.nom,
          'zone', d.zone, 'creee_le', d.creee_le, 'rapport_le', d.rapport_le, 'rapport_controle', d.rapport_controle,
          'note', av.note, 'commentaire', nullif(av.commentaire, '')) as m
        from public.demandes d
        left join public.appareils a on a.id = d.appareil_id
        left join public.avis_demandes av on av.demande_id = d.id
        where d.prestataire_id = p_prestataire
        order by d.creee_le desc
        limit 50) x), '[]'::jsonb),
    'bilan', (
      select jsonb_build_object(
        'total', count(*),
        'terminees', count(*) filter (where d.statut = 'terminee'),
        'en_cours', count(*) filter (where d.statut in ('sollicite', 'affectee', 'diagnostic', 'en_cours', 'suspendue')),
        'avis', count(av.note),
        'moyenne', round(avg(av.note)::numeric, 1),
        'rapports_a_completer', count(*) filter (where d.rapport_controle = 'a_completer'))
      from public.demandes d
      left join public.avis_demandes av on av.demande_id = d.id
      where d.prestataire_id = p_prestataire),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'type', x.type, 'nom', x.nom, 'chemin', x.chemin,
        'par', x.ajoute_par, 'le', x.ajoute_le) order by x.ajoute_le desc)
      from public.prestataire_documents x where x.prestataire_id = p_prestataire), '[]'::jsonb),
    'observations', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'texte', o.texte, 'par', o.par, 'le', o.le) order by o.le desc)
      from public.observations_prestataires o where o.prestataire_id = p_prestataire), '[]'::jsonb));
end;
$$;

revoke all on function public.admin_fiche_prestataire(uuid) from public, anon;
grant execute on function public.admin_fiche_prestataire(uuid) to authenticated;

-- L'équipe ajoute un technicien rencontré hors du site : il entre comme une candidature reçue,
-- et seul le gérant peut ensuite le valider (les missions restent réservées aux techniciens validés).
create or replace function public.admin_creer_prestataire(
  p_nom text, p_telephone text, p_experience text, p_specialites text[], p_zones text[], p_presentation text default ''
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_moi text := public.exiger_administrateur();
  v_id uuid;
  v_tel text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
begin
  if v_tel ~ '^(7[05-8]|3[03])\d{7}$' then
    v_tel := '+221' || v_tel;
  end if;
  if v_tel !~ '^\+221(7[05-8]|3[03])\d{7}$' then
    raise exception 'telephone_invalide';
  end if;
  if exists (select 1 from public.candidatures_prestataires where telephone = v_tel and statut <> 'refusee') then
    raise exception 'technicien_existant';
  end if;
  insert into public.candidatures_prestataires (nom, telephone, experience, specialites, zones, presentation)
  values (trim(coalesce(p_nom, '')), v_tel, trim(coalesce(p_experience, '')),
    coalesce(p_specialites, '{}'), coalesce(p_zones, '{}'), left(trim(coalesce(p_presentation, '')), 1000))
  returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'TECHNICIEN AJOUTÉ', trim(p_nom), 'Ajouté par l’équipe ; candidature à valider par le gérant.');
  return v_id;
end;
$$;

revoke all on function public.admin_creer_prestataire(text, text, text, text[], text[], text) from public, anon;
grant execute on function public.admin_creer_prestataire(text, text, text, text[], text[], text) to authenticated;
