-- 0032 : frais de diagnostic, liste d'attente des pièces, pièces récupérées sur les appareils.
-- À exécuter une fois, après 0031.
-- L'alerte de stock bas (seuil par pièce, gérant seul) et les retours sous garantie par technicien
-- sont calculés dans le site à partir des données déjà lues : aucune table.

-- ============================================================================
-- 1. Frais de diagnostic : 5 000 FCFA pour un ordinateur, 2 000 FCFA pour le reste,
--    compris dans la réparation si le client accepte, dus seulement s'il refuse le devis.
-- ============================================================================

-- diagnostic_moyen : especes, wave, orange_money, ou offert (le gérant renonce aux frais).
alter table public.demandes
  add column if not exists diagnostic_moyen text check (diagnostic_moyen in ('especes', 'wave', 'orange_money', 'offert')),
  add column if not exists diagnostic_montant integer check (diagnostic_montant between 0 and 100000),
  add column if not exists diagnostic_le timestamptz,
  add column if not exists diagnostic_par text;

-- Montant du diagnostic selon l'appareil (mêmes règles que le site : donnees/diagnostic.ts).
create or replace function public.frais_diagnostic(p_d public.demandes) returns integer
language sql stable set search_path = '' as $$
  select case when p_d.appareil_id like 'ordinateur%' then 5000 else 2000 end;
$$;
revoke all on function public.frais_diagnostic(public.demandes) from public, anon, authenticated;

-- Dû quand le client a refusé : dossier annulé après un prix confirmé (jamais pour un retour sous garantie).
create or replace function public.diagnostic_du(p_d public.demandes) returns integer
language sql stable set search_path = '' as $$
  select case when p_d.statut = 'annulee' and p_d.montant_confirme is not null and p_d.demande_origine is null
    then coalesce(p_d.diagnostic_montant, public.frais_diagnostic(p_d)) else 0 end;
$$;
revoke all on function public.diagnostic_du(public.demandes) from public, anon, authenticated;

-- Gérant : frais encaissés (moyen), offerts, ou encaissement annulé (null).
create or replace function public.admin_diagnostic(p_code text, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_montant integer;
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money', 'offert') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_moyen is not distinct from v_d.diagnostic_moyen then
    return;
  end if;
  if v_moyen is not null and public.diagnostic_du(v_d) = 0 then
    raise exception 'diagnostic_non_du';
  end if;
  v_montant := public.frais_diagnostic(v_d);
  update public.demandes set
    diagnostic_moyen = v_moyen,
    diagnostic_montant = case when v_moyen is null then null else coalesce(v_d.diagnostic_montant, v_montant) end,
    diagnostic_le = case when v_moyen is null then null else now() end,
    diagnostic_par = case when v_moyen is null then null else v_nom end
  where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'DIAGNOSTIC', v_d.code, case
    when v_moyen is null then 'Encaissement du diagnostic annulé.'
    when v_moyen = 'offert' then 'Frais de diagnostic offerts.'
    else 'Frais de diagnostic encaissés : ' || coalesce(v_d.diagnostic_montant, v_montant) || ' FCFA (' ||
      case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end || ').' end);
end;
$$;
revoke all on function public.admin_diagnostic(text, text) from public, anon, authenticated;
grant execute on function public.admin_diagnostic(text, text) to authenticated;

-- ============================================================================
-- 2. Liste d'attente : le client est prévenu sur WhatsApp dès que la pièce arrive
-- ============================================================================

