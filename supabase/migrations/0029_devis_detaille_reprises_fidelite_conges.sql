-- 0029 : devis détaillé, reprise d'appareils, fidélité, dossiers bloqués, seuil de la boutique, congés des techniciens.
-- À exécuter une seule fois, après 0028. Les photos sans réseau ne demandent rien en base.

-- ---------- 1. Dossiers bloqués : depuis quand le dossier est à son étape ----------

alter table public.demandes add column if not exists statut_le timestamptz;
update public.demandes d set statut_le = coalesce(
  (select max(e.cree_le) from public.suivi_evenements e where e.demande_id = d.id), d.creee_le)
where statut_le is null;
alter table public.demandes alter column statut_le set default now();
alter table public.demandes alter column statut_le set not null;

create or replace function public.demandes_statut_le() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.statut is distinct from old.statut then
    new.statut_le := now();
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_statut_le on public.demandes;
create trigger demandes_statut_le before update of statut on public.demandes
  for each row execute function public.demandes_statut_le();
revoke all on function public.demandes_statut_le() from public, anon, authenticated;

-- ---------- 2. Devis détaillé : lignes du prix (main-d'œuvre, pièces, déplacement) ----------

alter table public.demandes add column if not exists devis_lignes jsonb;

-- Un prix changé sans passer par les lignes : les lignes ne correspondent plus, elles s'effacent.
create or replace function public.demandes_lignes_devis() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.montant_confirme is distinct from old.montant_confirme and new.devis_lignes is not distinct from old.devis_lignes then
    new.devis_lignes := null;
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_lignes_devis on public.demandes;
create trigger demandes_lignes_devis before update of montant_confirme on public.demandes
  for each row execute function public.demandes_lignes_devis();
revoke all on function public.demandes_lignes_devis() from public, anon, authenticated;

-- p_lignes : [{"type": "main_oeuvre|piece|deplacement|autre", "libelle": "...", "montant": 15000}, ...].
-- Le prix du dossier devient la somme des lignes. Liste vide : les lignes sont retirées, le prix ne change pas.
create function public.admin_devis_lignes(p_code text, p_lignes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_l jsonb;
  v_propres jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_montant integer;
begin
  select * into v_d from public.demandes where code = p_code;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut in ('terminee', 'annulee') or v_d.paiement_moyen is not null then
    raise exception 'devis_clos';
  end if;
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 15 then
    raise exception 'lignes_invalides';
  end if;
  if jsonb_array_length(p_lignes) = 0 then
    update public.demandes set devis_lignes = null where id = v_d.id;
    return;
  end if;
  for v_l in select * from jsonb_array_elements(p_lignes) loop
    begin
      v_montant := (v_l->>'montant')::integer;
    exception when others then
      raise exception 'lignes_invalides';
    end;
    if coalesce(v_l->>'type', '') not in ('main_oeuvre', 'piece', 'deplacement', 'autre')
      or char_length(btrim(coalesce(v_l->>'libelle', ''))) not between 2 and 80
      or v_montant is null or v_montant not between 0 and 10000000 then
      raise exception 'lignes_invalides';
    end if;
    v_total := v_total + v_montant;
    v_propres := v_propres || jsonb_build_array(jsonb_build_object(
      'type', v_l->>'type', 'libelle', btrim(v_l->>'libelle'), 'montant', v_montant));
  end loop;
  if v_total <= 0 then
    raise exception 'lignes_invalides';
  end if;
  if v_total is distinct from v_d.montant_confirme then
    perform public.admin_maj_demande(p_code, jsonb_build_object('montant', v_total), 'Devis détaillé');
  end if;
  update public.demandes set devis_lignes = v_propres where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'DEVIS', p_code, 'Devis détaillé en ' || jsonb_array_length(v_propres) || ' ligne(s) : '
    || public.montant_fr(v_total) || ' FCFA.');
end;
$$;
revoke all on function public.admin_devis_lignes(text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_devis_lignes(text, jsonb) to authenticated;

-- ---------- 3. Fidélité : 1 % de chaque réparation payée, déductible ensuite comme remise ----------

alter table public.demandes add column if not exists fidelite integer not null default 0 check (fidelite >= 0);

create table if not exists public.fidelite_gains (
  demande_id uuid primary key references public.demandes (id) on delete cascade,
  compte_id uuid not null references auth.users (id) on delete cascade,
  points integer not null check (points > 0),
  cree_le timestamptz not null default now()
);
create index if not exists fidelite_gains_compte_idx on public.fidelite_gains (compte_id);
alter table public.fidelite_gains enable row level security;
revoke all on public.fidelite_gains from anon, authenticated;

-- Remise totale d'un dossier (code + avoir + points), jamais plus que le prix.
create or replace function public.remise_dossier(p_d public.demandes) returns integer
language sql stable set search_path = '' as $$
  select least(coalesce(p_d.montant_confirme, 0),
    case p_d.remise_type
      when 'montant' then coalesce(p_d.remise_valeur, 0)
      when 'pourcent' then round(coalesce(p_d.montant_confirme, 0) * coalesce(p_d.remise_valeur, 0) / 100.0)::integer
      else 0 end + coalesce(p_d.avoir, 0) + coalesce(p_d.fidelite, 0));
$$;

-- Points disponibles : gagnés, moins ceux posés sur des dossiers non annulés.
create or replace function public.solde_fidelite(p_compte uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (select coalesce(sum(points), 0) from public.fidelite_gains where compte_id = p_compte)
       - (select coalesce(sum(fidelite), 0) from public.demandes where compte_id = p_compte and statut <> 'annulee')::integer;
$$;
revoke all on function public.solde_fidelite(uuid) from public, anon, authenticated;

-- Paiement noté : le compte gagne 1 % de ce qu'il a payé. Paiement annulé : le gain est retiré.
-- Dossier annulé : les points posés reviennent au compte.
create or replace function public.demandes_fidelite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_points integer;
begin
  if new.paiement_moyen is not null and old.paiement_moyen is null and new.compte_id is not null
    and new.demande_origine is null then
    v_points := floor((coalesce(new.montant_confirme, 0) - public.remise_dossier(new)) / 100.0)::integer;
    if v_points > 0 then
      insert into public.fidelite_gains (demande_id, compte_id, points) values (new.id, new.compte_id, v_points)
      on conflict (demande_id) do nothing;
    end if;
  elsif new.paiement_moyen is null and old.paiement_moyen is not null then
    delete from public.fidelite_gains where demande_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists demandes_fidelite on public.demandes;
create trigger demandes_fidelite after update of paiement_moyen on public.demandes
  for each row execute function public.demandes_fidelite();
revoke all on function public.demandes_fidelite() from public, anon, authenticated;

create or replace function public.demandes_liberer_points() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.statut = 'annulee' and old.statut <> 'annulee' and new.paiement_moyen is null then
    new.fidelite := 0;
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_liberer_points on public.demandes;
create trigger demandes_liberer_points before update of statut on public.demandes
  for each row execute function public.demandes_liberer_points();
revoke all on function public.demandes_liberer_points() from public, anon, authenticated;

-- Le gérant pose des points sur un dossier avant le paiement (0 pour les retirer).
create function public.admin_points_fidelite(p_code text, p_points integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_d public.demandes;
  v_max integer;
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.compte_id is null then
    raise exception 'sans_compte';
  end if;
  if v_d.paiement_moyen is not null or v_d.statut = 'annulee' or v_d.montant_confirme is null then
    raise exception 'points_impossibles';
  end if;
  if p_points is null or p_points < 0 then
    raise exception 'points_invalides';
  end if;
  v_max := least(public.solde_fidelite(v_d.compte_id) + v_d.fidelite,
    v_d.montant_confirme - (public.remise_dossier(v_d) - v_d.fidelite));
  if p_points > v_max then
    raise exception 'points_insuffisants';
  end if;
  update public.demandes set fidelite = p_points where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'FIDÉLITÉ', p_code, case when p_points = 0 then 'Points de fidélité retirés du dossier.'
    else public.montant_fr(p_points) || ' points de fidélité déduits (' || public.montant_fr(p_points) || ' FCFA).' end);
end;
$$;
revoke all on function public.admin_points_fidelite(text, integer) from public, anon, authenticated;
grant execute on function public.admin_points_fidelite(text, integer) to authenticated;

-- ---------- 4. Reprise d'appareils : rachat en argent ----------

create table if not exists public.compteurs_reprises (
  annee integer primary key,
  dernier integer not null
);
alter table public.compteurs_reprises enable row level security;
revoke all on public.compteurs_reprises from anon, authenticated;

create table if not exists public.reprises (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  type_appareil text not null check (type_appareil in ('telephone', 'ordinateur', 'tablette', 'console', 'autre')),
  modele text not null check (char_length(modele) between 2 and 120),
  etat text not null check (etat in ('tres_bon', 'bon', 'use', 'en_panne')),
  detail text not null default '' check (char_length(detail) <= 1000),
  photo text not null unique,
  nom text not null check (char_length(nom) between 2 and 80),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  compte_id uuid references auth.users (id) on delete set null,
  statut text not null default 'recue' check (statut in ('recue', 'offre', 'acceptee', 'refusee', 'rachetee', 'annulee')),
  offre integer check (offre is null or offre between 1000 and 5000000),
  note_offre text not null default '' check (char_length(note_offre) <= 300),
  offre_le timestamptz,
  reponse_le timestamptz,
  paye_moyen text check (paye_moyen is null or paye_moyen in ('especes', 'wave', 'orange_money')),
  paye_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists reprises_statut_idx on public.reprises (statut, cree_le);
alter table public.reprises enable row level security;
revoke all on public.reprises from anon, authenticated;

alter table public.depenses add column if not exists reprise_id uuid unique references public.reprises (id) on delete restrict;

create or replace function public.depenses_proteger_achat() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.commande_fournisseur_id is not null or old.reprise_id is not null then
    raise exception 'depense_liee';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Le public propose son appareil (photo déjà déposée dans photos-demandes). Rend le code de suivi.
create function public.creer_reprise(p_type text, p_modele text, p_etat text, p_detail text, p_photo text,
  p_nom text, p_telephone text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_rang integer;
  v_code text;
  v_tel text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
begin
  if v_tel ~ '^(7[05-8]|3[03])\d{7}$' then
    v_tel := '+221' || v_tel;
  end if;
  if coalesce(p_type, '') not in ('telephone', 'ordinateur', 'tablette', 'console', 'autre')
    or coalesce(p_etat, '') not in ('tres_bon', 'bon', 'use', 'en_panne')
    or char_length(btrim(coalesce(p_modele, ''))) not between 2 and 120
    or char_length(btrim(coalesce(p_nom, ''))) not between 2 and 80
    or char_length(coalesce(p_detail, '')) > 1000
    or v_tel !~ '^\+221(7[05-8]|3[03])\d{7}$' then
    raise exception 'reprise_invalide';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'photos-demandes' and name = p_photo)
    or exists (select 1 from public.demandes where photo = p_photo)
    or exists (select 1 from public.reprises where photo = p_photo) then
    raise exception 'photo_introuvable';
  end if;
  -- Pas plus de 3 propositions par numéro et par jour.
  if (select count(*) from public.reprises where telephone = v_tel and cree_le > now() - interval '1 day') >= 3 then
    raise exception 'trop_de_reprises';
  end if;
  insert into public.compteurs_reprises as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_rang;
  v_code := 'RP-' || v_annee || '-' || lpad(v_rang::text, 4, '0') || '-'
    || upper(substr(md5(gen_random_uuid()::text), 1, 4));
  insert into public.reprises (code, type_appareil, modele, etat, detail, photo, nom, telephone, compte_id)
  values (v_code, p_type, btrim(p_modele), p_etat, btrim(coalesce(p_detail, '')), p_photo, btrim(p_nom), v_tel,
    (select auth.uid()));
  return v_code;
end;
$$;
revoke all on function public.creer_reprise(text, text, text, text, text, text, text) from public;
grant execute on function public.creer_reprise(text, text, text, text, text, text, text) to anon, authenticated;

-- Suivi public d'une reprise : jamais le nom ni le téléphone.
create function public.consulter_reprise(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', r.code, 'type', r.type_appareil, 'modele', r.modele, 'etat', r.etat,
    'statut', r.statut, 'offre', r.offre, 'note_offre', nullif(r.note_offre, ''), 'offre_le', r.offre_le,
    'reponse_le', r.reponse_le, 'paye_le', r.paye_le, 'cree_le', r.cree_le)
  from public.reprises r where r.code = upper(btrim(coalesce(p_code, '')));
$$;
revoke all on function public.consulter_reprise(text) from public;
grant execute on function public.consulter_reprise(text) to anon, authenticated;

create function public.repondre_reprise(p_code text, p_accepte boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.reprises;
begin
  select * into v_r from public.reprises where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'reprise_introuvable';
  end if;
  if v_r.statut <> 'offre' or p_accepte is null then
    raise exception 'reponse_impossible';
  end if;
  update public.reprises set statut = case when p_accepte then 'acceptee' else 'refusee' end, reponse_le = now()
  where id = v_r.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', 'REPRISE', v_r.code, case when p_accepte then 'Offre de rachat acceptée : '
    else 'Offre de rachat refusée : ' end || public.montant_fr(v_r.offre) || ' FCFA.');
end;
$$;
revoke all on function public.repondre_reprise(text, boolean) from public;
grant execute on function public.repondre_reprise(text, boolean) to anon, authenticated;

-- Gérant : faire (ou refaire) une offre, noter le rachat payé, ou annuler.
create function public.admin_reprise(p_id uuid, p_action text, p_valeurs jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_r public.reprises;
  v_offre integer;
  v_moyen text := p_valeurs->>'moyen';
  v_dep uuid;
begin
  select * into v_r from public.reprises where id = p_id for update;
  if not found then
    raise exception 'reprise_introuvable';
  end if;
  if p_action = 'offre' then
    if v_r.statut not in ('recue', 'offre', 'refusee') then
      raise exception 'reprise_close';
    end if;
    begin
      v_offre := (p_valeurs->>'offre')::integer;
    exception when others then
      raise exception 'offre_invalide';
    end;
    if v_offre is null or v_offre not between 1000 and 5000000 or char_length(coalesce(p_valeurs->>'note', '')) > 300 then
      raise exception 'offre_invalide';
    end if;
    update public.reprises set statut = 'offre', offre = v_offre, note_offre = btrim(coalesce(p_valeurs->>'note', '')),
      offre_le = now(), reponse_le = null where id = v_r.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'REPRISE', v_r.code, 'Offre de rachat : ' || public.montant_fr(v_offre) || ' FCFA.');
  elsif p_action = 'payer' then
    if v_r.statut <> 'acceptee' then
      raise exception 'reprise_non_acceptee';
    end if;
    if coalesce(v_moyen, '') not in ('especes', 'wave', 'orange_money') then
      raise exception 'moyen_invalide';
    end if;
    update public.reprises set statut = 'rachetee', paye_moyen = v_moyen, paye_le = now() where id = v_r.id;
    insert into public.depenses (le, categorie, libelle, montant, ajoute_par, reprise_id)
    values ((now() at time zone 'Africa/Dakar')::date, 'achats', 'Rachat ' || v_r.code || ' · ' || v_r.modele,
      v_r.offre, v_nom, v_r.id)
    returning id into v_dep;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'REPRISE', v_r.code, 'Appareil racheté ' || public.montant_fr(v_r.offre) || ' FCFA ('
      || case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end || ').');
  elsif p_action = 'annuler' then
    if v_r.statut in ('rachetee', 'annulee') then
      raise exception 'reprise_close';
    end if;
    update public.reprises set statut = 'annulee' where id = v_r.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'REPRISE', v_r.code, 'Reprise annulée.');
  else
    raise exception 'action_invalide';
  end if;
end;
$$;
revoke all on function public.admin_reprise(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_reprise(uuid, text, jsonb) to authenticated;

-- ---------- 5. Boutique : seuil d'alerte de rachat ----------

alter table public.produits add column if not exists seuil integer not null default 2 check (seuil between 0 and 1000);

create or replace function public.admin_produits() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'etat', p.etat, 'sousRubrique', p.sous_rubrique, 'nom', p.nom, 'nomCourt', p.nom_court,
      'detail', p.detail, 'detailCourt', p.detail_court, 'garantie', p.garantie, 'stock', p.stock, 'prix', p.prix,
      'photos', to_jsonb(p.photos), 'qualite', p.qualite, 'caracteristiques', p.caracteristiques,
      'description', p.description, 'actif', p.actif, 'seuil', p.seuil
    ) order by p.sous_rubrique, p.cree_le, p.id)
    from public.produits p
  ), '[]'::jsonb);
