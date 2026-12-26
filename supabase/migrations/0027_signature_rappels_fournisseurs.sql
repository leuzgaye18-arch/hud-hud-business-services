-- 0027 : signature du client à la clôture, rappels de rendez-vous la veille, fournisseurs et commandes de pièces.
-- À exécuter une fois, après 0026. Le bilan pour le comptable est calculé dans le site (aucune table).

-- ============================================================================
-- 1. Signature du client à la fin de l'intervention
-- ============================================================================

alter table public.demandes
  add column if not exists signature_le timestamptz,
  add column if not exists signature_nom text check (char_length(signature_nom) <= 80),
  add column if not exists signature_refus text check (char_length(signature_refus) <= 300);

-- L'image (PNG en base64) est rangée à part : elle n'alourdit pas la liste des dossiers et n'est lue
-- que par l'administration, à la demande. Jamais par le client ni par le suivi public.
create table if not exists public.signatures_dossiers (
  demande_id uuid primary key references public.demandes (id) on delete cascade,
  image text not null check (image like 'data:image/png;base64,%' and char_length(image) between 100 and 200000),
  cree_le timestamptz not null default now()
);
alter table public.signatures_dossiers enable row level security;
revoke all on public.signatures_dossiers from anon, authenticated;

-- Clôture : signature obligatoire, ou raison écrite (client absent ou refus).
alter function public.prestataire_agir(text, text, jsonb) rename to prestataire_agir_base;
revoke all on function public.prestataire_agir_base(text, text, jsonb) from public, anon, authenticated;

