-- ============================================================================
-- 0040 · Historique commun des dossiers
--
-- Un seul journal par dossier, lu par l'équipe et par le technicien de la mission.
-- Il se remplit tout seul, sans toucher aux fonctions existantes :
--   1. la création de la demande ;
--   2. chaque changement de statut (qui l'a fait, avant, après) ;
--   3. chaque message envoyé au client (les étapes de la page de suivi) ;
--   4. chaque action notée au journal de l'équipe sur ce dossier.
-- Chaque ligne dit qui la voit : l'équipe voit tout ; le client voit ses messages (la page de suivi
-- continue de les lire comme avant) ; le technicien voit sa mission, jamais les lignes qui parlent
-- d'argent ni les actions d'un autre technicien.
-- Les lignes déjà écrites (messages au client, journal de l'équipe) sont reprises une fois.
-- Rien n'est modifiable ni supprimable depuis le site.
-- ============================================================================

create table if not exists public.evenements_dossiers (
  id bigint generated always as identity primary key,
  demande_id uuid not null references public.demandes (id) on delete cascade,
  cree_le timestamptz not null default clock_timestamp(),
  acteur text not null default '' check (char_length(acteur) <= 120),
  role text not null check (role in ('client', 'equipe', 'technicien', 'systeme')),
  -- creation · statut · message_client · action
  genre text not null check (genre in ('creation', 'statut', 'message_client', 'action')),
  action text not null default '' check (char_length(action) <= 80),
  texte text not null default '' check (char_length(texte) <= 800),
  statut_avant text,
  statut_apres text,
  etape smallint check (etape is null or etape between 1 and 4),
  vu_client boolean not null default false,
  vu_technicien boolean not null default false,
  -- Ligne reprise d'un autre journal : évite les doublons.
  source text check (source is null or source in ('suivi', 'journal')),
  source_id bigint
);
create index if not exists evenements_dossiers_demande_idx on public.evenements_dossiers (demande_id, cree_le, id);
create unique index if not exists evenements_dossiers_source_idx on public.evenements_dossiers (source, source_id)
  where source is not null;

alter table public.evenements_dossiers enable row level security;
revoke all on public.evenements_dossiers from anon, authenticated;

-- suivi_evenements a un identifiant uuid : on garde un numéro stable pour la reprise.
alter table public.suivi_evenements add column if not exists numero bigint generated always as identity;

-- ---------- Qui agit ----------
create or replace function public.acteur_actuel(out nom text, out role text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is not null then
    select a.nom into nom from public.administrateurs a where a.user_id = v_uid;
    if found then
      role := 'equipe';
      return;
    end if;
    select c.nom into nom
    from public.profils p join public.candidatures_prestataires c on c.id = p.prestataire_id
    where p.user_id = v_uid and p.role = 'prestataire' and c.statut = 'acceptee';
    if found then
      role := 'technicien';
      return;
    end if;
    select p.nom into nom from public.profils p where p.user_id = v_uid;
    if found then
      role := 'client';
      return;
    end if;
  end if;
  nom := 'Hud Hud';
  role := 'systeme';
end;
$$;
revoke all on function public.acteur_actuel() from public, anon, authenticated;

-- Les lignes qui parlent d'argent restent cachées au technicien.
create or replace function public.parle_argent(p_texte text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_texte, '') ~* '(fcfa|acompte|montant|prix|tarif|paiement|payé|encaiss|versement)';
$$;
revoke all on function public.parle_argent(text) from public, anon, authenticated;

-- ---------- 1. Création ----------
create or replace function public.evenements_creation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select * into v from public.acteur_actuel();
  insert into public.evenements_dossiers (demande_id, cree_le, acteur, role, genre, texte, statut_apres, etape, vu_client, vu_technicien)
  values (new.id, new.creee_le,
    case when v.role = 'systeme' then 'Client' else v.nom end,
    case when v.role = 'systeme' then 'client' else v.role end,
    'creation', 'Demande envoyée.', new.statut, 1, true, true);
  return null;
end;
$$;
revoke all on function public.evenements_creation() from public, anon, authenticated;
drop trigger if exists evenements_creation on public.demandes;
create trigger evenements_creation after insert on public.demandes
  for each row execute function public.evenements_creation();

-- ---------- 2. Changement de statut ----------
create or replace function public.evenements_statut() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  if new.statut is distinct from old.statut then
    select * into v from public.acteur_actuel();
    insert into public.evenements_dossiers (demande_id, acteur, role, genre, statut_avant, statut_apres, vu_technicien)
    values (new.id, v.nom, v.role, 'statut', old.statut, new.statut, true);
  end if;
  return null;
end;
$$;
revoke all on function public.evenements_statut() from public, anon, authenticated;
drop trigger if exists evenements_statut on public.demandes;
create trigger evenements_statut after update of statut on public.demandes
  for each row execute function public.evenements_statut();

-- ---------- 3. Messages au client (page de suivi) ----------
create or replace function public.evenements_message_client() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select * into v from public.acteur_actuel();
  insert into public.evenements_dossiers (demande_id, cree_le, acteur, role, genre, texte, etape, vu_client, vu_technicien, source, source_id)
  values (new.demande_id, new.cree_le, v.nom, v.role, 'message_client', left(new.texte, 800), new.etape, true,
    not public.parle_argent(new.texte), 'suivi', new.numero)
  on conflict do nothing;
  return null;
end;
$$;
revoke all on function public.evenements_message_client() from public, anon, authenticated;
drop trigger if exists evenements_message_client on public.suivi_evenements;
create trigger evenements_message_client after insert on public.suivi_evenements
  for each row execute function public.evenements_message_client();

-- ---------- 4. Actions notées au journal de l'équipe ----------
create or replace function public.evenements_journal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v record;
  v_id uuid;
begin
  select id into v_id from public.demandes where code = new.cible;
  if not found then
    return null;
  end if;
  select * into v from public.acteur_actuel();
  insert into public.evenements_dossiers (demande_id, cree_le, acteur, role, genre, action, texte, vu_technicien, source, source_id)
  values (v_id, new.cree_le, new.acteur, case when v.role = 'client' then 'client' when v.role = 'technicien' then 'technicien' else 'equipe' end,
    'action', left(new.action, 80), left(coalesce(nullif(new.details, ''), new.action), 800),
    v.role = 'technicien' and not public.parle_argent(new.details), 'journal', new.id)
  on conflict do nothing;
  return null;
end;
$$;
revoke all on function public.evenements_journal() from public, anon, authenticated;
drop trigger if exists evenements_journal on public.journal_admin;
create trigger evenements_journal after insert on public.journal_admin
  for each row execute function public.evenements_journal();

-- ---------- Reprise des lignes déjà écrites ----------
insert into public.evenements_dossiers (demande_id, cree_le, acteur, role, genre, texte, statut_apres, etape, vu_client, vu_technicien)
select d.id, d.creee_le, 'Client', 'client', 'creation', 'Demande envoyée.', null, 1, true, true
from public.demandes d
where not exists (select 1 from public.evenements_dossiers e where e.demande_id = d.id and e.genre = 'creation');

insert into public.evenements_dossiers (demande_id, cree_le, acteur, role, genre, texte, etape, vu_client, vu_technicien, source, source_id)
select s.demande_id, s.cree_le, 'Hud Hud', 'systeme', 'message_client', left(s.texte, 800), s.etape, true,
  not public.parle_argent(s.texte), 'suivi', s.numero
from public.suivi_evenements s
on conflict do nothing;

-- Un technicien se reconnaît à son nom, pour les actions qu'il a notées lui-même sur ses missions.
insert into public.evenements_dossiers (demande_id, cree_le, acteur, role, genre, action, texte, vu_technicien, source, source_id)
select d.id, j.cree_le, j.acteur, case when t.technicien then 'technicien' else 'equipe' end, 'action', left(j.action, 80),
  left(coalesce(nullif(j.details, ''), j.action), 800), t.technicien and not public.parle_argent(j.details), 'journal', j.id
from public.journal_admin j
join public.demandes d on d.code = j.cible
cross join lateral (select j.action = 'MISE À JOUR INTERVENTION' and exists (
  select 1 from public.candidatures_prestataires c where c.nom = j.acteur) as technicien) t
on conflict do nothing;

-- ---------- Lecture ----------
-- Équipe : tout le dossier. Technicien : sa mission seulement, sans l'argent ni les autres techniciens.
create or replace function public.historique_dossier(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_equipe boolean := public.est_administrateur();
  v_moi public.candidatures_prestataires;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if not v_equipe then
    select c.* into v_moi
    from public.profils p join public.candidatures_prestataires c on c.id = p.prestataire_id
    where p.user_id = (select auth.uid()) and p.role = 'prestataire' and c.statut = 'acceptee';
    if not found or v_d.prestataire_id is distinct from v_moi.id then
      raise exception 'acces_refuse';
    end if;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'le', e.cree_le, 'acteur', e.acteur, 'role', e.role, 'genre', e.genre, 'action', e.action,
      'texte', e.texte, 'avant', e.statut_avant, 'apres', e.statut_apres, 'etape', e.etape,
      'vu_client', e.vu_client, 'vu_technicien', e.vu_technicien) order by e.cree_le, e.id)
    from public.evenements_dossiers e
    where e.demande_id = v_d.id
      and (v_equipe or (e.vu_technicien and (e.role <> 'technicien' or e.acteur = v_moi.nom)))), '[]'::jsonb);
end;
$$;
revoke all on function public.historique_dossier(text) from public, anon;
grant execute on function public.historique_dossier(text) to authenticated;
