-- 0024 : pièces détachées et stock, contrats d'entretien des entreprises, reçus dans l'espace client.
-- À exécuter une seule fois après 0023_rdv_parts_garanties.sql.
--
-- 1. Pièces : stock de l'atelier. Le technicien note les pièces posées sur sa mission, l'administration
--    peut corriger ; le stock suit tout seul. Le prix d'achat est gardé sur le dossier pour la marge.
-- 2. Contrats : une demande d'abonnement devient un contrat (début, paiement mensuel, trimestriel ou
--    annuel avec un mois offert, technicien référent). Les visites du mois et les factures des échéances
--    sont créées automatiquement à chaque ouverture de l'administration.
-- 3. Espace client : reçus des interventions, garanties des appareils, factures et visites des contrats.

-- ---------- 1. Pièces et stock ----------

create table if not exists public.pieces (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 2 and 120),
  categorie text not null default '' check (char_length(categorie) <= 60),
  quantite integer not null default 0 check (quantite between 0 and 100000),
  prix_achat integer not null default 0 check (prix_achat between 0 and 10000000),
  prix_vente integer not null default 0 check (prix_vente between 0 and 10000000),
  seuil integer not null default 2 check (seuil between 0 and 1000),
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
create unique index if not exists pieces_nom_idx on public.pieces (lower(nom));

create table if not exists public.pieces_dossiers (
  demande_id uuid not null references public.demandes (id) on delete cascade,
  piece_id uuid not null references public.pieces (id) on delete restrict,
  quantite integer not null check (quantite between 1 and 100),
  -- Prix d'achat au moment de la pose : la marge du dossier ne bouge pas si le prix change ensuite.
  prix_achat integer not null check (prix_achat >= 0),
  ajoute_par text not null default '',
  cree_le timestamptz not null default now(),
  primary key (demande_id, piece_id)
);
create index if not exists pieces_dossiers_piece_idx on public.pieces_dossiers (piece_id);

alter table public.pieces enable row level security;
alter table public.pieces_dossiers enable row level security;
revoke all on public.pieces, public.pieces_dossiers from anon, authenticated;

-- Remplace la liste des pièces d'un dossier par p_pieces ([{piece, quantite}]) et ajuste le stock.
-- Rend le texte du journal, ou null quand rien ne change.
create function public.fixer_pieces(p_demande uuid, p_pieces jsonb, p_acteur text) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_r record;
  v_p public.pieces;
  v_change boolean := false;
  v_texte text;
begin
  if jsonb_typeof(coalesce(p_pieces, 'null'::jsonb)) is distinct from 'array' or jsonb_array_length(p_pieces) > 30 then
    raise exception 'pieces_invalides';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_pieces) e
    where jsonb_typeof(e) is distinct from 'object'
      or jsonb_typeof(e->'quantite') is distinct from 'number'
      or coalesce(e->>'piece', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      or (e->>'quantite')::numeric not between 0 and 100
      or (e->>'quantite')::numeric <> trunc((e->>'quantite')::numeric)
  ) then
    raise exception 'pieces_invalides';
  end if;

  for v_r in
    with voulu as (
      select (e->>'piece')::uuid as piece_id, sum((e->>'quantite')::integer) as q
      from jsonb_array_elements(p_pieces) e group by 1
    ), actuel as (
      select piece_id, quantite as q from public.pieces_dossiers where demande_id = p_demande
    )
    select coalesce(v.piece_id, a.piece_id) as piece_id, coalesce(v.q, 0) as nouveau, coalesce(a.q, 0) as ancien
    from voulu v full join actuel a on a.piece_id = v.piece_id
    order by 1
  loop
    continue when v_r.nouveau = v_r.ancien;
    if v_r.nouveau > 100 then
      raise exception 'pieces_invalides';
    end if;
    select * into v_p from public.pieces where id = v_r.piece_id for update;
    if not found or (v_r.ancien = 0 and not v_p.actif) then
      raise exception 'piece_introuvable';
    end if;
    if v_p.quantite < v_r.nouveau - v_r.ancien then
      raise exception 'stock_insuffisant';
    end if;
    update public.pieces set quantite = quantite - (v_r.nouveau - v_r.ancien) where id = v_p.id;
    if v_r.nouveau = 0 then
      delete from public.pieces_dossiers where demande_id = p_demande and piece_id = v_p.id;
    elsif v_r.ancien = 0 then
      insert into public.pieces_dossiers (demande_id, piece_id, quantite, prix_achat, ajoute_par)
      values (p_demande, v_p.id, v_r.nouveau, v_p.prix_achat, left(coalesce(p_acteur, ''), 120));
    else
      update public.pieces_dossiers set quantite = v_r.nouveau where demande_id = p_demande and piece_id = v_p.id;
    end if;
    v_change := true;
  end loop;

  if not v_change then
    return null;
  end if;
  select string_agg(x.quantite || ' × ' || p.nom, ', ' order by p.nom) into v_texte
  from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
  where x.demande_id = p_demande;
  return coalesce('Pièces utilisées : ' || v_texte || '.', 'Plus aucune pièce notée sur ce dossier.');