create function public.prestataire_agir(p_code text, p_action text, p_valeurs jsonb default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_image text := coalesce(p_valeurs->>'signature', '');
  v_signataire text := left(btrim(coalesce(p_valeurs->>'signataire', '')), 80);
  v_refus text := btrim(coalesce(p_valeurs->>'sans_signature', ''));
  v_id uuid;
begin
  if p_action = 'terminer' then
    if v_image <> '' then
      if v_image not like 'data:image/png;base64,%' or char_length(v_image) not between 100 and 200000 then
        raise exception 'signature_invalide';
      end if;
    elsif char_length(v_refus) not between 5 and 300 then
      raise exception 'signature_requise';
    end if;
  end if;

  perform public.prestataire_agir_base(p_code, p_action, p_valeurs);

  if p_action = 'terminer' then
    select id into v_id from public.demandes where code = p_code;
    if v_image <> '' then
      insert into public.signatures_dossiers (demande_id, image) values (v_id, v_image)
      on conflict (demande_id) do update set image = excluded.image, cree_le = now();
      update public.demandes set signature_le = now(), signature_nom = nullif(v_signataire, ''), signature_refus = null
      where id = v_id;
    else
      delete from public.signatures_dossiers where demande_id = v_id;
      update public.demandes set signature_le = null, signature_nom = null, signature_refus = v_refus where id = v_id;
      insert into public.journal_admin (acteur, action, cible, details)
      select c.nom, 'MISE À JOUR INTERVENTION', p_code, 'Clôturé sans signature du client : ' || v_refus
      from public.demandes d join public.candidatures_prestataires c on c.id = d.prestataire_id where d.id = v_id;
    end if;
  end if;
end;
$$;
revoke all on function public.prestataire_agir(text, text, jsonb) from public, anon;
grant execute on function public.prestataire_agir(text, text, jsonb) to authenticated;

-- Image de la signature, pour la fiche du dossier dans l'administration.
create function public.admin_signature(p_code text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_image text;
begin
  perform public.exiger_administrateur();
  select s.image into v_image
  from public.signatures_dossiers s join public.demandes d on d.id = s.demande_id
  where d.code = p_code;
  return v_image;
end;
$$;
revoke all on function public.admin_signature(text) from public, anon, authenticated;
grant execute on function public.admin_signature(text) to authenticated;

-- Suivi public : « signé le … par … », ou non signé. Ni l'image ni la raison du refus.
create or replace function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_base(p_code);
  v_d public.demandes;
  v_remise integer;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  if v_d.signature_le is not null or v_d.signature_refus is not null then
    v_r := v_r || jsonb_build_object('signature', jsonb_build_object(
      'le', v_d.signature_le, 'nom', v_d.signature_nom, 'refus', v_d.signature_refus is not null));
  end if;
  if v_d.remise_code is null and v_d.avoir = 0 then
    return v_r;
  end if;
  v_remise := public.remise_dossier(v_d);
  v_r := v_r || jsonb_build_object('remise', jsonb_build_object(
    'code', v_d.remise_code, 'type', v_d.remise_type, 'valeur', v_d.remise_valeur,
    'parrainage', v_d.parrain_id is not null, 'avoir', v_d.avoir, 'montant', v_remise));
  if jsonb_typeof(v_r->'recu') = 'object' then
    v_r := jsonb_set(v_r, '{recu,montant}', to_jsonb(coalesce(v_d.montant_confirme, 0) - v_remise));
  end if;
  return v_r;
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

-- ============================================================================
-- 2. Rappels de rendez-vous : qui a déjà été prévenu
-- ============================================================================

-- Clé : « rdv:CODE:DATE » ou « visite:ID:DATE ». Si la date change, la clé change : le client est à prévenir de nouveau.
create table if not exists public.rappels_rdv (
  cle text primary key check (char_length(cle) between 5 and 160),
  prevenu_le timestamptz not null default now(),
  par text not null default ''
);
alter table public.rappels_rdv enable row level security;
revoke all on public.rappels_rdv from anon, authenticated;

create function public.admin_rappel(p_cle text, p_prevenu boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  if p_cle is null or char_length(p_cle) not between 5 and 160 or p_cle !~ '^(rdv|visite):' then
    raise exception 'rappel_invalide';
  end if;
  if p_prevenu then
    insert into public.rappels_rdv (cle, par) values (p_cle, v_nom)
    on conflict (cle) do update set prevenu_le = now(), par = excluded.par;
  else
    delete from public.rappels_rdv where cle = p_cle;
  end if;
  -- On garde deux mois d’historique.
  delete from public.rappels_rdv where prevenu_le < now() - interval '60 days';
end;
$$;
revoke all on function public.admin_rappel(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_rappel(text, boolean) to authenticated;

-- ============================================================================
-- 3. Fournisseurs et commandes de pièces (gérant seulement)
-- ============================================================================

create table if not exists public.fournisseurs (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 2 and 80),
  whatsapp text not null default '' check (whatsapp ~ '^(\+221[0-9]{9})?$'),
  note text not null default '' check (char_length(note) <= 300),
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create unique index if not exists fournisseurs_nom_idx on public.fournisseurs (lower(nom));
alter table public.fournisseurs enable row level security;
revoke all on public.fournisseurs from anon, authenticated;

alter table public.pieces add column if not exists fournisseur_id uuid references public.fournisseurs (id) on delete set null;

create sequence if not exists public.commandes_fournisseurs_seq;
create table if not exists public.commandes_fournisseurs (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  fournisseur_id uuid not null references public.fournisseurs (id) on delete restrict,
  statut text not null default 'envoyee' check (statut in ('envoyee', 'recue', 'annulee')),
  note text not null default '' check (char_length(note) <= 300),
  cree_par text not null default '',
  cree_le timestamptz not null default now(),
  recue_le timestamptz,
  total integer not null default 0 check (total >= 0)
);
create table if not exists public.lignes_commandes_fournisseurs (
  commande_id uuid not null references public.commandes_fournisseurs (id) on delete cascade,
  piece_id uuid not null references public.pieces (id) on delete restrict,
  quantite integer not null check (quantite between 1 and 10000),
  quantite_recue integer not null default 0 check (quantite_recue between 0 and 10000),
  prix_achat integer not null default 0 check (prix_achat between 0 and 10000000),
  primary key (commande_id, piece_id)
);
alter table public.commandes_fournisseurs enable row level security;
alter table public.lignes_commandes_fournisseurs enable row level security;
revoke all on public.commandes_fournisseurs, public.lignes_commandes_fournisseurs from anon, authenticated;

-- La réception d'une commande crée sa dépense « Achats ». Les pièces comptent dans le bénéfice quand elles
-- sont posées : le site ne retire donc pas ces dépenses-là du bénéfice une seconde fois.
alter table public.depenses add column if not exists commande_fournisseur_id uuid unique
  references public.commandes_fournisseurs (id) on delete restrict;

create function public.depenses_proteger_achat() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.commande_fournisseur_id is not null then
    raise exception 'depense_liee';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists depenses_proteger_achat on public.depenses;
create trigger depenses_proteger_achat before update or delete on public.depenses
  for each row execute function public.depenses_proteger_achat();

-- Crée ou modifie un fournisseur ; p_valeurs.pieces = identifiants des pièces qu'il fournit.
create function public.admin_fournisseur(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_libelle text := btrim(coalesce(p_valeurs->>'nom', ''));
  v_whatsapp text := coalesce(p_valeurs->>'whatsapp', '');
  v_note text := btrim(coalesce(p_valeurs->>'note', ''));
  v_actif boolean := coalesce((p_valeurs->>'actif')::boolean, true);
  v_pieces uuid[];
  v_id uuid;
begin
  if char_length(v_libelle) not between 2 and 80 or v_whatsapp !~ '^(\+221[0-9]{9})?$' or char_length(v_note) > 300 then
    raise exception 'fournisseur_invalide';
  end if;
  begin
    select coalesce(array_agg(x::uuid), '{}') into v_pieces
    from jsonb_array_elements_text(coalesce(p_valeurs->'pieces', '[]')) x;
  exception when others then
    raise exception 'fournisseur_invalide';
  end;
  if exists (select 1 from public.fournisseurs where lower(nom) = lower(v_libelle) and id is distinct from p_id) then
    raise exception 'fournisseur_existe';
  end if;
  if p_id is null then
    insert into public.fournisseurs (nom, whatsapp, note, actif) values (v_libelle, v_whatsapp, v_note, v_actif)
    returning id into v_id;
  else
    update public.fournisseurs set nom = v_libelle, whatsapp = v_whatsapp, note = v_note, actif = v_actif
    where id = p_id returning id into v_id;
    if v_id is null then
      raise exception 'fournisseur_introuvable';
    end if;
  end if;
  if p_valeurs ? 'pieces' then
    update public.pieces set fournisseur_id = null where fournisseur_id = v_id and not (id = any (v_pieces));
    update public.pieces set fournisseur_id = v_id where id = any (v_pieces);
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FOURNISSEUR', v_libelle, case when p_id is null then 'Fournisseur ajouté.' else 'Fiche du fournisseur modifiée.' end);
  return v_id;
end;
$$;
revoke all on function public.admin_fournisseur(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_fournisseur(uuid, jsonb) to authenticated;

-- Un fournisseur qui a déjà des commandes est seulement retiré de la liste (historique gardé).
create function public.admin_supprimer_fournisseur(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_f public.fournisseurs;
begin
  select * into v_f from public.fournisseurs where id = p_id for update;
  if not found then
    raise exception 'fournisseur_introuvable';
  end if;
  if exists (select 1 from public.commandes_fournisseurs where fournisseur_id = p_id) then
    update public.fournisseurs set actif = false where id = p_id;
    update public.pieces set fournisseur_id = null where fournisseur_id = p_id;
  else
    delete from public.fournisseurs where id = p_id;
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'FOURNISSEUR', v_f.nom, 'Fournisseur retiré.');
end;
$$;
revoke all on function public.admin_supprimer_fournisseur(uuid) from public, anon, authenticated;
grant execute on function public.admin_supprimer_fournisseur(uuid) to authenticated;

-- Bon de commande : p_lignes = [{piece, quantite}]. Le prix d'achat noté est celui de la fiche (estimation).
create function public.admin_commande_fournisseur(p_fournisseur uuid, p_lignes jsonb, p_note text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_f public.fournisseurs;
  v_id uuid;
  v_numero text;
  v_l jsonb;
  v_piece uuid;
  v_qte integer;
  v_prix integer;
  v_total integer := 0;
begin
  select * into v_f from public.fournisseurs where id = p_fournisseur and actif;
  if not found then
    raise exception 'fournisseur_introuvable';
  end if;
  if jsonb_typeof(p_lignes) is distinct from 'array' or jsonb_array_length(p_lignes) not between 1 and 60
    or char_length(coalesce(p_note, '')) > 300 then
    raise exception 'commande_invalide';
  end if;
  v_numero := 'BC-' || to_char(now() at time zone 'Africa/Dakar', 'YYYY') || '-'
    || lpad(nextval('public.commandes_fournisseurs_seq')::text, 4, '0');
  insert into public.commandes_fournisseurs (numero, fournisseur_id, note, cree_par)
  values (v_numero, p_fournisseur, btrim(coalesce(p_note, '')), v_nom) returning id into v_id;
  for v_l in select * from jsonb_array_elements(p_lignes) loop
    begin
      v_piece := (v_l->>'piece')::uuid;
      v_qte := (v_l->>'quantite')::integer;
    exception when others then
      raise exception 'commande_invalide';
    end;
    if v_qte is null or v_qte not between 1 and 10000 then
      raise exception 'commande_invalide';
    end if;
    select prix_achat into v_prix from public.pieces where id = v_piece;
    if not found then
      raise exception 'piece_introuvable';
    end if;
    insert into public.lignes_commandes_fournisseurs (commande_id, piece_id, quantite, prix_achat)
    values (v_id, v_piece, v_qte, v_prix)
    on conflict (commande_id, piece_id) do update set quantite = public.lignes_commandes_fournisseurs.quantite + excluded.quantite;
    v_total := v_total + v_qte * v_prix;
  end loop;
  update public.commandes_fournisseurs set total = v_total where id = v_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FOURNISSEUR', v_numero, 'Commande préparée pour ' || v_f.nom || ' (' || jsonb_array_length(p_lignes) || ' pièce(s)).');
  return jsonb_build_object('id', v_id, 'numero', v_numero);
end;
$$;
revoke all on function public.admin_commande_fournisseur(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_commande_fournisseur(uuid, jsonb, text) to authenticated;

-- Réception : p_lignes = [{piece, quantite, prix_achat}] (quantité reçue, prix payé à l'unité).
-- Le stock augmente, le prix d'achat de la fiche est mis à jour, et la dépense « Achats » est créée.
create function public.admin_recevoir_commande(p_id uuid, p_lignes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_c public.commandes_fournisseurs;
  v_f public.fournisseurs;
  v_ligne public.lignes_commandes_fournisseurs;
  v_l jsonb;
  v_qte integer;
  v_prix integer;
  v_total integer := 0;
begin
  select * into v_c from public.commandes_fournisseurs where id = p_id for update;
  if not found then
    raise exception 'commande_introuvable';
  end if;
  if v_c.statut <> 'envoyee' then
    raise exception 'commande_deja_traitee';
  end if;
  if jsonb_typeof(p_lignes) is distinct from 'array' then
    raise exception 'commande_invalide';
  end if;
  select * into v_f from public.fournisseurs where id = v_c.fournisseur_id;
  for v_ligne in select * from public.lignes_commandes_fournisseurs where commande_id = p_id loop
    v_l := null;
    select x into v_l from jsonb_array_elements(p_lignes) x where x->>'piece' = v_ligne.piece_id::text limit 1;
    begin
      v_qte := coalesce((v_l->>'quantite')::integer, 0);
      v_prix := coalesce((v_l->>'prix_achat')::integer, v_ligne.prix_achat);
    exception when others then
      raise exception 'commande_invalide';
    end;
    if v_qte not between 0 and 10000 or v_prix not between 0 and 10000000 then
      raise exception 'commande_invalide';
    end if;
    update public.lignes_commandes_fournisseurs set quantite_recue = v_qte, prix_achat = v_prix
    where commande_id = p_id and piece_id = v_ligne.piece_id;
    if v_qte > 0 then
      update public.pieces set quantite = quantite + v_qte, prix_achat = v_prix where id = v_ligne.piece_id;
    end if;
    v_total := v_total + v_qte * v_prix;
  end loop;
  update public.commandes_fournisseurs set statut = 'recue', recue_le = now(), total = v_total where id = p_id;
  if v_total > 0 then
    insert into public.depenses (le, categorie, libelle, montant, ajoute_par, commande_fournisseur_id)
    values ((now() at time zone 'Africa/Dakar')::date, 'achats', left('Pièces · ' || v_f.nom || ' · ' || v_c.numero, 160),
      v_total, v_nom, p_id);
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'STOCK', v_c.numero, 'Commande reçue de ' || v_f.nom || ' : ' || public.montant_fr(v_total) || ' FCFA, stock mis à jour.');
end;
$$;
revoke all on function public.admin_recevoir_commande(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_recevoir_commande(uuid, jsonb) to authenticated;

create function public.admin_annuler_commande(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_c public.commandes_fournisseurs;
begin
  select * into v_c from public.commandes_fournisseurs where id = p_id for update;
  if not found then
    raise exception 'commande_introuvable';
  end if;
  if v_c.statut <> 'envoyee' then
    raise exception 'commande_deja_traitee';
  end if;
  update public.commandes_fournisseurs set statut = 'annulee' where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'FOURNISSEUR', v_c.numero, 'Commande annulée.');
end;
$$;
revoke all on function public.admin_annuler_commande(uuid) from public, anon, authenticated;
grant execute on function public.admin_annuler_commande(uuid) to authenticated;

-- ============================================================================
-- 4. Données de l'administration : rappels (tous), fournisseurs et commandes (gérant)
-- ============================================================================

alter function public.admin_donnees() rename to admin_donnees_v26;
revoke all on function public.admin_donnees_v26() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v26();
begin
  v_r := v_r || jsonb_build_object('rappels', coalesce((
    select jsonb_agg(cle) from public.rappels_rdv where prevenu_le > now() - interval '30 days'), '[]'));
  if v_r->>'role' is distinct from 'gerant' then
    return v_r;
  end if;
  return v_r || jsonb_build_object(
    'fournisseurs', coalesce((select jsonb_agg(to_jsonb(f) order by lower(f.nom)) from public.fournisseurs f), '[]'),
    'commandes_fournisseurs', coalesce((
      select jsonb_agg(to_jsonb(c) || jsonb_build_object('lignes', coalesce((
        select jsonb_agg(jsonb_build_object('piece', l.piece_id, 'nom', p.nom, 'quantite', l.quantite,
          'quantite_recue', l.quantite_recue, 'prix_achat', l.prix_achat) order by p.nom)
        from public.lignes_commandes_fournisseurs l join public.pieces p on p.id = l.piece_id
        where l.commande_id = c.id), '[]'::jsonb)) order by c.cree_le desc)
      from public.commandes_fournisseurs c where c.cree_le > now() - interval '400 days'), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
