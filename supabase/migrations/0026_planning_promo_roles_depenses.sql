-- 0026 : codes promo et parrainage, rôles de l'équipe (gérant, secrétaire), dépenses.
-- À exécuter une seule fois après 0025_part_apres_pieces.sql.
--
-- 1. Rôles : les administrateurs actuels deviennent « gérant ». Une secrétaire gère les dossiers, clients,
--    planning, stock, contrats et messages, mais ne reçoit ni ne modifie l'argent (encaissements, parts et
--    versements des techniciens, dépenses, codes promo, équipe). Le planning n'a besoin d'aucune table :
--    il lit les rendez-vous des dossiers et les visites des contrats.
-- 2. Codes promo (boutique, réparations ou les deux ; montant ou pourcentage ; date de fin ; maximum
--    d'utilisations) et parrainage : chaque client a un code AMI-XXXXXX. Un nouveau numéro qui l'utilise
--    a 2 000 FCFA de remise ; quand sa réparation est payée, le parrain reçoit un avoir de 2 000 FCFA
--    déduit de sa prochaine réparation. La part du technicien reste calculée avant la remise.
-- 3. Dépenses : notées par le gérant, pour le bénéfice réel des statistiques.
--
-- Plusieurs fonctions existantes sont renommées « …_base » et enveloppées : la nouvelle version ajoute le
-- contrôle du rôle ou les remises sans recopier leur corps. Une migration future qui redéfinit l'une
-- d'elles doit garder cette enveloppe.

-- ---------- 1. Rôles ----------

alter table public.administrateurs
  add column if not exists role text not null default 'gerant' check (role in ('gerant', 'secretaire'));

create or replace function public.mon_role_admin() returns text
language sql stable security definer
set search_path = ''
as $$
  select role from public.administrateurs where user_id = (select auth.uid());
$$;

create or replace function public.exiger_gerant() returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  if public.mon_role_admin() is distinct from 'gerant' then
    raise exception 'reserve_gerant';
  end if;
  return v_nom;
end;
$$;

revoke all on function public.mon_role_admin() from public, anon, authenticated;
revoke all on function public.exiger_gerant() from public, anon, authenticated;

-- Actions sur l'argent : réservées au gérant.
alter function public.admin_paiement(text, text) rename to admin_paiement_base;
alter function public.admin_versement(uuid, integer, text, text) rename to admin_versement_base;
alter function public.admin_supprimer_versement(uuid) rename to admin_supprimer_versement_base;
alter function public.admin_part_prestataire(uuid, integer) rename to admin_part_prestataire_base;
alter function public.admin_facture_contrat(uuid, text) rename to admin_facture_contrat_base;

revoke all on function public.admin_paiement_base(text, text) from public, anon, authenticated;
revoke all on function public.admin_versement_base(uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.admin_supprimer_versement_base(uuid) from public, anon, authenticated;
revoke all on function public.admin_part_prestataire_base(uuid, integer) from public, anon, authenticated;
revoke all on function public.admin_facture_contrat_base(uuid, text) from public, anon, authenticated;

create function public.admin_paiement(p_code text, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_paiement_base(p_code, p_moyen);
end;
$$;

create function public.admin_versement(p_id uuid, p_montant integer, p_moyen text, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_versement_base(p_id, p_montant, p_moyen, p_note);
end;
$$;

create function public.admin_supprimer_versement(p_versement uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_supprimer_versement_base(p_versement);
end;
$$;

create function public.admin_part_prestataire(p_id uuid, p_pourcent integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_part_prestataire_base(p_id, p_pourcent);
end;
$$;

create function public.admin_facture_contrat(p_id uuid, p_moyen text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_gerant();
  perform public.admin_facture_contrat_base(p_id, p_moyen);
end;
$$;

revoke all on function public.admin_paiement(text, text) from public, anon, authenticated;
revoke all on function public.admin_versement(uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.admin_supprimer_versement(uuid) from public, anon, authenticated;
revoke all on function public.admin_part_prestataire(uuid, integer) from public, anon, authenticated;
revoke all on function public.admin_facture_contrat(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_paiement(text, text) to authenticated;
grant execute on function public.admin_versement(uuid, integer, text, text) to authenticated;
grant execute on function public.admin_supprimer_versement(uuid) to authenticated;
grant execute on function public.admin_part_prestataire(uuid, integer) to authenticated;
grant execute on function public.admin_facture_contrat(uuid, text) to authenticated;

-- Équipe : le compte (courriel + mot de passe) est d'abord créé dans Supabase → Authentication → Add user.
create function public.admin_equipe(p_courriel text, p_nom text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_courriel text := lower(btrim(coalesce(p_courriel, '')));
  v_nom text := btrim(coalesce(p_nom, ''));
  v_user uuid;
  v_avant public.administrateurs;
begin
  if p_role not in ('gerant', 'secretaire') then
    raise exception 'role_invalide';
  end if;
  if char_length(v_nom) not between 2 and 80 then
    raise exception 'nom_invalide';
  end if;
  select id into v_user from auth.users where lower(email) = v_courriel;
  if v_user is null then
    raise exception 'compte_introuvable';
  end if;
  select * into v_avant from public.administrateurs where user_id = v_user for update;
  if found and v_avant.role = 'gerant' and p_role <> 'gerant'
    and not exists (select 1 from public.administrateurs where role = 'gerant' and user_id <> v_user) then
    raise exception 'dernier_gerant';
  end if;
  insert into public.administrateurs (user_id, nom, role) values (v_user, v_nom, p_role)
  on conflict (user_id) do update set nom = excluded.nom, role = excluded.role;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'ÉQUIPE', v_nom, case when v_avant.user_id is null
    then 'Membre ajouté : ' || case p_role when 'gerant' then 'gérant' else 'secrétaire' end || '.'
    else 'Rôle : ' || case p_role when 'gerant' then 'gérant' else 'secrétaire' end || '.' end);
end;
$$;

create function public.admin_retirer_membre(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_m public.administrateurs;
begin
  if p_user = (select auth.uid()) then
    raise exception 'pas_soi_meme';
  end if;
  select * into v_m from public.administrateurs where user_id = p_user for update;
  if not found then
    raise exception 'membre_introuvable';
  end if;
  if v_m.role = 'gerant' and not exists (select 1 from public.administrateurs where role = 'gerant' and user_id <> p_user) then
    raise exception 'dernier_gerant';
  end if;
  delete from public.administrateurs where user_id = p_user;
  insert into public.journal_admin (acteur, action, cible, details) values (v_moi, 'ÉQUIPE', v_m.nom, 'Membre retiré de l''administration.');
end;
$$;

revoke all on function public.admin_equipe(text, text, text) from public, anon, authenticated;
revoke all on function public.admin_retirer_membre(uuid) from public, anon, authenticated;
grant execute on function public.admin_equipe(text, text, text) to authenticated;
grant execute on function public.admin_retirer_membre(uuid) to authenticated;

-- ---------- 2. Codes promo et parrainage ----------

create table if not exists public.codes_promo (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,20}$' and code !~ '^AMI-'),
  type text not null check (type in ('montant', 'pourcent')),
  valeur integer not null check (valeur > 0),
  cible text not null default 'tous' check (cible in ('boutique', 'reparations', 'tous')),
  fin date,
  max_utilisations integer check (max_utilisations is null or max_utilisations > 0),
  utilisations integer not null default 0,
  actif boolean not null default true,
  note text not null default '' check (char_length(note) <= 200),
  cree_le timestamptz not null default now(),
  check ((type = 'pourcent' and valeur between 1 and 90) or (type = 'montant' and valeur between 100 and 1000000))
);
alter table public.codes_promo enable row level security;
revoke all on public.codes_promo from anon, authenticated;

alter table public.profils add column if not exists code_parrainage text unique;

alter table public.demandes
  add column if not exists remise_code text,
  add column if not exists remise_type text check (remise_type is null or remise_type in ('montant', 'pourcent')),
  add column if not exists remise_valeur integer check (remise_valeur is null or remise_valeur > 0),
  add column if not exists parrain_id uuid references auth.users (id) on delete set null,
  add column if not exists avoir integer not null default 0 check (avoir >= 0);

alter table public.commandes
  add column if not exists remise_code text,
  add column if not exists remise integer not null default 0 check (remise >= 0);

create table if not exists public.avoirs (
  id uuid primary key default gen_random_uuid(),
  compte_id uuid not null references auth.users (id) on delete cascade,
  montant integer not null check (montant > 0),
  origine_demande uuid not null unique references public.demandes (id) on delete cascade,
  utilise_sur uuid references public.demandes (id) on delete set null,
  cree_le timestamptz not null default now()
);
create index if not exists avoirs_compte_idx on public.avoirs (compte_id) where utilise_sur is null;
alter table public.avoirs enable row level security;
revoke all on public.avoirs from anon, authenticated;

-- Remise totale d'un dossier (code + avoir), jamais plus que le prix.
create or replace function public.remise_dossier(p_d public.demandes) returns integer
language sql stable set search_path = '' as $$
  select least(coalesce(p_d.montant_confirme, 0),
    case p_d.remise_type
      when 'montant' then coalesce(p_d.remise_valeur, 0)
      when 'pourcent' then round(coalesce(p_d.montant_confirme, 0) * coalesce(p_d.remise_valeur, 0) / 100.0)::integer
      else 0 end + coalesce(p_d.avoir, 0));
$$;

-- Vérifie un code pour une réparation ou une commande. Renvoie type, valeur, id du code ou du parrain.
create or replace function public.code_applicable(p_code text, p_cible text, p_telephone text,
  out o_code text, out o_type text, out o_valeur integer, out o_promo uuid, out o_parrain uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_tel text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
  v_p public.codes_promo;
  v_f public.profils;
begin
  if v_code = '' then
    return;
  end if;
  o_code := v_code;
  if v_code ~ '^AMI-' then
    select * into v_f from public.profils where code_parrainage = v_code and role = 'client';
    if not found then
      raise exception 'code_invalide';
    end if;
    if p_cible <> 'reparations' then
      raise exception 'code_reparations';
    end if;
    if v_f.user_id = (select auth.uid()) or v_f.telephone = v_tel
      or (length(v_tel) > 4 and right(regexp_replace(v_f.telephone, '\D', '', 'g'), 9) = right(regexp_replace(v_tel, '\D', '', 'g'), 9)) then
      raise exception 'parrainage_soi_meme';
    end if;
    if exists (select 1 from public.demandes where right(regexp_replace(telephone, '\D', '', 'g'), 9) = right(regexp_replace(v_tel, '\D', '', 'g'), 9)) then
      raise exception 'parrainage_deja_client';
    end if;
    o_type := 'montant'; o_valeur := 2000; o_parrain := v_f.user_id;
    return;
  end if;
  select * into v_p from public.codes_promo where code = v_code;
  if not found or not v_p.actif then
    raise exception 'code_invalide';
  end if;
  if v_p.fin is not null and v_p.fin < (now() at time zone 'Africa/Dakar')::date then
    raise exception 'code_expire';
  end if;
  if v_p.max_utilisations is not null and v_p.utilisations >= v_p.max_utilisations then
    raise exception 'code_epuise';
  end if;
  if v_p.cible <> 'tous' and v_p.cible <> p_cible then
    if v_p.cible = 'boutique' then
      raise exception 'code_boutique';
    end if;
    raise exception 'code_reparations';
  end if;
  o_type := v_p.type; o_valeur := v_p.valeur; o_promo := v_p.id;
end;
$$;
revoke all on function public.code_applicable(text, text, text) from public, anon, authenticated;

-- Aperçu côté client avant l'envoi (le code est vérifié à nouveau à l'enregistrement).
create or replace function public.verifier_code(p_code text, p_cible text, p_telephone text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
begin
  if p_cible not in ('boutique', 'reparations') then
    raise exception 'code_invalide';
  end if;
  select * into v from public.code_applicable(p_code, p_cible, p_telephone);
  if v.o_type is null then
    return null;
  end if;
  return jsonb_build_object('code', v.o_code, 'type', v.o_type, 'valeur', v.o_valeur, 'parrainage', v.o_parrain is not null);
end;
$$;
revoke all on function public.verifier_code(text, text, text) from public;
grant execute on function public.verifier_code(text, text, text) to anon, authenticated;

-- Avoir disponible → posé sur le dossier ouvert le plus ancien du compte, s'il n'en a pas déjà un.
create or replace function public.attribuer_avoirs(p_compte uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.avoirs;
  v_d uuid;
begin
  if p_compte is null then
    return;
  end if;
  for v_a in select * from public.avoirs where compte_id = p_compte and utilise_sur is null order by cree_le for update loop
    select id into v_d from public.demandes
    where compte_id = p_compte and avoir = 0 and paiement_moyen is null and statut not in ('terminee', 'annulee')
      and demande_origine is null
    order by creee_le limit 1 for update;
    exit when v_d is null;
    update public.avoirs set utilise_sur = v_d where id = v_a.id;
    update public.demandes set avoir = v_a.montant where id = v_d;
    v_d := null;
  end loop;
end;
$$;
revoke all on function public.attribuer_avoirs(uuid) from public, anon, authenticated;

-- Dossier annulé avant paiement : son avoir redevient disponible.
create or replace function public.demandes_liberer_avoir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut = 'annulee' and old.statut <> 'annulee' and new.paiement_moyen is null and new.avoir > 0 then
    update public.avoirs set utilise_sur = null where utilise_sur = new.id;
    new.avoir := 0;
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_liberer_avoir on public.demandes;
create trigger demandes_liberer_avoir before update of statut on public.demandes
for each row execute function public.demandes_liberer_avoir();

-- Réparation d'un filleul payée : le parrain gagne son avoir.
create or replace function public.demandes_recompenser_parrain() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.parrain_id is not null and new.paiement_moyen is not null and old.paiement_moyen is null then
    insert into public.avoirs (compte_id, montant, origine_demande) values (new.parrain_id, 2000, new.id)
    on conflict (origine_demande) do nothing;
    perform public.attribuer_avoirs(new.parrain_id);
  end if;
  if new.statut = 'annulee' and old.statut <> 'annulee' and new.compte_id is not null then
    perform public.attribuer_avoirs(new.compte_id);
  end if;
  return null;
end;
$$;
drop trigger if exists demandes_recompenser_parrain on public.demandes;
create trigger demandes_recompenser_parrain after update of paiement_moyen, statut on public.demandes
for each row execute function public.demandes_recompenser_parrain();

revoke all on function public.demandes_liberer_avoir() from public, anon, authenticated;
revoke all on function public.demandes_recompenser_parrain() from public, anon, authenticated;

-- Création d'une demande : même règles que 0023, plus le code (promo ou parrainage) et l'avoir du compte.
drop function if exists public.creer_demande(text, text, text, text, text, text, date, text);

create function public.creer_demande(
  p_appareil text,
  p_zone text,
  p_telephone text,
  p_detail text,
  p_photo text,
  p_mode text default 'sur_place',
  p_jour date default null,
  p_moment text default '',
  p_code text default ''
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
  v_r record;
  v_id uuid;
  v_compte uuid;
begin
  select * into v_appareil from public.appareils where id = p_appareil;
  if not found then
    raise exception 'appareil_inconnu';
  end if;

  if v_mode not in ('sur_place', 'livraison', 'depot') then
    raise exception 'mode_invalide';
  end if;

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

  perform pg_advisory_xact_lock(hashtext(v_telephone));
  if (
    select count(*) from public.demandes
    where telephone = v_telephone and creee_le > now() - interval '1 day'
  ) >= 5 then
    raise exception 'trop_de_demandes';
  end if;

  -- Code vérifié avant l'insertion : la règle « nouveau numéro » du parrainage voit l'état d'avant.
  select * into v_r from public.code_applicable(p_code, 'reparations', v_telephone);
  if v_r.o_promo is not null then
    perform 1 from public.codes_promo where id = v_r.o_promo for update;
    update public.codes_promo set utilisations = utilisations + 1
    where id = v_r.o_promo and (max_utilisations is null or utilisations < max_utilisations);
    if not found then
      raise exception 'code_epuise';
    end if;
  end if;

  insert into public.compteurs_demandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;

  v_code := 'HH-' || v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0')
    || '-' || public.suffixe_aleatoire();

  insert into public.demandes
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max, mode,
     rdv_souhait_jour, rdv_souhait_moment, remise_code, remise_type, remise_valeur, parrain_id)
  values
    (v_code, v_appareil.id, trim(p_zone), v_telephone, trim(coalesce(p_detail, '')), p_photo,
     v_appareil.estimation_min, v_appareil.estimation_max, v_mode, p_jour, v_moment,
     v_r.o_code, v_r.o_type, v_r.o_valeur, v_r.o_parrain)
  returning id, compte_id into v_id, v_compte;

  perform public.attribuer_avoirs(v_compte);
  return v_code;
end;
$$;

revoke all on function public.creer_demande(text, text, text, text, text, text, date, text, text) from public;
grant execute on function public.creer_demande(text, text, text, text, text, text, date, text, text) to anon, authenticated;

-- Commande de la boutique : mêmes règles que 0002, plus le code promo (sur les articles, pas la livraison).
drop function if exists public.creer_commande(text, text, text, text, text, text, text, text, jsonb);

create function public.creer_commande(
  p_nom text,
  p_telephone text,
  p_mode text,
  p_zone text,
  p_adresse text,
  p_creneau text,
  p_note text,
  p_moyen text,
  p_articles jsonb,
  p_code text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_telephone text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
  v_numero integer;
  v_suffixe text;
  v_commande_id uuid;
  v_frais integer := case when p_mode = 'domicile' then 2500 else 0 end;
  v_sous_total integer := 0;
  v_item jsonb;
  v_prod public.produits;
  v_qte integer;
  v_r record;
  v_remise integer := 0;
begin
  if jsonb_typeof(p_articles) <> 'array' or jsonb_array_length(p_articles) = 0 then
    raise exception 'panier_vide';
  end if;

  perform pg_advisory_xact_lock(hashtext('cmd:' || v_telephone));
  if (
    select count(*) from public.commandes
    where telephone = v_telephone and creee_le > now() - interval '1 day'
  ) >= 10 then
    raise exception 'trop_de_commandes';
  end if;

  for v_item in select * from jsonb_array_elements(p_articles) loop
    v_qte := coalesce((v_item->>'qte')::integer, 0);
    if v_qte < 1 or v_qte > 50 then
      raise exception 'quantite_invalide';
    end if;

    select * into v_prod from public.produits where id = v_item->>'id' and actif = true for update;
    if not found then
      raise exception 'produit_inconnu';
    end if;
    if v_prod.stock < v_qte then
      raise exception 'stock_insuffisant';
    end if;

    v_sous_total := v_sous_total + (v_prod.prix * v_qte);
  end loop;

  select * into v_r from public.code_applicable(p_code, 'boutique', v_telephone);
  if v_r.o_promo is not null then
    perform 1 from public.codes_promo where id = v_r.o_promo for update;
    update public.codes_promo set utilisations = utilisations + 1
    where id = v_r.o_promo and (max_utilisations is null or utilisations < max_utilisations);
    if not found then
      raise exception 'code_epuise';
    end if;
    v_remise := least(v_sous_total, case v_r.o_type
      when 'pourcent' then round(v_sous_total * v_r.o_valeur / 100.0)::integer else v_r.o_valeur end);
  end if;

  insert into public.compteurs_commandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;

  v_suffixe := v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0');

  insert into public.commandes (
    numero, facture, recu, nom_client, telephone, mode_reception, zone, adresse,
    creneau, note, moyen_paiement, frais_livraison, total_ttc, remise_code, remise
  ) values (
    'HH-CMD-' || v_suffixe,
    'FAC-' || v_suffixe,
    'RC-' || v_suffixe,
    trim(p_nom),
    v_telephone,
    p_mode,
    trim(p_zone),
    trim(coalesce(p_adresse, '')),
    trim(p_creneau),
    trim(coalesce(p_note, '')),
    p_moyen,
    v_frais,
    v_sous_total + v_frais - v_remise,
    v_r.o_code,
    v_remise
  ) returning id into v_commande_id;

  for v_item in select * from jsonb_array_elements(p_articles) loop
    v_qte := (v_item->>'qte')::integer;
    select * into v_prod from public.produits where id = v_item->>'id';

    insert into public.lignes_commande (commande_id, produit_id, nom_produit, prix_unitaire, quantite)
    values (v_commande_id, v_prod.id, v_prod.nom, v_prod.prix, v_qte);

    update public.produits set stock = stock - v_qte where id = v_prod.id;
  end loop;

  return jsonb_build_object(
    'numero', 'HH-CMD-' || v_suffixe,
    'facture', 'FAC-' || v_suffixe,
    'recu', 'RC-' || v_suffixe,
    'total_ttc', v_sous_total + v_frais - v_remise,
    'remise', v_remise
  );
end;
$$;

revoke all on function public.creer_commande(text, text, text, text, text, text, text, text, jsonb, text) from public;
grant execute on function public.creer_commande(text, text, text, text, text, text, text, text, jsonb, text) to anon, authenticated;

-- Gestion des codes promo (gérant).
create function public.admin_code_promo(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_code text := upper(btrim(coalesce(p_valeurs->>'code', '')));
  v_id uuid;
  v_fin date;
  v_max integer;
begin
  if jsonb_typeof(p_valeurs) <> 'object' then
    raise exception 'code_invalide';
  end if;
  begin
    v_fin := nullif(p_valeurs->>'fin', '')::date;
    v_max := nullif(p_valeurs->>'max_utilisations', '')::integer;
  exception when others then
    raise exception 'code_invalide';
  end;
  if exists (select 1 from public.profils where code_parrainage = v_code) then
    raise exception 'code_existe';
  end if;
  begin
    if p_id is null then
      insert into public.codes_promo (code, type, valeur, cible, fin, max_utilisations, actif, note)
      values (v_code, p_valeurs->>'type', (p_valeurs->>'valeur')::integer, coalesce(p_valeurs->>'cible', 'tous'),
        v_fin, v_max, coalesce((p_valeurs->>'actif')::boolean, true), btrim(coalesce(p_valeurs->>'note', '')))
      returning id into v_id;
    else
      update public.codes_promo set code = v_code, type = p_valeurs->>'type', valeur = (p_valeurs->>'valeur')::integer,
        cible = coalesce(p_valeurs->>'cible', 'tous'), fin = v_fin, max_utilisations = v_max,
        actif = coalesce((p_valeurs->>'actif')::boolean, true), note = btrim(coalesce(p_valeurs->>'note', ''))
      where id = p_id returning id into v_id;
      if v_id is null then
        raise exception 'code_introuvable';
      end if;
    end if;
  exception
    when unique_violation then raise exception 'code_existe';
    when check_violation or invalid_text_representation or not_null_violation then raise exception 'code_invalide';
  end;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'CODE PROMO', v_code, case when p_id is null then 'Code créé.' else 'Code modifié.' end);
  return v_id;
end;
$$;

create function public.admin_supprimer_code(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_c public.codes_promo;
begin
  delete from public.codes_promo where id = p_id returning * into v_c;
  if v_c.id is null then
    raise exception 'code_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values (v_moi, 'CODE PROMO', v_c.code, 'Code supprimé.');
end;
$$;

revoke all on function public.admin_code_promo(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_supprimer_code(uuid) from public, anon, authenticated;
grant execute on function public.admin_code_promo(uuid, jsonb) to authenticated;
grant execute on function public.admin_supprimer_code(uuid) to authenticated;

-- ---------- 3. Dépenses ----------

create table if not exists public.depenses (
  id uuid primary key default gen_random_uuid(),
  le date not null,
  categorie text not null check (categorie in ('loyer', 'transport', 'carburant', 'salaires', 'achats', 'factures', 'autre')),
  libelle text not null default '' check (char_length(libelle) <= 160),
  montant integer not null check (montant between 1 and 100000000),
  ajoute_par text not null default '',
  cree_le timestamptz not null default now()
);
create index if not exists depenses_le_idx on public.depenses (le);
alter table public.depenses enable row level security;
revoke all on public.depenses from anon, authenticated;

create function public.admin_depense(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_id uuid;
  v_le date;
  v_montant integer;
begin
  begin
    v_le := (p_valeurs->>'le')::date;
    v_montant := (p_valeurs->>'montant')::integer;
  exception when others then
    raise exception 'depense_invalide';
  end;
  if v_le is null or v_le > (now() at time zone 'Africa/Dakar')::date + 31 or v_le < date '2020-01-01' then
    raise exception 'depense_invalide';
  end if;
  begin
    if p_id is null then
      insert into public.depenses (le, categorie, libelle, montant, ajoute_par)
      values (v_le, p_valeurs->>'categorie', btrim(coalesce(p_valeurs->>'libelle', '')), v_montant, v_moi)
      returning id into v_id;
    else
      update public.depenses set le = v_le, categorie = p_valeurs->>'categorie',
        libelle = btrim(coalesce(p_valeurs->>'libelle', '')), montant = v_montant
      where id = p_id returning id into v_id;
      if v_id is null then
        raise exception 'depense_introuvable';
      end if;
    end if;
  exception when check_violation or not_null_violation then
    raise exception 'depense_invalide';
  end;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'DÉPENSE', coalesce(nullif(btrim(p_valeurs->>'libelle'), ''), p_valeurs->>'categorie'),
    case when p_id is null then 'Dépense notée : ' else 'Dépense modifiée : ' end || public.montant_fr(v_montant) || ' FCFA.');
  return v_id;
end;
$$;

create function public.admin_supprimer_depense(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_d public.depenses;
begin
  delete from public.depenses where id = p_id returning * into v_d;
  if v_d.id is null then
    raise exception 'depense_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'DÉPENSE', coalesce(nullif(v_d.libelle, ''), v_d.categorie),
    'Dépense de ' || public.montant_fr(v_d.montant) || ' FCFA supprimée.');
end;
$$;

revoke all on function public.admin_depense(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_supprimer_depense(uuid) from public, anon, authenticated;
grant execute on function public.admin_depense(uuid, jsonb) to authenticated;
grant execute on function public.admin_supprimer_depense(uuid) to authenticated;

-- ---------- 4. Lectures enveloppées ----------

-- Administration : rôle, équipe, codes, dépenses ; une secrétaire ne reçoit pas les montants internes.
alter function public.admin_donnees() rename to admin_donnees_base;
revoke all on function public.admin_donnees_base() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_base();
  v_role text := public.mon_role_admin();
begin
  v_r := v_r || jsonb_build_object('role', v_role, 'moi', (select auth.uid()));
  if v_role = 'gerant' then
    return v_r || jsonb_build_object(
      'equipe', coalesce((
        select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'nom', m.nom, 'role', m.role,
          'courriel', u.email, 'ajoute_le', m.ajoute_le) order by m.ajoute_le)
        from public.administrateurs m join auth.users u on u.id = m.user_id), '[]'),
      'codes', coalesce((select jsonb_agg(to_jsonb(c) order by c.cree_le desc) from public.codes_promo c), '[]'),
      'depenses', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.le desc, x.cree_le desc)
        from public.depenses x where x.le > (now() at time zone 'Africa/Dakar')::date - 800), '[]'));
  end if;
  -- Secrétaire : pas de versements, de parts ni de prix d'achat.
  return (v_r - 'versements') || jsonb_build_object(
    'demandes', coalesce((
      select jsonb_agg(e - 'part_prestataire' - 'part_taux' || jsonb_build_object('pieces', coalesce((
        select jsonb_agg(p - 'prix_achat') from jsonb_array_elements(e->'pieces') p), '[]'::jsonb)))
      from jsonb_array_elements(v_r->'demandes') e), '[]'),
    'prestataires', coalesce((
      select jsonb_agg(e - 'gagne' - 'recu' - 'part_pourcent') from jsonb_array_elements(v_r->'prestataires') e), '[]'),
    'pieces', coalesce((
      select jsonb_agg(e - 'prix_achat') from jsonb_array_elements(v_r->'pieces') e), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;

-- Suivi public : remise affichée, reçu au montant réellement payé.
alter function public.consulter_dossier(text) rename to consulter_dossier_base;
revoke all on function public.consulter_dossier_base(text) from public, anon, authenticated;

create function public.consulter_dossier(p_code text) returns jsonb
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

-- Espace client : code de parrainage (créé à la première lecture), avoirs, reçus nets.
alter function public.mon_espace() rename to mon_espace_base;
revoke all on function public.mon_espace_base() from public, anon, authenticated;

create function public.mon_espace() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.mon_espace_base();
  v_uid uuid := (select auth.uid());
  v_p public.profils;
  v_code text;
begin
  select * into v_p from public.profils where user_id = v_uid;
  if v_p.role = 'client' then
    v_code := v_p.code_parrainage;
    while v_code is null loop
      v_code := 'AMI-' || public.suffixe_aleatoire();
      begin
        update public.profils set code_parrainage = v_code where user_id = v_uid;
      exception when unique_violation then
        v_code := null;
      end;
    end loop;
    v_r := v_r || jsonb_build_object('parrainage', jsonb_build_object(
      'code', v_code,
      'filleuls', (select count(*) from public.demandes where parrain_id = v_uid),
      'gagnes', (select count(*) from public.avoirs where compte_id = v_uid),
      'disponible', (select coalesce(sum(montant), 0) from public.avoirs where compte_id = v_uid and utilise_sur is null),
      'en_cours', (select coalesce(sum(d.avoir), 0) from public.demandes d
        where d.compte_id = v_uid and d.avoir > 0 and d.paiement_moyen is null)));
  end if;
  if jsonb_typeof(v_r->'interventions') = 'array' then
    v_r := jsonb_set(v_r, '{interventions}', coalesce((
      select jsonb_agg(case when jsonb_typeof(e->'recu') = 'object' and public.remise_dossier(d) > 0
        then jsonb_set(e, '{recu,montant}', to_jsonb((e->'recu'->>'montant')::integer - public.remise_dossier(d)))
          || jsonb_build_object('remise', public.remise_dossier(d))
        else e end order by o)
      from jsonb_array_elements(v_r->'interventions') with ordinality x(e, o)
      left join public.demandes d on d.code = e->>'code'), '[]'));
  end if;
  if jsonb_typeof(v_r->'commandes') = 'array' then
    v_r := jsonb_set(v_r, '{commandes}', coalesce((
      select jsonb_agg(case when c.remise > 0 and (e->>'complet')::boolean
        then e || jsonb_build_object('remise', c.remise, 'remise_code', c.remise_code)
        else e end order by o)
      from jsonb_array_elements(v_r->'commandes') with ordinality x(e, o)
      left join public.commandes c on c.numero = e->>'numero'), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mon_espace() from public, anon, authenticated;
grant execute on function public.mon_espace() to authenticated;