end;
$$;

create function public.admin_seuil_produit(p_id text, p_seuil integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_p public.produits;
begin
  if p_seuil is null or p_seuil not between 0 and 1000 then
    raise exception 'seuil_invalide';
  end if;
  update public.produits set seuil = p_seuil where id = p_id returning * into v_p;
  if not found then
    raise exception 'produit_inconnu';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'MATÉRIEL', v_p.nom, 'Alerte de rachat sous ' || p_seuil || ' en stock.');
end;
$$;
revoke all on function public.admin_seuil_produit(text, integer) from public, anon, authenticated;
grant execute on function public.admin_seuil_produit(text, integer) to authenticated;

-- ---------- 6. Congés des techniciens ----------

create table if not exists public.conges (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  du date not null,
  au date not null,
  motif text not null default '' check (char_length(motif) <= 200),
  statut text not null default 'demande' check (statut in ('demande', 'acceptee', 'refusee', 'annulee')),
  note text not null default '' check (char_length(note) <= 200),
  decide_par text,
  decide_le timestamptz,
  cree_le timestamptz not null default now(),
  check (au >= du and au - du <= 60)
);
create index if not exists conges_prestataire_idx on public.conges (prestataire_id, du);
alter table public.conges enable row level security;
revoke all on public.conges from anon, authenticated;