end;
$$;

revoke all on function public.fixer_pieces(uuid, jsonb, text) from public, anon, authenticated;

create function public.admin_pieces_dossier(p_code text, p_pieces jsonb) returns void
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
  v_texte := public.fixer_pieces(v_d.id, p_pieces, v_nom);
  if v_texte is not null then
    insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'PIÈCES', v_d.code, v_texte);
  end if;
end;
$$;

revoke all on function public.admin_pieces_dossier(text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_pieces_dossier(text, jsonb) to authenticated;

-- Le technicien note les pièces posées tant que sa mission est en cours (avant l'envoi du rapport).
create function public.prestataire_pieces(p_code text, p_pieces jsonb) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_d public.demandes;
  v_texte text;
begin
  select * into v_d from public.demandes where code = p_code and prestataire_id = v_moi.id for update;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if v_d.statut not in ('diagnostic', 'en_cours') then
    raise exception 'etape_invalide';
  end if;
  v_texte := public.fixer_pieces(v_d.id, p_pieces, v_moi.nom);
  if v_texte is not null then
    insert into public.journal_admin (acteur, action, cible, details) values (v_moi.nom, 'PIÈCES', v_d.code, v_texte);
  end if;
end;
$$;

revoke all on function public.prestataire_pieces(text, jsonb) from public, anon, authenticated;
grant execute on function public.prestataire_pieces(text, jsonb) to authenticated;

-- Crée (p_id nul, avec la quantité de départ) ou modifie une pièce. La quantité se change ensuite par admin_stock.
create function public.admin_piece(p_id uuid, p_piece jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_libelle text := btrim(coalesce(p_piece->>'nom', ''));
  v_categorie text := left(btrim(coalesce(p_piece->>'categorie', '')), 60);
  v_achat integer;
  v_vente integer;
  v_seuil integer;
  v_quantite integer;
  v_actif boolean := coalesce((p_piece->>'actif')::boolean, true);
  v_id uuid;
begin
  begin
    v_achat := coalesce((p_piece->>'prix_achat')::integer, 0);
    v_vente := coalesce((p_piece->>'prix_vente')::integer, 0);
    v_seuil := coalesce((p_piece->>'seuil')::integer, 2);
    v_quantite := coalesce((p_piece->>'quantite')::integer, 0);
  exception when others then
    raise exception 'piece_invalide';
  end;
  if char_length(v_libelle) not between 2 and 120 or v_achat not between 0 and 10000000
    or v_vente not between 0 and 10000000 or v_seuil not between 0 and 1000 or v_quantite not between 0 and 100000 then
    raise exception 'piece_invalide';
  end if;
  if exists (select 1 from public.pieces where lower(nom) = lower(v_libelle) and id is distinct from p_id) then
    raise exception 'piece_existe';
  end if;

  if p_id is null then
    insert into public.pieces (nom, categorie, quantite, prix_achat, prix_vente, seuil, actif)
    values (v_libelle, v_categorie, v_quantite, v_achat, v_vente, v_seuil, v_actif)
    returning id into v_id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'STOCK', v_libelle, 'Pièce ajoutée au stock : ' || v_quantite || ' en stock, achat ' ||
      public.montant_fr(v_achat) || ' FCFA, vente ' || public.montant_fr(v_vente) || ' FCFA.');
  else
    update public.pieces set nom = v_libelle, categorie = v_categorie, prix_achat = v_achat, prix_vente = v_vente,
      seuil = v_seuil, actif = v_actif
    where id = p_id returning id into v_id;
    if v_id is null then
      raise exception 'piece_introuvable';
    end if;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'STOCK', v_libelle, case when v_actif then 'Fiche de la pièce modifiée.' else 'Pièce retirée de la liste (plus utilisée).' end);
  end if;
  return v_id;
end;
$$;

revoke all on function public.admin_piece(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_piece(uuid, jsonb) to authenticated;

-- Réapprovisionnement (ajout positif) ou correction d'inventaire (ajout négatif).
create function public.admin_stock(p_id uuid, p_ajout integer, p_note text default '') returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_p public.pieces;
  v_note text := left(btrim(coalesce(p_note, '')), 200);
begin
  if p_ajout is null or p_ajout = 0 or abs(p_ajout) > 100000 then
    raise exception 'quantite_invalide';
  end if;
  select * into v_p from public.pieces where id = p_id for update;
  if not found then
    raise exception 'piece_introuvable';
  end if;
  if v_p.quantite + p_ajout < 0 then
    raise exception 'stock_insuffisant';
  end if;
  update public.pieces set quantite = quantite + p_ajout where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'STOCK', v_p.nom,
    case when p_ajout > 0 then 'Réapprovisionnement : +' || p_ajout else 'Correction du stock : ' || p_ajout end ||
    ' (stock : ' || (v_p.quantite + p_ajout) || ').' || case when v_note <> '' then ' ' || v_note else '' end);
end;
$$;

revoke all on function public.admin_stock(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.admin_stock(uuid, integer, text) to authenticated;

-- Une pièce déjà posée sur un dossier reste pour l'historique : on la retire alors de la liste (actif = faux).
create function public.admin_supprimer_piece(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_p public.pieces;
begin
  if exists (select 1 from public.pieces_dossiers where piece_id = p_id) then
    raise exception 'piece_utilisee';
  end if;
  delete from public.pieces where id = p_id returning * into v_p;
  if not found then
    raise exception 'piece_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'STOCK', v_p.nom, 'Pièce supprimée du stock.');
end;
$$;

revoke all on function public.admin_supprimer_piece(uuid) from public, anon, authenticated;
grant execute on function public.admin_supprimer_piece(uuid) to authenticated;

-- ---------- 2. Contrats d'entretien ----------

-- Mêmes formules que src/pages/abonnements/Abonnements.tsx.
create function public.prix_formule(p_formule text) returns integer
language sql immutable
set search_path = ''
as $$
  select case p_formule
    when 'Essentiel Boutique & TPE' then 45000
    when 'Entreprise PME & Réseau' then 95000
    when 'Sérénité Multi-Sites' then 185000
    else 0 end
$$;

create function public.visites_formule(p_formule text) returns smallint
language sql immutable
set search_path = ''
as $$
  select (case p_formule when 'Essentiel Boutique & TPE' then 1 else 2 end)::smallint
$$;

alter table public.abonnements
  add column if not exists debut date,
  add column if not exists rythme text not null default 'mensuel' check (rythme in ('mensuel', 'trimestriel', 'annuel')),
  add column if not exists prix_mensuel integer check (prix_mensuel is null or prix_mensuel between 0 and 10000000),
  add column if not exists visites_mois smallint check (visites_mois is null or visites_mois between 0 and 8),
  add column if not exists referent_id uuid references public.candidatures_prestataires (id) on delete set null,
  add column if not exists adresse text not null default '' check (char_length(adresse) <= 200),
  add column if not exists note_contrat text not null default '' check (char_length(note_contrat) <= 500);

create table if not exists public.visites_contrats (
  id uuid primary key default gen_random_uuid(),
  abonnement_id uuid not null references public.abonnements (id) on delete cascade,
  -- Premier jour du mois de la visite.
  mois date not null,
  rang smallint not null check (rang between 1 and 8),
  prevue_le timestamptz,
  prestataire_id uuid references public.candidatures_prestataires (id) on delete set null,
  statut text not null default 'a_planifier' check (statut in ('a_planifier', 'planifiee', 'faite', 'annulee')),
  compte_rendu text not null default '' check (char_length(compte_rendu) <= 2000),
  faite_le timestamptz,
  faite_par text not null default '',
  cree_le timestamptz not null default now(),
  unique (abonnement_id, mois, rang)
);
create index if not exists visites_contrats_presta_idx on public.visites_contrats (prestataire_id, mois);

create table if not exists public.factures_contrats (
  id uuid primary key default gen_random_uuid(),
  abonnement_id uuid not null references public.abonnements (id) on delete cascade,
  numero text not null unique,
  -- Période couverte, fin comprise.
  debut date not null,
  fin date not null,
  mois smallint not null check (mois in (1, 3, 12)),
  montant integer not null check (montant >= 0),
  emise_le timestamptz not null default now(),
  paiement_moyen text check (paiement_moyen is null or paiement_moyen in ('especes', 'wave', 'orange_money', 'virement')),
  paiement_le timestamptz,
  unique (abonnement_id, debut)
);

create table if not exists public.compteurs_factures_contrats (
  annee integer primary key,
  dernier integer not null
);

alter table public.visites_contrats enable row level security;
alter table public.factures_contrats enable row level security;
alter table public.compteurs_factures_contrats enable row level security;
revoke all on public.visites_contrats, public.factures_contrats, public.compteurs_factures_contrats from anon, authenticated;

-- Crée les visites du mois en cours et du suivant, et les factures des échéances arrivées.
-- Sans effet quand tout existe déjà : on peut l'appeler aussi souvent que l'on veut.
create function public.preparer_contrats() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
  v_mois date := date_trunc('month', (now() at time zone 'Africa/Dakar'))::date;
  v_a public.abonnements;
  v_m date;
  v_rang integer;
  v_duree integer;
  v_debut date;
  v_tours integer;
  v_numero integer;
  v_annee integer;
begin
  -- Contrat arrêté : ses visites à venir n'ont plus lieu.
  update public.visites_contrats v set statut = 'annulee'
  from public.abonnements a
  where a.id = v.abonnement_id and a.statut <> 'actif' and v.statut in ('a_planifier', 'planifiee') and v.mois >= v_mois;

  for v_a in select * from public.abonnements where statut = 'actif' and debut is not null order by cree_le loop
    -- Visites : mois en cours (dès le début du contrat) et mois suivant.
    v_m := greatest(v_mois, date_trunc('month', v_a.debut)::date);
    while v_m <= (v_mois + interval '1 month')::date loop
      for v_rang in 1 .. coalesce(v_a.visites_mois, public.visites_formule(v_a.formule)) loop
        insert into public.visites_contrats (abonnement_id, mois, rang, prestataire_id)
        values (v_a.id, v_m, v_rang, v_a.referent_id)
        on conflict (abonnement_id, mois, rang) do nothing;
      end loop;
      -- Moins de visites prévues qu'avant : celles en trop, pas encore fixées, disparaissent.
      delete from public.visites_contrats
      where abonnement_id = v_a.id and mois = v_m and statut = 'a_planifier'
        and rang > coalesce(v_a.visites_mois, public.visites_formule(v_a.formule));
      v_m := (v_m + interval '1 month')::date;
    end loop;

    -- Factures : chaque échéance commencée, à la suite de la dernière facture.
    v_duree := case v_a.rythme when 'annuel' then 12 when 'trimestriel' then 3 else 1 end;
    select (max(fin) + 1) into v_debut from public.factures_contrats where abonnement_id = v_a.id;
    v_debut := greatest(coalesce(v_debut, v_a.debut), v_a.debut);
    v_tours := 0;
    while v_debut <= v_jour and v_tours < 60 loop
      v_annee := extract(year from v_debut);
      insert into public.compteurs_factures_contrats as c values (v_annee, 1)
      on conflict (annee) do update set dernier = c.dernier + 1
      returning dernier into v_numero;
      insert into public.factures_contrats (abonnement_id, numero, debut, fin, mois, montant)
      values (v_a.id, 'CTR-' || v_annee || '-' || lpad(v_numero::text, 4, '0'), v_debut,
        (v_debut + make_interval(months => v_duree) - interval '1 day')::date, v_duree,
        -- À l'année : douze mois pour le prix de onze.
        coalesce(v_a.prix_mensuel, public.prix_formule(v_a.formule)) * case v_duree when 12 then 11 else v_duree end)
      on conflict (abonnement_id, debut) do nothing;
      v_debut := (v_debut + make_interval(months => v_duree))::date;
      v_tours := v_tours + 1;
    end loop;
  end loop;
end;
$$;

revoke all on function public.preparer_contrats() from public, anon, authenticated;

create function public.admin_preparer_contrats() returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  perform public.preparer_contrats();
end;
$$;

revoke all on function public.admin_preparer_contrats() from public, anon, authenticated;
grant execute on function public.admin_preparer_contrats() to authenticated;

-- Réglages du contrat. Clés de p_valeurs : statut, debut, rythme, prix_mensuel, visites_mois, referent, adresse, note.
create function public.admin_contrat(p_id uuid, p_valeurs jsonb) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_a public.abonnements;
  v_n public.abonnements;
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
  v_details text[] := '{}';
begin
  select * into v_a from public.abonnements where id = p_id for update;
  if not found then
    raise exception 'abonnement_introuvable';
  end if;
  v_n := v_a;
  begin
    if p_valeurs ? 'statut' then v_n.statut := p_valeurs->>'statut'; end if;
    if p_valeurs ? 'debut' then v_n.debut := (p_valeurs->>'debut')::date; end if;
    if p_valeurs ? 'rythme' then v_n.rythme := p_valeurs->>'rythme'; end if;
    if p_valeurs ? 'prix_mensuel' then v_n.prix_mensuel := (p_valeurs->>'prix_mensuel')::integer; end if;
    if p_valeurs ? 'visites_mois' then v_n.visites_mois := (p_valeurs->>'visites_mois')::smallint; end if;
    if p_valeurs ? 'referent' then v_n.referent_id := (p_valeurs->>'referent')::uuid; end if;
    if p_valeurs ? 'adresse' then v_n.adresse := left(btrim(coalesce(p_valeurs->>'adresse', '')), 200); end if;
    if p_valeurs ? 'note' then v_n.note_contrat := left(btrim(coalesce(p_valeurs->>'note', '')), 500); end if;
  exception when others then
    raise exception 'contrat_invalide';
  end;
  if v_n.statut not in ('demande', 'actif', 'resilie') or v_n.rythme not in ('mensuel', 'trimestriel', 'annuel')
    or coalesce(v_n.prix_mensuel, 0) not between 0 and 10000000 or coalesce(v_n.visites_mois, 0) not between 0 and 8
    or (v_n.debut is not null and v_n.debut not between v_jour - 400 and v_jour + 400) then
    raise exception 'contrat_invalide';
  end if;
  if v_n.referent_id is not null and not exists (
    select 1 from public.candidatures_prestataires where id = v_n.referent_id and statut = 'acceptee') then
    raise exception 'prestataire_introuvable';
  end if;
  -- Une facture émise fixe le début : il ne bouge plus.
  if v_n.debut is distinct from v_a.debut and exists (select 1 from public.factures_contrats where abonnement_id = p_id) then
    raise exception 'debut_fixe';
  end if;
  if v_n.statut = 'actif' then
    v_n.debut := coalesce(v_n.debut, v_jour);
    v_n.prix_mensuel := coalesce(v_n.prix_mensuel, public.prix_formule(v_n.formule));
    v_n.visites_mois := coalesce(v_n.visites_mois, public.visites_formule(v_n.formule));
  end if;

  update public.abonnements set statut = v_n.statut, debut = v_n.debut, rythme = v_n.rythme,
    prix_mensuel = v_n.prix_mensuel, visites_mois = v_n.visites_mois, referent_id = v_n.referent_id,
    adresse = v_n.adresse, note_contrat = v_n.note_contrat
  where id = p_id;

  -- Le nouveau référent reprend les visites pas encore fixées.
  if v_n.referent_id is distinct from v_a.referent_id then
    update public.visites_contrats set prestataire_id = v_n.referent_id
    where abonnement_id = p_id and statut = 'a_planifier';
  end if;

  if v_n.statut <> v_a.statut then
    v_details := v_details || (case v_n.statut when 'actif' then 'Contrat activé' when 'resilie' then 'Contrat résilié'
      else 'Contrat remis en demande' end);
  end if;
  if v_n.debut is distinct from v_a.debut and v_n.debut is not null then
    v_details := v_details || ('début le ' || public.date_fr(v_n.debut::timestamp at time zone 'Africa/Dakar', false));
  end if;
  if v_n.rythme <> v_a.rythme then
    v_details := v_details || ('paiement ' || case v_n.rythme when 'annuel' then 'annuel (un mois offert)'
      when 'trimestriel' then 'trimestriel' else 'mensuel' end);
  end if;
  if v_n.prix_mensuel is distinct from v_a.prix_mensuel and v_n.prix_mensuel is not null then
    v_details := v_details || (public.montant_fr(v_n.prix_mensuel) || ' FCFA par mois');
  end if;
  if v_n.visites_mois is distinct from v_a.visites_mois and v_n.visites_mois is not null then
    v_details := v_details || (v_n.visites_mois || ' visite(s) par mois');
  end if;
  if v_n.referent_id is distinct from v_a.referent_id then
    v_details := v_details || coalesce('référent : ' || (select nom from public.candidatures_prestataires where id = v_n.referent_id),
      'sans référent');
  end if;
  if v_n.adresse <> v_a.adresse or v_n.note_contrat <> v_a.note_contrat then
    v_details := v_details || 'coordonnées du site mises à jour'::text;
  end if;
  if cardinality(v_details) > 0 then
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'CONTRAT', v_a.entreprise,
      upper(left(array_to_string(v_details, ', '), 1)) || substr(array_to_string(v_details, ', '), 2) || '.');
  end if;

  perform public.preparer_contrats();
end;
$$;

revoke all on function public.admin_contrat(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_contrat(uuid, jsonb) to authenticated;

-- Actions sur une visite : planifier (date et technicien), faite (compte rendu), annuler, retablir.
create function public.admin_visite(p_id uuid, p_action text, p_valeurs jsonb default '{}') returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_v public.visites_contrats;
  v_a public.abonnements;
  v_le timestamptz;
  v_presta uuid;
  v_cr text := left(btrim(coalesce(p_valeurs->>'compte_rendu', '')), 2000);
  v_texte text;
begin
  select * into v_v from public.visites_contrats where id = p_id for update;
  if not found then
    raise exception 'visite_introuvable';
  end if;
  select * into v_a from public.abonnements where id = v_v.abonnement_id;

  if p_action = 'planifier' and v_v.statut in ('a_planifier', 'planifiee') then
    begin
      v_le := nullif(p_valeurs->>'le', '')::timestamptz;
      v_presta := nullif(p_valeurs->>'prestataire', '')::uuid;
    exception when others then
      raise exception 'visite_invalide';
    end;
    if v_le is not null and v_le not between now() - interval '60 days' and now() + interval '400 days' then
      raise exception 'date_invalide';
    end if;
    if v_presta is not null and not exists (
      select 1 from public.candidatures_prestataires where id = v_presta and statut = 'acceptee') then
      raise exception 'prestataire_introuvable';
    end if;
    update public.visites_contrats set prevue_le = v_le, prestataire_id = v_presta,
      statut = case when v_le is null then 'a_planifier' else 'planifiee' end
    where id = p_id;
    v_texte := case when v_le is null then 'Visite d’entretien à replanifier.'
      else 'Visite d’entretien prévue le ' || public.date_fr(v_le) ||
        coalesce(' avec ' || (select nom from public.candidatures_prestataires where id = v_presta), '') || '.' end;

  elsif p_action = 'faite' and v_v.statut in ('a_planifier', 'planifiee') then
    if char_length(v_cr) < 5 then
      raise exception 'compte_rendu_requis';
    end if;
    update public.visites_contrats set statut = 'faite', compte_rendu = v_cr, faite_le = now(), faite_par = v_nom,
      prevue_le = coalesce(prevue_le, now())
    where id = p_id;
    v_texte := 'Visite d’entretien faite : ' || v_cr;

  elsif p_action = 'annuler' and v_v.statut in ('a_planifier', 'planifiee') then
    update public.visites_contrats set statut = 'annulee' where id = p_id;
    v_texte := 'Visite d’entretien annulée.';

  elsif p_action = 'retablir' and v_v.statut = 'annulee' and v_a.statut = 'actif' then
    update public.visites_contrats set statut = case when prevue_le is null then 'a_planifier' else 'planifiee' end where id = p_id;
    v_texte := 'Visite d’entretien rétablie.';

  elsif p_action in ('planifier', 'faite', 'annuler', 'retablir') then
    raise exception 'etape_invalide';
  else
    raise exception 'action_inconnue';
  end if;

  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'VISITE', v_a.entreprise, v_texte);
end;
$$;

revoke all on function public.admin_visite(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_visite(uuid, text, jsonb) to authenticated;

-- Le technicien de la visite envoie son compte rendu.
create function public.prestataire_visite(p_id uuid, p_compte_rendu text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_v public.visites_contrats;
  v_cr text := left(btrim(coalesce(p_compte_rendu, '')), 2000);
  v_entreprise text;
begin
  select * into v_v from public.visites_contrats where id = p_id and prestataire_id = v_moi.id for update;
  if not found then
    raise exception 'visite_introuvable';
  end if;
  if v_v.statut not in ('a_planifier', 'planifiee') then
    raise exception 'etape_invalide';
  end if;
  if char_length(v_cr) < 5 then
    raise exception 'compte_rendu_requis';
  end if;
  update public.visites_contrats set statut = 'faite', compte_rendu = v_cr, faite_le = now(), faite_par = v_moi.nom,
    prevue_le = coalesce(prevue_le, now())
  where id = p_id;
  select entreprise into v_entreprise from public.abonnements where id = v_v.abonnement_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi.nom, 'VISITE', v_entreprise, 'Visite d’entretien faite : ' || v_cr);
end;
$$;

revoke all on function public.prestataire_visite(uuid, text) from public, anon, authenticated;
grant execute on function public.prestataire_visite(uuid, text) to authenticated;

-- Encaissement d'une facture de contrat (moyen vide : encaissement annulé).
create function public.admin_facture_contrat(p_id uuid, p_moyen text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_f public.factures_contrats;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_entreprise text;
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money', 'virement') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_f from public.factures_contrats where id = p_id for update;
  if not found then
    raise exception 'facture_introuvable';
  end if;
  if v_moyen is not distinct from v_f.paiement_moyen then
    return;
  end if;
  update public.factures_contrats set paiement_moyen = v_moyen,
    paiement_le = case when v_moyen is null then null else coalesce(v_f.paiement_le, now()) end
  where id = p_id;
  select entreprise into v_entreprise from public.abonnements where id = v_f.abonnement_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FACTURE CONTRAT', v_entreprise, case when v_moyen is null
    then 'Encaissement de la facture ' || v_f.numero || ' annulé.'
    else 'Facture ' || v_f.numero || ' encaissée : ' || public.montant_fr(v_f.montant) || ' FCFA (' ||
      case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' when 'orange_money' then 'Orange Money'
      else 'virement' end || ').' end);
end;
$$;

revoke all on function public.admin_facture_contrat(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_facture_contrat(uuid, text) to authenticated;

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
        'retour_de', o.code,
        'pieces', coalesce((
          select jsonb_agg(jsonb_build_object('piece', x.piece_id, 'nom', p.nom, 'quantite', x.quantite,
            'prix_achat', x.prix_achat, 'par', x.ajoute_par) order by p.nom)
          from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
          where x.demande_id = d.id), '[]'::jsonb)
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
    'pieces', coalesce((
      select jsonb_agg(to_jsonb(p) || jsonb_build_object('utilisees', (
        select coalesce(sum(x.quantite), 0) from public.pieces_dossiers x where x.piece_id = p.id)) order by lower(p.nom))
      from public.pieces p), '[]'),
    'contrats', coalesce((
      select jsonb_agg(to_jsonb(b) || jsonb_build_object(
        'visites', coalesce((
          select jsonb_agg(to_jsonb(v) - 'abonnement_id' order by v.mois desc, v.rang)
          from public.visites_contrats v where v.abonnement_id = b.id), '[]'::jsonb),
        'factures', coalesce((
          select jsonb_agg(to_jsonb(f) - 'abonnement_id' order by f.debut desc)
          from public.factures_contrats f where f.abonnement_id = b.id), '[]'::jsonb)
      ) order by b.cree_le desc)
      from public.abonnements b), '[]'),
    'journal', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.id desc) from public.journal_admin j), '[]')
  );