-- Une inscription vise une pièce du stock (inscrite par l'équipe) ou un dossier en attente de pièce
-- (inscrit par le client depuis son suivi, ou par l'équipe).
create table if not exists public.attentes_pieces (
  id uuid primary key default gen_random_uuid(),
  piece_id uuid references public.pieces (id) on delete cascade,
  demande_id uuid references public.demandes (id) on delete cascade,
  nom text not null default '' check (char_length(nom) <= 80),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  note text not null default '' check (char_length(note) <= 200),
  par text not null default '',
  cree_le timestamptz not null default now(),
  disponible_le timestamptz,
  prevenu_le timestamptz,
  prevenu_par text,
  check (piece_id is not null or demande_id is not null)
);
create index if not exists attentes_pieces_piece_idx on public.attentes_pieces (piece_id) where prevenu_le is null;
create unique index if not exists attentes_pieces_demande_idx on public.attentes_pieces (demande_id)
  where demande_id is not null and prevenu_le is null;
alter table public.attentes_pieces enable row level security;
revoke all on public.attentes_pieces from anon, authenticated;

-- Équipe (gérant ou secrétaire) : ajouter ({piece, nom, telephone, note, dossier}), retirer ({id}), prevenu ({id}).
create or replace function public.admin_attente_client(p_action text, p_valeurs jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_a public.attentes_pieces;
  v_p public.pieces;
  v_d public.demandes;
  v_id uuid;
  v_client text := btrim(coalesce(p_valeurs->>'nom', ''));
  v_tel text := public.numero_senegal(p_valeurs->>'telephone');
  v_note text := btrim(coalesce(p_valeurs->>'note', ''));
begin
  if p_action = 'ajouter' then
    begin
      v_id := (p_valeurs->>'piece')::uuid;
    exception when others then
      raise exception 'piece_introuvable';
    end;
    select * into v_p from public.pieces where id = v_id and actif;
    if not found then
      raise exception 'piece_introuvable';
    end if;
    if nullif(btrim(coalesce(p_valeurs->>'dossier', '')), '') is not null then
      select * into v_d from public.demandes where code = upper(btrim(p_valeurs->>'dossier'));
      if not found then
        raise exception 'dossier_introuvable';
      end if;
      v_tel := coalesce(nullif(v_tel, ''), v_d.telephone);
    end if;
    if char_length(v_client) not between 2 and 80 or v_tel !~ '^\+221(7[05-8]|3[03])\d{7}$' or char_length(v_note) > 200 then
      raise exception 'attente_client_invalide';
    end if;
    if (select count(*) from public.attentes_pieces where piece_id = v_p.id and prevenu_le is null) >= 50 then
      raise exception 'attente_pleine';
    end if;
    begin
      insert into public.attentes_pieces (piece_id, demande_id, nom, telephone, note, par, disponible_le)
      values (v_p.id, v_d.id, v_client, v_tel, v_note, v_nom, case when v_p.quantite > 0 then now() end)
      returning id into v_id;
    exception when unique_violation then
      raise exception 'deja_inscrit';
    end;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'LISTE D''ATTENTE', v_p.nom, v_client || ' attend cette pièce' ||
      case when v_d.code is not null then ' (dossier ' || v_d.code || ').' else '.' end);
    return v_id;
  end if;

  begin
    v_id := (p_valeurs->>'id')::uuid;
  exception when others then
    raise exception 'attente_introuvable';
  end;
  select * into v_a from public.attentes_pieces where id = v_id for update;
  if not found then
    raise exception 'attente_introuvable';
  end if;
  if p_action = 'retirer' then
    delete from public.attentes_pieces where id = v_a.id;
  elsif p_action = 'prevenu' then
    if v_a.prevenu_le is not null then
      return v_a.id;
    end if;
    update public.attentes_pieces set prevenu_le = now(), prevenu_par = v_nom, disponible_le = coalesce(disponible_le, now())
    where id = v_a.id;
  else
    raise exception 'action_invalide';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'LISTE D''ATTENTE', coalesce((select nom from public.pieces where id = v_a.piece_id),
      (select code from public.demandes where id = v_a.demande_id), 'Pièce'),
    case when p_action = 'retirer' then coalesce(nullif(v_a.nom, ''), 'Client') || ' retiré de la liste d''attente.'
      else coalesce(nullif(v_a.nom, ''), 'Client') || ' prévenu de l''arrivée de la pièce.' end);
  return v_a.id;
end;
$$;
revoke all on function public.admin_attente_client(text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_attente_client(text, jsonb) to authenticated;

-- Client, depuis son suivi : « Prévenez-moi sur WhatsApp » pendant que son dossier attend une pièce.
create or replace function public.inscrire_attente_piece(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.attente_piece_le is null or v_d.statut in ('terminee', 'annulee') then
    raise exception 'pas_en_attente';
  end if;
  if v_d.piece_arrivee_le is not null then
    raise exception 'piece_deja_arrivee';
  end if;
  if exists (select 1 from public.attentes_pieces where demande_id = v_d.id and prevenu_le is null) then
    return;
  end if;
  insert into public.attentes_pieces (demande_id, telephone, par) values (v_d.id, v_d.telephone, 'Client');
  insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
  values (v_d.id, case when v_d.statut in ('en_cours', 'suspendue') then 3 else 2 end,
    'Vous êtes sur la liste d’attente : nous vous prévenons sur WhatsApp dès l’arrivée de la pièce.', clock_timestamp());
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', 'LISTE D''ATTENTE', v_d.code, 'Le client demande à être prévenu sur WhatsApp à l''arrivée de la pièce.');
end;
$$;
revoke all on function public.inscrire_attente_piece(text) from public;
grant execute on function public.inscrire_attente_piece(text) to anon, authenticated;

-- La pièce revient en stock (réception d'un bon, réapprovisionnement, pièce récupérée) : à prévenir.
create or replace function public.pieces_attentes_disponibles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.quantite > 0 and new.quantite > old.quantite then
    update public.attentes_pieces set disponible_le = now()
    where piece_id = new.id and disponible_le is null and prevenu_le is null;
  end if;
  return null;
end;
$$;
drop trigger if exists pieces_attentes_disponibles on public.pieces;
create trigger pieces_attentes_disponibles after update of quantite on public.pieces
  for each row execute function public.pieces_attentes_disponibles();
revoke all on function public.pieces_attentes_disponibles() from public, anon, authenticated;

-- Le dossier passe « pièce arrivée » : les inscrits de ce dossier sont à prévenir.
create or replace function public.demandes_attentes_disponibles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.piece_arrivee_le is not null and old.piece_arrivee_le is null then
    update public.attentes_pieces set disponible_le = now()
    where demande_id = new.id and disponible_le is null and prevenu_le is null;
  end if;
  return null;
end;
$$;
drop trigger if exists demandes_attentes_disponibles on public.demandes;
create trigger demandes_attentes_disponibles after update of piece_arrivee_le on public.demandes
  for each row execute function public.demandes_attentes_disponibles();
revoke all on function public.demandes_attentes_disponibles() from public, anon, authenticated;

-- ============================================================================
-- 3. Pièces récupérées : le technicien propose, le gérant valide l'entrée en stock « occasion »
-- ============================================================================

alter table public.pieces add column if not exists occasion boolean not null default false;

create table if not exists public.pieces_recuperees (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  nom text not null check (char_length(nom) between 2 and 80),
  quantite integer not null check (quantite between 1 and 20),
  note text not null default '' check (char_length(note) <= 300),
  propose_par text not null default '',
  propose_role text not null check (propose_role in ('technicien', 'equipe')),
  propose_le timestamptz not null default now(),
  statut text not null default 'proposee' check (statut in ('proposee', 'acceptee', 'refusee')),
  piece_id uuid references public.pieces (id) on delete set null,
  decide_par text,
  decide_le timestamptz,
  note_decision text not null default '' check (char_length(note_decision) <= 300)
);
create index if not exists pieces_recuperees_demande_idx on public.pieces_recuperees (demande_id);
create index if not exists pieces_recuperees_statut_idx on public.pieces_recuperees (statut) where statut = 'proposee';
alter table public.pieces_recuperees enable row level security;
revoke all on public.pieces_recuperees from anon, authenticated;

create or replace function public.proposer_piece_recuperee(p_demande uuid, p_par text, p_role text, p_nom text, p_quantite integer, p_note text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_nom text := btrim(coalesce(p_nom, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  if char_length(v_nom) not between 2 and 80 or coalesce(p_quantite, 0) not between 1 and 20 or char_length(v_note) > 300 then
    raise exception 'recuperee_invalide';
  end if;
  if (select count(*) from public.pieces_recuperees where demande_id = p_demande) >= 20 then
    raise exception 'trop_de_pieces';
  end if;
  insert into public.pieces_recuperees (demande_id, nom, quantite, note, propose_par, propose_role)
  values (p_demande, v_nom, p_quantite, v_note, left(coalesce(p_par, ''), 120), p_role)
  returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  select coalesce(p_par, ''), 'PIÈCE RÉCUPÉRÉE', d.code, p_quantite || ' × ' || v_nom || ' récupérable(s), à valider par le gérant.'
  from public.demandes d where d.id = p_demande;
  return v_id;
end;
$$;
revoke all on function public.proposer_piece_recuperee(uuid, text, text, text, integer, text) from public, anon, authenticated;

-- Le technicien propose seulement sur les dossiers qui lui sont confiés.
create or replace function public.prestataire_piece_recuperee(p_code text, p_nom text, p_quantite integer, p_note text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_id uuid;
begin
  select id into v_id from public.demandes where code = p_code and prestataire_id = v_moi.id;
  if v_id is null then
    raise exception 'mission_introuvable';
  end if;
  return public.proposer_piece_recuperee(v_id, v_moi.nom, 'technicien', p_nom, p_quantite, p_note);
end;
$$;
revoke all on function public.prestataire_piece_recuperee(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.prestataire_piece_recuperee(text, text, integer, text) to authenticated;

-- Le technicien retire une proposition pas encore décidée (erreur de saisie).
create or replace function public.prestataire_retirer_recuperee(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  delete from public.pieces_recuperees r using public.demandes d
  where r.id = p_id and d.id = r.demande_id and d.prestataire_id = v_moi.id and r.statut = 'proposee';
  if not found then
    raise exception 'recuperee_introuvable';
  end if;
end;
$$;
revoke all on function public.prestataire_retirer_recuperee(uuid) from public, anon, authenticated;
grant execute on function public.prestataire_retirer_recuperee(uuid) to authenticated;

-- L'équipe peut aussi proposer (appareil abandonné à l'atelier, par exemple).
create or replace function public.admin_proposer_recuperee(p_code text, p_nom text, p_quantite integer, p_note text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_id uuid;
begin
  select id into v_id from public.demandes where code = p_code;
  if v_id is null then
    raise exception 'dossier_introuvable';
  end if;
  return public.proposer_piece_recuperee(v_id, v_nom, 'equipe', p_nom, p_quantite, p_note);
end;
$$;
revoke all on function public.admin_proposer_recuperee(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.admin_proposer_recuperee(text, text, integer, text) to authenticated;

-- Gérant : accepter (p_valeurs : {piece} pour ajouter à une pièce existante, sinon {categorie, prix_vente} pour
-- créer « nom (occasion) ») ou refuser ({note}). La pièce entre en stock avec un prix d'achat de 0.
create or replace function public.admin_decider_recuperee(p_id uuid, p_accepte boolean, p_valeurs jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_r public.pieces_recuperees;
  v_p public.pieces;
  v_piece uuid;
  v_libelle text;
  v_vente integer;
  v_note text := left(btrim(coalesce(p_valeurs->>'note', '')), 300);
  v_code text;
begin
  select * into v_r from public.pieces_recuperees where id = p_id for update;
  if not found then
    raise exception 'recuperee_introuvable';
  end if;
  if v_r.statut <> 'proposee' then
    raise exception 'recuperee_decidee';
  end if;
  select code into v_code from public.demandes where id = v_r.demande_id;
  if not coalesce(p_accepte, false) then
    update public.pieces_recuperees set statut = 'refusee', decide_par = v_nom, decide_le = now(), note_decision = v_note
    where id = v_r.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'PIÈCE RÉCUPÉRÉE', v_code, v_r.nom || ' refusée' || case when v_note <> '' then ' : ' || v_note else '.' end);
    return;
  end if;

  if nullif(p_valeurs->>'piece', '') is not null then
    begin
      v_piece := (p_valeurs->>'piece')::uuid;
    exception when others then
      raise exception 'piece_introuvable';
    end;
    select * into v_p from public.pieces where id = v_piece for update;
    if not found then
      raise exception 'piece_introuvable';
    end if;
    update public.pieces set quantite = quantite + v_r.quantite, actif = true where id = v_p.id;
  else
    v_libelle := v_r.nom || ' (occasion)';
    begin
      v_vente := coalesce((p_valeurs->>'prix_vente')::integer, 0);
    exception when others then
      raise exception 'piece_invalide';
    end;
    if v_vente not between 0 and 10000000 then
      raise exception 'piece_invalide';
    end if;
    select * into v_p from public.pieces where lower(nom) = lower(v_libelle) for update;
    if found then
      update public.pieces set quantite = quantite + v_r.quantite, actif = true,
        prix_vente = case when v_vente > 0 then v_vente else prix_vente end
      where id = v_p.id;
    else
      insert into public.pieces (nom, categorie, quantite, prix_achat, prix_vente, seuil, actif, occasion)
      values (v_libelle, left(coalesce(nullif(btrim(p_valeurs->>'categorie'), ''), 'Occasion'), 60), v_r.quantite, 0, v_vente, 0, true, true)
      returning * into v_p;
    end if;
  end if;

  update public.pieces_recuperees set statut = 'acceptee', piece_id = v_p.id, decide_par = v_nom, decide_le = now(),
    note_decision = v_note
  where id = v_r.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'STOCK', v_p.nom, 'Pièce récupérée sur ' || coalesce(v_code, 'un dossier') || ' : +' || v_r.quantite ||
    ' (prix d''achat 0).');
end;
$$;
revoke all on function public.admin_decider_recuperee(uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.admin_decider_recuperee(uuid, boolean, jsonb) to authenticated;

-- ============================================================================
-- 4. Lectures : suivi du client, missions du technicien, administration
-- ============================================================================

alter function public.consulter_dossier(text) rename to consulter_dossier_v31;
revoke all on function public.consulter_dossier_v31(text) from public, anon, authenticated;

-- Suivi : frais de diagnostic (montant, dû, réglé ou offert) et inscription à la liste d'attente.
create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v31(p_code);
  v_d public.demandes;
  v_a public.attentes_pieces;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  if v_d.demande_origine is null then
    v_r := v_r || jsonb_build_object('diagnostic', jsonb_build_object(
      'montant', coalesce(v_d.diagnostic_montant, public.frais_diagnostic(v_d)),
      'du', public.diagnostic_du(v_d) > 0,
      'regle_le', case when v_d.diagnostic_moyen is not null and v_d.diagnostic_moyen <> 'offert' then v_d.diagnostic_le end,
      'offert', v_d.diagnostic_moyen = 'offert'));
  end if;
  select * into v_a from public.attentes_pieces where demande_id = v_d.id order by cree_le desc limit 1;
  if found then
    v_r := v_r || jsonb_build_object('liste_attente', jsonb_build_object('le', v_a.cree_le, 'prevenu', v_a.prevenu_le is not null));
  end if;
  return v_r;
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

alter function public.mes_missions() rename to mes_missions_v31;
revoke all on function public.mes_missions_v31() from public, anon, authenticated;

-- Technicien : les pièces récupérables qu'il a notées sur ses missions et la décision du gérant.
create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v31();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(e || jsonb_build_object('pieces_recuperees', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.nom, 'quantite', r.quantite, 'note', r.note,
          'statut', r.statut, 'le', r.propose_le) order by r.propose_le)
        from public.pieces_recuperees r where r.demande_id = d.id), '[]'::jsonb)) order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      join public.demandes d on d.code = e->>'code' and d.prestataire_id = v_moi.id), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon, authenticated;
grant execute on function public.mes_missions() to authenticated;

alter function public.admin_donnees() rename to admin_donnees_v31;
revoke all on function public.admin_donnees_v31() from public, anon, authenticated;

-- Toute l'équipe : liste d'attente et pièces récupérées (les colonnes du diagnostic passent déjà avec les demandes).
create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v31();
begin
  return v_r || jsonb_build_object(
    'attentes_pieces', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'piece', a.piece_id, 'piece_nom', p.nom, 'code', d.code,
        'nom', a.nom, 'telephone', a.telephone, 'note', a.note, 'par', a.par, 'le', a.cree_le,
        'disponible_le', a.disponible_le, 'prevenu_le', a.prevenu_le, 'prevenu_par', a.prevenu_par) order by a.cree_le)
      from public.attentes_pieces a
      left join public.pieces p on p.id = a.piece_id
      left join public.demandes d on d.id = a.demande_id
      where a.prevenu_le is null or a.prevenu_le > now() - interval '30 days'), '[]'),
    'pieces_recuperees', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'code', d.code, 'appareil', a.nom, 'nom', r.nom, 'quantite', r.quantite,
        'note', r.note, 'par', r.propose_par, 'role', r.propose_role, 'le', r.propose_le, 'statut', r.statut,
        'piece', r.piece_id, 'decide_par', r.decide_par, 'decide_le', r.decide_le, 'note_decision', r.note_decision)
        order by r.propose_le desc)
      from public.pieces_recuperees r
      join public.demandes d on d.id = r.demande_id
      join public.appareils a on a.id = d.appareil_id
      where r.statut = 'proposee' or r.decide_le > now() - interval '90 days'), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