create function public.prestataire_conge(p_action text, p_valeurs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_du date;
  v_au date;
  v_c public.conges;
  v_auj date := (now() at time zone 'Africa/Dakar')::date;
begin
  if p_action = 'demander' then
    begin
      v_du := (p_valeurs->>'du')::date;
      v_au := (p_valeurs->>'au')::date;
    exception when others then
      raise exception 'conge_invalide';
    end;
    if v_du is null or v_au is null or v_du < v_auj or v_au < v_du or v_au - v_du > 60 or v_du > v_auj + 365
      or char_length(coalesce(p_valeurs->>'motif', '')) > 200 then
      raise exception 'conge_invalide';
    end if;
    if exists (select 1 from public.conges where prestataire_id = v_moi.id and statut in ('demande', 'acceptee')
      and du <= v_au and au >= v_du) then
      raise exception 'conge_chevauche';
    end if;
    insert into public.conges (prestataire_id, du, au, motif) values (v_moi.id, v_du, v_au, btrim(coalesce(p_valeurs->>'motif', '')));
  elsif p_action = 'annuler' then
    select * into v_c from public.conges where id = (p_valeurs->>'id')::uuid and prestataire_id = v_moi.id for update;
    if not found then
      raise exception 'conge_introuvable';
    end if;
    if v_c.statut not in ('demande', 'acceptee') or v_c.au < v_auj then
      raise exception 'conge_clos';
    end if;
    update public.conges set statut = 'annulee' where id = v_c.id;
  else
    raise exception 'action_invalide';
  end if;
end;
$$;
revoke all on function public.prestataire_conge(text, jsonb) from public, anon, authenticated;
grant execute on function public.prestataire_conge(text, jsonb) to authenticated;

-- Gérant ou secrétaire : accepter ou refuser une demande de congé.
create function public.admin_conge(p_id uuid, p_accepte boolean, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_c public.conges;
begin
  select * into v_c from public.conges where id = p_id for update;
  if not found then
    raise exception 'conge_introuvable';
  end if;
  if v_c.statut not in ('demande', 'acceptee') or p_accepte is null or char_length(coalesce(p_note, '')) > 200 then
    raise exception 'conge_clos';
  end if;
  if v_c.statut = 'acceptee' and p_accepte then
    return;
  end if;
  update public.conges set statut = case when p_accepte then 'acceptee' else 'refusee' end,
    note = btrim(coalesce(p_note, '')), decide_par = v_nom, decide_le = now() where id = v_c.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'CONGÉ', (select nom from public.candidatures_prestataires where id = v_c.prestataire_id),
    case when p_accepte then 'Congé accepté' else 'Congé refusé' end || ' du ' || to_char(v_c.du, 'DD/MM/YYYY')
      || ' au ' || to_char(v_c.au, 'DD/MM/YYYY') || '.');
end;
$$;
revoke all on function public.admin_conge(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_conge(uuid, boolean, text) to authenticated;

-- ---------- 7. Lectures : suivi, espace client, espace technicien, administration ----------

alter function public.consulter_dossier(text) rename to consulter_dossier_v28;
revoke all on function public.consulter_dossier_v28(text) from public, anon, authenticated;

create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v28(p_code);
  v_d public.demandes;
  v_remise integer;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  if v_d.devis_lignes is not null and jsonb_typeof(v_r->'devis') = 'object' then
    v_r := jsonb_set(v_r, '{devis,lignes}', v_d.devis_lignes);
  end if;
  if v_d.devis_lignes is not null then
    v_r := v_r || jsonb_build_object('lignes', v_d.devis_lignes);
  end if;
  if v_d.fidelite > 0 then
    v_remise := public.remise_dossier(v_d);
    v_r := v_r || jsonb_build_object('remise', jsonb_build_object(
      'code', v_d.remise_code, 'type', v_d.remise_type, 'valeur', v_d.remise_valeur,
      'parrainage', v_d.parrain_id is not null, 'avoir', v_d.avoir, 'fidelite', v_d.fidelite, 'montant', v_remise));
    if jsonb_typeof(v_r->'recu') = 'object' then
      v_r := jsonb_set(v_r, '{recu,montant}', to_jsonb(coalesce(v_d.montant_confirme, 0) - v_remise));
    end if;
  end if;
  return v_r;
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

alter function public.mon_espace() rename to mon_espace_v28;
revoke all on function public.mon_espace_v28() from public, anon, authenticated;

create function public.mon_espace() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.mon_espace_v28();
  v_uid uuid := (select auth.uid());
begin
  if v_r is null or v_uid is null then
    return v_r;
  end if;
  if jsonb_typeof(v_r->'interventions') = 'array' then
    v_r := jsonb_set(v_r, '{interventions}', coalesce((
      select jsonb_agg(case when d.devis_lignes is not null or d.fidelite > 0
        then e || jsonb_strip_nulls(jsonb_build_object('lignes', d.devis_lignes, 'fidelite', nullif(d.fidelite, 0)))
        else e end order by o)
      from jsonb_array_elements(v_r->'interventions') with ordinality t(e, o)
      left join public.demandes d on d.code = e->>'code'), '[]'));
  end if;
  return v_r || jsonb_build_object(
    'fidelite', jsonb_build_object(
      'solde', public.solde_fidelite(v_uid),
      'gagnes', (select coalesce(sum(points), 0) from public.fidelite_gains where compte_id = v_uid),
      'en_cours', (select coalesce(sum(fidelite), 0) from public.demandes
        where compte_id = v_uid and fidelite > 0 and paiement_moyen is null and statut <> 'annulee')),
    'reprises', coalesce((
      select jsonb_agg(jsonb_build_object('code', r.code, 'modele', r.modele, 'statut', r.statut, 'offre', r.offre,
        'cree_le', r.cree_le) order by r.cree_le desc)
      from public.reprises r where r.compte_id = v_uid), '[]'));
end;
$$;
revoke all on function public.mon_espace() from public, anon;
grant execute on function public.mon_espace() to authenticated;

alter function public.mes_missions() rename to mes_missions_v28;
revoke all on function public.mes_missions_v28() from public, anon, authenticated;

create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v28();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  return v_r || jsonb_build_object('conges', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'du', c.du, 'au', c.au, 'motif', c.motif, 'statut', c.statut,
      'note', c.note) order by c.du desc)
    from public.conges c
    where c.prestataire_id = v_moi.id and c.au >= (now() at time zone 'Africa/Dakar')::date - 90), '[]'));
end;
$$;
revoke all on function public.mes_missions() from public, anon, authenticated;
grant execute on function public.mes_missions() to authenticated;

alter function public.admin_donnees() rename to admin_donnees_v28;
revoke all on function public.admin_donnees_v28() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v28();
begin
  -- Congés : toute l'équipe (la secrétaire peut les accepter).
  v_r := v_r || jsonb_build_object('conges', coalesce((
    select jsonb_agg(to_jsonb(c) order by c.du desc) from public.conges c
    where c.au >= (now() at time zone 'Africa/Dakar')::date - 120), '[]'));
  if v_r->>'role' is distinct from 'gerant' then
    return v_r;
  end if;
  return v_r || jsonb_build_object(
    'reprises', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.cree_le desc) from public.reprises r
      where r.cree_le > now() - interval '400 days'), '[]'),
    'fidelite', coalesce((
      select jsonb_object_agg(x.compte_id, public.solde_fidelite(x.compte_id))
      from (select distinct compte_id from public.fidelite_gains) x), '{}'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
