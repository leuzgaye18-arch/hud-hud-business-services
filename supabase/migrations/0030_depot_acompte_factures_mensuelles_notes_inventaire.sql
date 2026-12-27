-- 0030 : fiche de dépôt, acompte sur les gros devis, facture mensuelle des entreprises, attente de pièce,
-- notes internes, inventaire du stock. À exécuter une seule fois, après 0029.
-- La fiche d'un client et l'étiquette QR sont calculées dans le site (aucune table).

-- ============================================================================
-- 1. Fiche de dépôt : état de l'appareil et accessoires laissés à l'atelier
-- ============================================================================

alter table public.demandes add column if not exists depot jsonb;

-- p_valeurs : {"etat": "...", "accessoires": ["Chargeur", ...], "remarques": "..."} ; null retire la fiche.
create function public.admin_depot(p_code text, p_valeurs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_etat text := btrim(coalesce(p_valeurs->>'etat', ''));
  v_remarques text := btrim(coalesce(p_valeurs->>'remarques', ''));
  v_acc jsonb := '[]'::jsonb;
  v_a text;
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut = 'annulee' or v_d.restitue then
    raise exception 'depot_clos';
  end if;
  if p_valeurs is null then
    update public.demandes set depot = null where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'DÉPÔT', p_code, 'Fiche de dépôt retirée.');
    return;
  end if;
  if char_length(v_etat) not between 2 and 300 or char_length(v_remarques) > 500
    or jsonb_typeof(coalesce(p_valeurs->'accessoires', '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_valeurs->'accessoires', '[]'::jsonb)) > 12 then
    raise exception 'depot_invalide';
  end if;
  for v_a in select btrim(x) from jsonb_array_elements_text(coalesce(p_valeurs->'accessoires', '[]'::jsonb)) x loop
    if char_length(v_a) not between 1 and 60 then
      raise exception 'depot_invalide';
    end if;
    v_acc := v_acc || to_jsonb(v_a);
  end loop;
  update public.demandes set depot = jsonb_build_object(
    'etat', v_etat, 'accessoires', v_acc, 'remarques', v_remarques,
    'le', coalesce(v_d.depot->>'le', to_jsonb(now())#>>'{}'), 'par', v_nom)
  where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'DÉPÔT', p_code, case when v_d.depot is null then 'Fiche de dépôt remplie' else 'Fiche de dépôt modifiée' end
    || case when jsonb_array_length(v_acc) > 0 then ' (accessoires : ' || (
      select string_agg(x, ', ') from jsonb_array_elements_text(v_acc) x) || ').' else ' (sans accessoire).' end);
end;
$$;
revoke all on function public.admin_depot(text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_depot(text, jsonb) to authenticated;

-- ============================================================================
-- 2. Entreprises à facture mensuelle (utile aussi à l'acompte : elles n'en paient pas)
-- ============================================================================

create table if not exists public.clients_mensuels (
  telephone text primary key check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  entreprise text not null check (char_length(entreprise) between 2 and 120),
  actif boolean not null default true,
  ajoute_par text not null default '',
  cree_le timestamptz not null default now()
);
alter table public.clients_mensuels enable row level security;
revoke all on public.clients_mensuels from anon, authenticated;

create or replace function public.numero_senegal(p_telephone text) returns text
language sql immutable set search_path = '' as $$
  select case when x ~ '^(7[05-8]|3[03])\d{7}$' then '+221' || x
              when x ~ '^221(7[05-8]|3[03])\d{7}$' then '+' || x
              when x ~ '^00221(7[05-8]|3[03])\d{7}$' then '+' || substr(x, 3)
              else x end
  from (select regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g') as x) t;
$$;

-- ============================================================================
-- 3. Acompte : devis de 50 000 FCFA ou plus, 30 % avant le début de la réparation
-- ============================================================================

alter table public.demandes
  add column if not exists acompte integer check (acompte is null or acompte > 0),
  add column if not exists acompte_moyen text check (acompte_moyen is null or acompte_moyen in ('especes', 'wave', 'orange_money')),
  add column if not exists acompte_le timestamptz;

-- Montant demandé (arrondi à la centaine supérieure), 0 quand aucun acompte n'est demandé :
-- devis sous 50 000 FCFA, retour sous garantie ou entreprise à facture mensuelle.
create function public.acompte_du(p_d public.demandes) returns integer
language sql stable security definer set search_path = '' as $$
  select case when coalesce(p_d.montant_confirme, 0) >= 50000 and p_d.demande_origine is null
    and not exists (select 1 from public.clients_mensuels c where c.telephone = p_d.telephone and c.actif)
    then (ceil(p_d.montant_confirme * 0.3 / 100.0) * 100)::integer else 0 end;
$$;
revoke all on function public.acompte_du(public.demandes) from public, anon, authenticated;

-- La réparation ne commence pas (ni ne se termine sans avoir commencé) tant que l'acompte demandé n'est pas noté.
create function public.demandes_exiger_acompte() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut is distinct from old.statut and new.statut in ('en_cours', 'terminee')
    and old.statut not in ('en_cours', 'terminee') and new.acompte_le is null and public.acompte_du(new) > 0 then
    raise exception 'acompte_requis';
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_exiger_acompte on public.demandes;
create trigger demandes_exiger_acompte before update of statut on public.demandes
  for each row execute function public.demandes_exiger_acompte();
revoke all on function public.demandes_exiger_acompte() from public, anon, authenticated;

-- Gérant : acompte reçu (moyen), changement de moyen, ou annulation / remboursement (null).
create function public.admin_acompte(p_code text, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_du integer;
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.paiement_moyen is not null then
    raise exception 'dossier_paye';
  end if;
  if v_moyen is null then
    if v_d.acompte_le is null then
      return;
    end if;
    update public.demandes set acompte = null, acompte_moyen = null, acompte_le = null where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'ACOMPTE', p_code, case when v_d.statut = 'annulee' then 'Acompte remboursé au client : '
      else 'Acompte annulé : ' end || public.montant_fr(v_d.acompte) || ' FCFA.');
    return;
  end if;
  if v_d.acompte_le is not null then
    if v_moyen is distinct from v_d.acompte_moyen then
      update public.demandes set acompte_moyen = v_moyen where id = v_d.id;
      insert into public.journal_admin (acteur, action, cible, details)
      values (v_nom, 'ACOMPTE', p_code, 'Moyen de l''acompte corrigé.');
    end if;
    return;
  end if;
  if v_d.statut = 'annulee' then
    raise exception 'dossier_annule';
  end if;
  v_du := public.acompte_du(v_d);
  if v_du = 0 then
    raise exception 'acompte_inutile';
  end if;
  update public.demandes set acompte = v_du, acompte_moyen = v_moyen, acompte_le = now() where id = v_d.id;
  insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
  values (v_d.id, 2, 'Acompte reçu : ' || public.montant_fr(v_du) || ' FCFA. La réparation peut commencer.', clock_timestamp());
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ACOMPTE', p_code, 'Acompte reçu : ' || public.montant_fr(v_du) || ' FCFA ('
    || case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end || ').');
end;
$$;
revoke all on function public.admin_acompte(text, text) from public, anon, authenticated;
grant execute on function public.admin_acompte(text, text) to authenticated;

-- ============================================================================
-- 4. Facture mensuelle : les réparations terminées du mois, réglées en une fois le mois suivant
-- ============================================================================

create table if not exists public.factures_mensuelles (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  telephone text not null,
  entreprise text not null,
  -- Premier jour du mois facturé.
  mois date not null,
  montant integer not null default 0 check (montant >= 0),
  emise_le timestamptz not null default now(),
  paiement_moyen text check (paiement_moyen is null or paiement_moyen in ('especes', 'wave', 'orange_money')),
  paiement_le timestamptz,
  unique (telephone, mois)
);
create table if not exists public.compteurs_factures_mensuelles (
  annee integer primary key,
  dernier integer not null
);
alter table public.factures_mensuelles enable row level security;
alter table public.compteurs_factures_mensuelles enable row level security;
revoke all on public.factures_mensuelles, public.compteurs_factures_mensuelles from anon, authenticated;

alter table public.demandes add column if not exists facture_mensuelle_id uuid
  references public.factures_mensuelles (id) on delete set null;

-- Gérant : coche (ou décoche) une entreprise par son numéro de téléphone.
create function public.admin_client_mensuel(p_telephone text, p_entreprise text, p_actif boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_tel text := public.numero_senegal(p_telephone);
  v_ent text := btrim(coalesce(p_entreprise, ''));
begin
  if v_tel !~ '^\+221(7[05-8]|3[03])\d{7}$' or p_actif is null then
    raise exception 'client_invalide';
  end if;
  if p_actif and char_length(v_ent) not between 2 and 120 then
    raise exception 'entreprise_requise';
  end if;
  insert into public.clients_mensuels (telephone, entreprise, actif, ajoute_par)
  values (v_tel, case when char_length(v_ent) >= 2 then v_ent else 'Entreprise' end, p_actif, v_nom)
  on conflict (telephone) do update set actif = excluded.actif,
    entreprise = case when char_length(v_ent) >= 2 then v_ent else public.clients_mensuels.entreprise end;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FACTURE MENSUELLE', v_tel, case when p_actif then 'Facture mensuelle activée pour ' || v_ent || '.'
    else 'Facture mensuelle arrêtée.' end);
end;
$$;
revoke all on function public.admin_client_mensuel(text, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_client_mensuel(text, text, boolean) to authenticated;

-- Crée les factures des mois écoulés et tient à jour le montant de celles pas encore réglées.
-- Sans effet quand tout existe déjà : appelée à chaque ouverture de l'administration.
create function public.preparer_factures_mensuelles() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_mois_courant date := date_trunc('month', now() at time zone 'Africa/Dakar')::date;
  v_g record;
  v_id uuid;
  v_paye boolean;
  v_annee integer;
  v_rang integer;
begin
  for v_g in
    select d.telephone, c.entreprise, date_trunc('month', d.statut_le at time zone 'Africa/Dakar')::date as mois,
      array_agg(d.id) as ids
    from public.demandes d join public.clients_mensuels c on c.telephone = d.telephone and c.actif
    where d.statut = 'terminee' and d.paiement_moyen is null and d.facture_mensuelle_id is null
      and d.demande_origine is null and d.montant_confirme is not null
      and d.statut_le < v_mois_courant::timestamp at time zone 'Africa/Dakar'
    group by 1, 2, 3
  loop
    select id, paiement_moyen is not null into v_id, v_paye
    from public.factures_mensuelles where telephone = v_g.telephone and mois = v_g.mois;
    if v_id is null then
      v_annee := extract(year from v_g.mois);
      insert into public.compteurs_factures_mensuelles as c values (v_annee, 1)
      on conflict (annee) do update set dernier = c.dernier + 1
      returning dernier into v_rang;
      insert into public.factures_mensuelles (numero, telephone, entreprise, mois)
      values ('FM-' || v_annee || '-' || lpad(v_rang::text, 4, '0'), v_g.telephone, v_g.entreprise, v_g.mois)
      returning id into v_id;
      v_paye := false;
    end if;
    -- Une facture déjà réglée ne grossit plus : ces dossiers-là se paient un par un.
    if not v_paye then
      update public.demandes set facture_mensuelle_id = v_id where id = any (v_g.ids);
    end if;
  end loop;
  update public.factures_mensuelles f set montant = coalesce((
    select sum(coalesce(d.montant_confirme, 0) - public.remise_dossier(d)) from public.demandes d
    where d.facture_mensuelle_id = f.id), 0)
  where f.paiement_moyen is null;
end;
$$;
revoke all on function public.preparer_factures_mensuelles() from public, anon, authenticated;

create or replace function public.admin_preparer_contrats() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_administrateur();
  perform public.preparer_contrats();
  perform public.preparer_factures_mensuelles();
end;
$$;

-- Un dossier rangé dans une facture mensuelle se règle avec elle, pas tout seul.
alter function public.admin_paiement(text, text) rename to admin_paiement_v29;
revoke all on function public.admin_paiement_v29(text, text) from public, anon, authenticated;

create function public.admin_paiement(p_code text, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.demandes where code = p_code and facture_mensuelle_id is not null) then
    raise exception 'facture_mensuelle';
  end if;
  perform public.admin_paiement_v29(p_code, p_moyen);
end;
$$;
revoke all on function public.admin_paiement(text, text) from public, anon, authenticated;
grant execute on function public.admin_paiement(text, text) to authenticated;

-- Gérant : facture réglée (chaque dossier reçoit son reçu, la part du technicien est calculée), ou règlement annulé.
create function public.admin_facture_mensuelle(p_id uuid, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_f public.factures_mensuelles;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_code text;
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_f from public.factures_mensuelles where id = p_id for update;
  if not found then
    raise exception 'facture_introuvable';
  end if;
  if v_moyen is not distinct from v_f.paiement_moyen then
    return;
  end if;
  if not exists (select 1 from public.demandes where facture_mensuelle_id = p_id) then
    raise exception 'facture_vide';
  end if;
  for v_code in select code from public.demandes where facture_mensuelle_id = p_id order by code loop
    perform public.admin_paiement_v29(v_code, v_moyen);
  end loop;
  update public.factures_mensuelles set paiement_moyen = v_moyen,
    paiement_le = case when v_moyen is null then null when v_f.paiement_moyen is not null then v_f.paiement_le else now() end
  where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FACTURE MENSUELLE', v_f.numero, case when v_moyen is null then 'Règlement de la facture annulé.'
    else 'Facture réglée : ' || public.montant_fr(v_f.montant) || ' FCFA ('
      || case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end || ').' end);
end;
$$;
revoke all on function public.admin_facture_mensuelle(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_facture_mensuelle(uuid, text) to authenticated;

-- ============================================================================
-- 5. Dossier en attente d'une pièce commandée
-- ============================================================================

alter table public.demandes
  add column if not exists attente_piece_le timestamptz,
  add column if not exists attente_piece_note text not null default '' check (char_length(attente_piece_note) <= 200),
  add column if not exists attente_commande_id uuid references public.commandes_fournisseurs (id) on delete set null,
  add column if not exists piece_arrivee_le timestamptz;

-- p_action : attendre ({note, commande}), arrivee, fin. Le lien au bon de commande est réservé au gérant.
create function public.admin_attente_piece(p_code text, p_action text, p_valeurs jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_note text := btrim(coalesce(p_valeurs->>'note', ''));
  v_cmd uuid;
  v_c public.commandes_fournisseurs;
  v_etape smallint;
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  v_etape := case when v_d.statut in ('en_cours', 'suspendue') then 3 else 2 end;
  if p_action = 'attendre' then
    if v_d.statut in ('terminee', 'annulee') then
      raise exception 'dossier_clos';
    end if;
    if char_length(v_note) > 200 then
      raise exception 'attente_invalide';
    end if;
    if nullif(p_valeurs->>'commande', '') is not null then
      if public.mon_role_admin() is distinct from 'gerant' then
        raise exception 'reserve_gerant';
      end if;
      begin
        v_cmd := (p_valeurs->>'commande')::uuid;
      exception when others then
        raise exception 'commande_invalide';
      end;
      select * into v_c from public.commandes_fournisseurs where id = v_cmd;
      if not found or v_c.statut = 'annulee' then
        raise exception 'commande_invalide';
      end if;
    elsif v_d.attente_piece_le is not null and public.mon_role_admin() is distinct from 'gerant' then
      -- La secrétaire ne voit pas les commandes : elle garde le lien déjà posé par le gérant.
      v_cmd := v_d.attente_commande_id;
      select * into v_c from public.commandes_fournisseurs where id = v_cmd;
    end if;
    update public.demandes set attente_piece_le = coalesce(v_d.attente_piece_le, now()), attente_piece_note = v_note,
      attente_commande_id = v_cmd,
      piece_arrivee_le = case when v_c.statut = 'recue' then coalesce(v_d.piece_arrivee_le, now()) else null end
    where id = v_d.id;
    if v_d.attente_piece_le is null then
      insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, v_etape, 'Une pièce a été commandée pour votre appareil. Nous vous prévenons dès son arrivée.', clock_timestamp());
    end if;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'ATTENTE PIÈCE', p_code, 'En attente de pièce' || case when v_note <> '' then ' : ' || v_note else '' end
      || case when v_c.numero is not null then ' (bon ' || v_c.numero || ').' else '.' end);
  elsif p_action = 'arrivee' then
    if v_d.attente_piece_le is null then
      raise exception 'pas_en_attente';
    end if;
    if v_d.piece_arrivee_le is not null then
      return;
    end if;
    update public.demandes set piece_arrivee_le = now() where id = v_d.id;
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
    values (v_d.id, v_etape, 'La pièce commandée est arrivée : la réparation reprend.', clock_timestamp());
    insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'ATTENTE PIÈCE', p_code, 'Pièce arrivée.');
  elsif p_action = 'fin' then
    if v_d.attente_piece_le is null then
      return;
    end if;
    update public.demandes set attente_piece_le = null, attente_piece_note = '', attente_commande_id = null,
      piece_arrivee_le = null where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'ATTENTE PIÈCE', p_code, 'Attente de pièce terminée.');
  else
    raise exception 'action_invalide';
  end if;
end;
$$;
revoke all on function public.admin_attente_piece(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_attente_piece(text, text, jsonb) to authenticated;

-- Bon de commande reçu : les dossiers qui l'attendaient passent à « pièce arrivée ».
create function public.commandes_fournisseurs_piece_arrivee() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
begin
  if new.statut = 'recue' and old.statut is distinct from 'recue' then
    for v_d in select * from public.demandes where attente_commande_id = new.id and attente_piece_le is not null
      and piece_arrivee_le is null loop
      update public.demandes set piece_arrivee_le = now() where id = v_d.id;
      insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
      values (v_d.id, case when v_d.statut in ('en_cours', 'suspendue') then 3 else 2 end,
        'La pièce commandée est arrivée : la réparation reprend.', clock_timestamp());
      insert into public.journal_admin (acteur, action, cible, details)
      values ('Hud Hud', 'ATTENTE PIÈCE', v_d.code, 'Pièce arrivée avec le bon ' || new.numero || ' : prévenir le client.');
    end loop;
  end if;
  return null;
end;
$$;
drop trigger if exists commandes_fournisseurs_piece_arrivee on public.commandes_fournisseurs;
create trigger commandes_fournisseurs_piece_arrivee after update of statut on public.commandes_fournisseurs
  for each row execute function public.commandes_fournisseurs_piece_arrivee();
revoke all on function public.commandes_fournisseurs_piece_arrivee() from public, anon, authenticated;

-- Dossier terminé ou annulé : l'attente s'arrête d'elle-même.
create function public.demandes_fin_attente() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.statut in ('terminee', 'annulee') and old.statut is distinct from new.statut then
    new.attente_piece_le := null;
    new.attente_piece_note := '';
    new.attente_commande_id := null;
    new.piece_arrivee_le := null;
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_fin_attente on public.demandes;
create trigger demandes_fin_attente before update of statut on public.demandes
  for each row execute function public.demandes_fin_attente();
revoke all on function public.demandes_fin_attente() from public, anon, authenticated;

-- ============================================================================
-- 6. Notes internes d'un dossier (jamais montrées au client)
-- ============================================================================

create table if not exists public.notes_dossiers (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  auteur text not null,
  role text not null check (role in ('gerant', 'secretaire', 'technicien')),
  auteur_id uuid,
  texte text not null check (char_length(texte) between 2 and 1000),
  cree_le timestamptz not null default now()
);
create index if not exists notes_dossiers_demande_idx on public.notes_dossiers (demande_id, cree_le);
alter table public.notes_dossiers enable row level security;
revoke all on public.notes_dossiers from anon, authenticated;

create function public.ajouter_note(p_demande uuid, p_auteur text, p_role text, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_texte text := btrim(coalesce(p_texte, ''));
begin
  if char_length(v_texte) not between 2 and 1000 then
    raise exception 'note_invalide';
  end if;
  if (select count(*) from public.notes_dossiers where demande_id = p_demande) >= 200 then
    raise exception 'trop_de_notes';
  end if;
  insert into public.notes_dossiers (demande_id, auteur, role, auteur_id, texte)
  values (p_demande, left(coalesce(p_auteur, ''), 120), p_role, (select auth.uid()), v_texte)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.ajouter_note(uuid, text, text, text) from public, anon, authenticated;

create function public.admin_note(p_code text, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_id uuid;
begin
  select id into v_id from public.demandes where code = p_code;
  if v_id is null then
    raise exception 'dossier_introuvable';
  end if;
  return public.ajouter_note(v_id, v_nom, coalesce(public.mon_role_admin(), 'gerant'), p_texte);
end;
$$;
revoke all on function public.admin_note(text, text) from public, anon, authenticated;
grant execute on function public.admin_note(text, text) to authenticated;

-- Le technicien écrit seulement sur les dossiers qui lui sont confiés.
create function public.prestataire_note(p_code text, p_texte text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_id uuid;
begin
  select id into v_id from public.demandes where code = p_code and prestataire_id = v_moi.id;
  if v_id is null then
    raise exception 'mission_introuvable';
  end if;
  return public.ajouter_note(v_id, v_moi.nom, 'technicien', p_texte);
end;
$$;
revoke all on function public.prestataire_note(text, text) from public, anon, authenticated;
grant execute on function public.prestataire_note(text, text) to authenticated;

-- Le gérant retire n'importe quelle note ; la secrétaire, seulement les siennes.
create function public.admin_supprimer_note(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_n public.notes_dossiers;
begin
  select * into v_n from public.notes_dossiers where id = p_id for update;
  if not found then
    raise exception 'note_introuvable';
  end if;
  if public.mon_role_admin() is distinct from 'gerant' and v_n.auteur_id is distinct from (select auth.uid()) then
    raise exception 'reserve_gerant';
  end if;
  delete from public.notes_dossiers where id = p_id;
end;
$$;
revoke all on function public.admin_supprimer_note(uuid) from public, anon, authenticated;
grant execute on function public.admin_supprimer_note(uuid) to authenticated;

-- ============================================================================
-- 7. Inventaire : la secrétaire (ou le gérant) compte, le gérant valide la correction du stock
-- ============================================================================

create table if not exists public.inventaires (
  id uuid primary key default gen_random_uuid(),
  statut text not null default 'a_valider' check (statut in ('a_valider', 'valide', 'refuse')),
  -- [{type: piece|produit, id, nom, attendu, compte}] : « attendu » = stock noté au moment du comptage.
  lignes jsonb not null,
  ecarts integer not null default 0,
  note text not null default '' check (char_length(note) <= 300),
  compte_par text not null default '',
  compte_le timestamptz not null default now(),
  decide_par text,
  decide_le timestamptz,
  note_decision text not null default '' check (char_length(note_decision) <= 300)
);
create index if not exists inventaires_date_idx on public.inventaires (compte_le);
alter table public.inventaires enable row level security;
revoke all on public.inventaires from anon, authenticated;

-- p_lignes : [{type: "piece"|"produit", id, compte}]. Un seul comptage attend la validation à la fois.
create function public.admin_inventaire(p_lignes jsonb, p_note text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_l jsonb;
  v_compte integer;
  v_nom_article text;
  v_attendu integer;
  v_propres jsonb := '[]'::jsonb;
  v_ecarts integer := 0;
  v_id uuid;
begin
  if exists (select 1 from public.inventaires where statut = 'a_valider') then
    raise exception 'inventaire_en_cours';
  end if;
  if jsonb_typeof(p_lignes) is distinct from 'array' or jsonb_array_length(p_lignes) not between 1 and 600
    or char_length(coalesce(p_note, '')) > 300 then
    raise exception 'inventaire_invalide';
  end if;
  for v_l in select * from jsonb_array_elements(p_lignes) loop
    begin
      v_compte := (v_l->>'compte')::integer;
    exception when others then
      raise exception 'inventaire_invalide';
    end;
    if v_compte is null or v_compte not between 0 and 100000 then
      raise exception 'inventaire_invalide';
    end if;
    v_nom_article := null;
    if v_l->>'type' = 'piece' then
      begin
        select nom, quantite into v_nom_article, v_attendu from public.pieces where id = (v_l->>'id')::uuid;
      exception when others then
        raise exception 'inventaire_invalide';
      end;
    elsif v_l->>'type' = 'produit' then
      select nom, stock into v_nom_article, v_attendu from public.produits where id = v_l->>'id';
    else
      raise exception 'inventaire_invalide';
    end if;
    if v_nom_article is null then
      raise exception 'article_introuvable';
    end if;
    if v_propres @> jsonb_build_array(jsonb_build_object('type', v_l->>'type', 'id', v_l->>'id')) then
      raise exception 'inventaire_invalide';
    end if;
    v_propres := v_propres || jsonb_build_array(jsonb_build_object('type', v_l->>'type', 'id', v_l->>'id',
      'nom', v_nom_article, 'attendu', v_attendu, 'compte', v_compte));
    if v_compte <> v_attendu then
      v_ecarts := v_ecarts + 1;
    end if;
  end loop;
  insert into public.inventaires (lignes, ecarts, note, compte_par)
  values (v_propres, v_ecarts, btrim(coalesce(p_note, '')), v_nom) returning id into v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'INVENTAIRE', 'Stock', 'Comptage enregistré : ' || jsonb_array_length(v_propres) || ' article(s), '
    || v_ecarts || ' écart(s). En attente de la validation du gérant.');
  return v_id;
end;
$$;
revoke all on function public.admin_inventaire(jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_inventaire(jsonb, text) to authenticated;

-- Gérant : valider (le stock est corrigé de l'écart compté, même s'il a bougé depuis) ou refuser.
create function public.admin_decider_inventaire(p_id uuid, p_accepte boolean, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_i public.inventaires;
  v_l jsonb;
  v_ecart integer;
  v_faits integer := 0;
begin
  if p_accepte is null or char_length(coalesce(p_note, '')) > 300 then
    raise exception 'inventaire_invalide';
  end if;
  select * into v_i from public.inventaires where id = p_id for update;
  if not found then
    raise exception 'inventaire_introuvable';
  end if;
  if v_i.statut <> 'a_valider' then
    raise exception 'inventaire_clos';
  end if;
  if p_accepte then
    for v_l in select * from jsonb_array_elements(v_i.lignes) loop
      v_ecart := (v_l->>'compte')::integer - (v_l->>'attendu')::integer;
      continue when v_ecart = 0;
      if v_l->>'type' = 'piece' then
        update public.pieces set quantite = greatest(0, quantite + v_ecart) where id = (v_l->>'id')::uuid;
      else
        update public.produits set stock = greatest(0, stock + v_ecart) where id = v_l->>'id';
      end if;
      v_faits := v_faits + 1;
      insert into public.journal_admin (acteur, action, cible, details)
      values (v_nom, 'STOCK', v_l->>'nom', 'Inventaire : ' || case when v_ecart > 0 then '+' else '' end || v_ecart
        || ' (compté ' || (v_l->>'compte') || ', noté ' || (v_l->>'attendu') || ').');
    end loop;
  end if;
  update public.inventaires set statut = case when p_accepte then 'valide' else 'refuse' end, decide_par = v_nom,
    decide_le = now(), note_decision = btrim(coalesce(p_note, '')) where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'INVENTAIRE', 'Stock', case when p_accepte then 'Inventaire validé : ' || v_faits || ' correction(s) du stock.'
    else 'Inventaire refusé.' end);
end;
$$;
revoke all on function public.admin_decider_inventaire(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_decider_inventaire(uuid, boolean, text) to authenticated;

-- Un comptage pas encore validé peut être retiré (pour le refaire) par celui qui l'a fait ou par le gérant.
create function public.admin_retirer_inventaire(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_i public.inventaires;
begin
  select * into v_i from public.inventaires where id = p_id for update;
  if not found then
    raise exception 'inventaire_introuvable';
  end if;
  if v_i.statut <> 'a_valider' then
    raise exception 'inventaire_clos';
  end if;
  if public.mon_role_admin() is distinct from 'gerant' and v_i.compte_par is distinct from v_nom then
    raise exception 'reserve_gerant';
  end if;
  delete from public.inventaires where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'INVENTAIRE', 'Stock', 'Comptage retiré.');
end;
$$;
revoke all on function public.admin_retirer_inventaire(uuid) from public, anon, authenticated;
grant execute on function public.admin_retirer_inventaire(uuid) to authenticated;

-- ============================================================================
-- 8. Lectures : suivi, espace technicien, administration
-- ============================================================================

alter function public.consulter_dossier(text) rename to consulter_dossier_v29;
revoke all on function public.consulter_dossier_v29(text) from public, anon, authenticated;

-- Suivi : acompte demandé ou reçu, fiche de dépôt (sans les remarques internes), attente de pièce (sans la note).
create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v29(p_code);
  v_d public.demandes;
  v_du integer;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  v_du := public.acompte_du(v_d);
  if v_d.acompte_le is not null or (v_du > 0 and v_d.statut <> 'annulee') then
    v_r := v_r || jsonb_build_object('acompte', jsonb_build_object(
      'montant', coalesce(v_d.acompte, v_du), 'le', v_d.acompte_le, 'moyen', v_d.acompte_moyen));
  end if;
  if v_d.depot is not null then
    v_r := v_r || jsonb_build_object('depot', jsonb_build_object(
      'le', v_d.depot->'le', 'etat', v_d.depot->'etat', 'accessoires', v_d.depot->'accessoires'));
  end if;
  if v_d.attente_piece_le is not null then
    v_r := v_r || jsonb_build_object('attente_piece', jsonb_build_object(
      'depuis', v_d.attente_piece_le, 'arrivee', v_d.piece_arrivee_le));
  end if;
  return v_r;
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

alter function public.mes_missions() rename to mes_missions_v29;
revoke all on function public.mes_missions_v29() from public, anon, authenticated;

-- Technicien : notes, dépôt, attente de pièce et acompte en attente, pour ses seules missions.
create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v29();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(e || jsonb_build_object(
        'depot', d.depot - 'par',
        'attente_piece', case when d.attente_piece_le is not null then jsonb_build_object(
          'depuis', d.attente_piece_le, 'arrivee', d.piece_arrivee_le, 'note', d.attente_piece_note) end,
        'acompte_attendu', d.acompte_le is null and public.acompte_du(d) > 0
          and d.statut not in ('en_cours', 'terminee', 'annulee'),
        'notes', coalesce((
          select jsonb_agg(jsonb_build_object('id', n.id, 'auteur', n.auteur, 'role', n.role, 'texte', n.texte,
            'le', n.cree_le, 'moi', n.auteur_id = (select auth.uid())) order by n.cree_le)
          from public.notes_dossiers n where n.demande_id = d.id), '[]'::jsonb)) order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      join public.demandes d on d.code = e->>'code' and d.prestataire_id = v_moi.id), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon, authenticated;
grant execute on function public.mes_missions() to authenticated;

alter function public.admin_donnees() rename to admin_donnees_v29;
revoke all on function public.admin_donnees_v29() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v29();
begin
  -- Pour toute l'équipe : acompte demandé, notes, inventaires, entreprises à facture mensuelle.
  if jsonb_typeof(v_r->'demandes') = 'array' then
    v_r := jsonb_set(v_r, '{demandes}', coalesce((
      select jsonb_agg(e || jsonb_build_object('acompte_du', public.acompte_du(d)) order by o)
      from jsonb_array_elements(v_r->'demandes') with ordinality t(e, o)
      left join public.demandes d on d.code = e->>'code'), '[]'));
  end if;
  v_r := v_r || jsonb_build_object(
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'code', d.code, 'auteur', n.auteur, 'role', n.role, 'texte', n.texte,
        'le', n.cree_le, 'moi', n.auteur_id = (select auth.uid())) order by n.cree_le)
      from public.notes_dossiers n join public.demandes d on d.id = n.demande_id
      where n.cree_le > now() - interval '400 days'), '[]'),
    'inventaires', coalesce((
      select jsonb_agg(to_jsonb(i) order by i.compte_le desc) from public.inventaires i
      where i.compte_le > now() - interval '400 days'), '[]'),
    'clients_mensuels', coalesce((
      select jsonb_agg(jsonb_build_object('telephone', c.telephone, 'entreprise', c.entreprise, 'actif', c.actif)
        order by c.entreprise) from public.clients_mensuels c), '[]'));
  if v_r->>'role' is distinct from 'gerant' then
    return v_r;
  end if;
  return v_r || jsonb_build_object('factures_mensuelles', coalesce((
    select jsonb_agg(to_jsonb(f) || jsonb_build_object('dossiers', coalesce((
      select jsonb_agg(d.code order by d.code) from public.demandes d where d.facture_mensuelle_id = f.id), '[]'::jsonb))
      order by f.mois desc, f.numero desc)
    from public.factures_mensuelles f where f.emise_le > now() - interval '800 days'), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