end;
$$;

-- ---------- Missions du prestataire : pièces et visites d'entretien ----------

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
        -- Comme pour les missions, le numéro du client reste à la coordination.
        'adresse', b.adresse, 'note', b.note_contrat
      ) order by x.prevue_le nulls last, x.mois, x.rang)
      from public.visites_contrats x join public.abonnements b on b.id = x.abonnement_id
      where x.prestataire_id = v_moi.id and x.statut <> 'annulee'
        and x.mois >= (date_trunc('month', now() at time zone 'Africa/Dakar') - interval '2 months')::date), '[]'::jsonb),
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
        'commentaire', v.commentaire,
        'pieces', coalesce((
          select jsonb_agg(jsonb_build_object('piece', x.piece_id, 'nom', p.nom, 'quantite', x.quantite) order by p.nom)
          from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
          where x.demande_id = d.id), '[]'::jsonb)
      ) order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id), '[]'::jsonb)
  );
end;
$$;

-- ---------- 3. Espace client : reçus, garanties, contrats ----------
-- Comme en 0006 : seul ce qui est relié au compte connecté s'affiche en entier.

create or replace function public.mon_espace() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_tel text;
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  select telephone into v_tel from public.profils where user_id = v_uid;
  if v_tel is null then
    raise exception 'profil_requis';
  end if;

  return jsonb_build_object(
    'demandes', coalesce((
      select jsonb_agg(x.j order by x.creee_le desc)
      from (
        select d.creee_le, jsonb_build_object(
          'complet', true, 'code', d.code, 'appareil', a.nom, 'statut', d.statut, 'creee_le', d.creee_le,
          'zone', d.zone, 'estimation_min', d.estimation_min, 'estimation_max', d.estimation_max,
          'montant', d.montant_confirme, 'creneau', d.creneau) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id = v_uid
        union all
        select d.creee_le, jsonb_build_object(
          'complet', false, 'code', d.code, 'appareil', a.nom, 'statut', d.statut, 'creee_le', d.creee_le) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id is null and d.telephone = v_tel
        order by 1 desc
        limit 50
      ) x), '[]'),

    -- Interventions terminées du compte : reçu (si encaissée) et garantie de l'appareil.
    'interventions', coalesce((
      select jsonb_agg(x.j order by x.le desc)
      from (
        select coalesce(d.paiement_le, d.rapport_le, d.creee_le) as le, jsonb_build_object(
          'code', d.code, 'appareil', a.nom, 'service', a.service, 'creee_le', d.creee_le,
          'recu', case when d.paiement_moyen is not null then jsonb_build_object(
            'numero', d.recu_numero, 'le', d.paiement_le, 'moyen', d.paiement_moyen,
            'montant', d.montant_confirme + case when d.frais_livraison_moyen is not null
              then coalesce(d.frais_livraison_montant, 0) else 0 end) end,
          'garantie', case when d.garantie_debut is not null and coalesce(d.garantie_mois, 0) > 0 then jsonb_build_object(
            'mois', d.garantie_mois,
            'jusqu_au', (d.garantie_debut + make_interval(months => d.garantie_mois))::date,
            'active', v_jour <= (d.garantie_debut + make_interval(months => d.garantie_mois))::date) end,
          'retour_garantie', d.demande_origine is not null) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id = v_uid and d.statut = 'terminee'
        order by 1 desc
        limit 100
      ) x), '[]'),

    'commandes', coalesce((
      select jsonb_agg(x.j order by x.creee_le desc)
      from (
        select c.creee_le, jsonb_build_object(
          'complet', true, 'numero', c.numero, 'facture', c.facture, 'recu', c.recu, 'statut', c.statut,
          'creee_le', c.creee_le, 'nom', c.nom_client, 'telephone', c.telephone, 'mode', c.mode_reception,
          'zone', c.zone, 'adresse', c.adresse, 'creneau', c.creneau, 'note', c.note,
          'moyen', c.moyen_paiement, 'frais', c.frais_livraison, 'total', c.total_ttc,
          'lignes', coalesce((
            select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'qte', l.quantite) order by l.nom_produit)
            from public.lignes_commande l where l.commande_id = c.id), '[]')) as j
        from public.commandes c
        where c.compte_id = v_uid
        union all
        select c.creee_le, jsonb_build_object(
          'complet', false, 'numero', c.numero, 'statut', c.statut, 'creee_le', c.creee_le) as j
        from public.commandes c
        where c.compte_id is null and c.telephone = v_tel
        order by 1 desc
        limit 50
      ) x), '[]'),

    'abonnements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'complet', b.compte_id is not null, 'formule', b.formule, 'statut', b.statut, 'cree_le', b.cree_le,
        'entreprise', case when b.compte_id is not null then b.entreprise end,
        'contrat', case when b.compte_id is not null and b.debut is not null then jsonb_build_object(
          'nom', b.nom, 'telephone', b.telephone, 'adresse', b.adresse,
          'debut', b.debut, 'rythme', b.rythme, 'prix_mensuel', b.prix_mensuel, 'visites_mois', b.visites_mois,
          'referent', (select nom from public.candidatures_prestataires where id = b.referent_id),
          'visites', coalesce((
            select jsonb_agg(jsonb_build_object(
              'mois', v.mois, 'prevue_le', v.prevue_le, 'statut', v.statut, 'compte_rendu', v.compte_rendu,
              'faite_le', v.faite_le) order by v.mois desc, v.rang)
            from public.visites_contrats v where v.abonnement_id = b.id and v.statut <> 'annulee'), '[]'::jsonb),
          'factures', coalesce((
            select jsonb_agg(jsonb_build_object(
              'numero', f.numero, 'debut', f.debut, 'fin', f.fin, 'mois', f.mois, 'montant', f.montant,
              'emise_le', f.emise_le, 'paiement_moyen', f.paiement_moyen, 'paiement_le', f.paiement_le) order by f.debut desc)
            from public.factures_contrats f where f.abonnement_id = b.id), '[]'::jsonb)) end
      ) order by b.cree_le desc)
      from public.abonnements b
      where b.compte_id = v_uid or (b.compte_id is null and b.telephone = v_tel)), '[]'),

    'messages', coalesce((
      select jsonb_agg(x.j order by x.cree_le desc)
      from (
        select m.cree_le, jsonb_build_object(
          'objet', m.objet, 'dossier', m.dossier, 'message', m.message, 'cree_le', m.cree_le,
          'reponse', m.reponse, 'repondu_le', m.repondu_le) as j
        from public.messages_clients m
        where m.compte_id = v_uid
        order by m.cree_le desc
        limit 20
      ) x), '[]')
  );
end;
$$;
