-- Passeport numérique des équipements : parc du client, historique, documents, QR code.
-- À exécuter une seule fois après 0034_deplacement_entretien_clim.sql.
-- Même principe que le reste : aucune table lue ou écrite directement, tout passe par des fonctions.
--   * client : seulement les équipements de son compte Google ;
--   * technicien : seulement l'équipement d'une mission en cours, sans prix, référence ni document ;
--   * QR code : marque, modèle et état. Jamais de nom, numéro, lieu, prix, numéro de série ou document.

-- ---------- Tables ----------

create table public.equipements (
  id uuid primary key default gen_random_uuid(),
  -- Contenu du QR code : impossible à deviner, sans rapport avec l'identifiant interne.
  jeton text not null unique default replace(gen_random_uuid()::text, '-', ''),
  compte_id uuid references auth.users (id) on delete set null,
  nom text not null check (char_length(nom) between 2 and 120),
  categorie text not null check (categorie in
    ('informatique', 'telephone', 'reseau', 'securite', 'domotique', 'energie', 'climatisation', 'electromenager', 'autre')),
  marque text not null default '' check (char_length(marque) <= 80),
  modele text not null default '' check (char_length(modele) <= 120),
  numero_serie text not null default '' check (char_length(numero_serie) <= 80),
  photo text check (photo is null or char_length(photo) <= 200),
  origine text not null default 'ailleurs' check (origine in ('hudhud', 'ailleurs')),
  fournisseur text not null default '' check (char_length(fournisseur) <= 120),
  acquis_le date,
  prix_achat integer check (prix_achat is null or prix_achat >= 0),
  reference_achat text not null default '' check (char_length(reference_achat) <= 80),
  ligne_id uuid references public.lignes_commande (id) on delete set null,
  unite smallint,
  site text not null default '' check (char_length(site) <= 80),
  emplacement text not null default '' check (char_length(emplacement) <= 160),
  installe_le date,
  technicien text not null default '' check (char_length(technicien) <= 120),
  configuration text not null default '' check (char_length(configuration) <= 1000),
  accessoires text not null default '' check (char_length(accessoires) <= 500),
  garantie_debut date,
  garantie_fin date,
  garantie_conditions text not null default '' check (char_length(garantie_conditions) <= 1000),
  -- Qui a saisi la garantie : une garantie saisie par le client n'engage pas Hud Hud.
  garantie_source text not null default 'client' check (garantie_source in ('client', 'hudhud')),
  statut text not null default 'actif' check (statut in ('actif', 'a_controler', 'en_reparation', 'hors_service', 'archive')),
  prochaine_maintenance date,
  abonnement_id uuid references public.abonnements (id) on delete set null,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  check (garantie_fin is null or garantie_debut is null or garantie_fin >= garantie_debut)
);

create index equipements_compte_idx on public.equipements (compte_id) where compte_id is not null;
-- Un même numéro de série ne s'enregistre pas deux fois dans le même compte.
create unique index equipements_serie_idx on public.equipements (compte_id, lower(numero_serie))
  where numero_serie <> '' and compte_id is not null;
create unique index equipements_ligne_idx on public.equipements (ligne_id, unite) where ligne_id is not null;

alter table public.demandes add column equipement_id uuid references public.equipements (id) on delete set null;
create index demandes_equipement_idx on public.demandes (equipement_id) where equipement_id is not null;

create table public.equipement_operations (
  id uuid primary key default gen_random_uuid(),
  equipement_id uuid not null references public.equipements (id) on delete cascade,
  type text not null check (type in
    ('installation', 'entretien', 'diagnostic', 'reparation', 'pieces', 'configuration', 'intervention', 'incident')),
  statut text not null check (statut in ('prevue', 'en_cours', 'terminee', 'annulee')),
  le date not null,
  description text not null default '' check (char_length(description) <= 1500),
  technicien text not null default '' check (char_length(technicien) <= 120),
  demande_id uuid unique references public.demandes (id) on delete cascade,
  cree_le timestamptz not null default now()
);
create index equipement_operations_idx on public.equipement_operations (equipement_id, le desc);

create table public.equipement_documents (
  id uuid primary key default gen_random_uuid(),
  equipement_id uuid not null references public.equipements (id) on delete cascade,
  type text not null check (type in
    ('facture', 'devis', 'garantie', 'rapport', 'notice', 'photo_avant', 'photo_apres', 'configuration')),
  nom text not null check (char_length(nom) between 1 and 160),
  chemin text not null unique,
  source text not null check (source in ('client', 'hudhud')),
  cree_le timestamptz not null default now()
);
create index equipement_documents_idx on public.equipement_documents (equipement_id);

-- Trace des modifications importantes.
create table public.equipement_journal (
  id uuid primary key default gen_random_uuid(),
  equipement_id uuid not null references public.equipements (id) on delete cascade,
  auteur uuid,
  changements jsonb not null,
  le timestamptz not null default now()
);

alter table public.equipements enable row level security;
alter table public.equipement_operations enable row level security;
alter table public.equipement_documents enable row level security;
alter table public.equipement_journal enable row level security;
revoke all on public.equipements, public.equipement_operations, public.equipement_documents, public.equipement_journal
  from anon, authenticated;

create function public.equipement_tracer() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_champ text;
  v_avant jsonb := to_jsonb(old);
  v_apres jsonb := to_jsonb(new);
  v_diff jsonb := '{}';
begin
  foreach v_champ in array array['compte_id', 'numero_serie', 'statut', 'garantie_debut', 'garantie_fin',
    'garantie_source', 'prix_achat', 'abonnement_id'] loop
    if v_avant->v_champ is distinct from v_apres->v_champ then
      v_diff := v_diff || jsonb_build_object(v_champ, jsonb_build_array(v_avant->v_champ, v_apres->v_champ));
    end if;
  end loop;
  if v_diff <> '{}' then
    insert into public.equipement_journal (equipement_id, auteur, changements)
    values (new.id, (select auth.uid()), v_diff);
  end if;
  new.maj_le := now();
  return new;
end;
$$;
create trigger equipements_tracer before update on public.equipements
  for each row execute function public.equipement_tracer();

-- ---------- Une intervention liée alimente l'historique de l'équipement ----------

create function public.equipement_suivre_demande() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_service text;
  v_appareil text;
  v_type text;
  v_statut text;
  v_le date;
  v_texte text;
begin
  if new.equipement_id is null then
    delete from public.equipement_operations where demande_id = new.id;
    return null;
  end if;
  select service, nom into v_service, v_appareil from public.appareils where id = new.appareil_id;
  v_type := case
    when v_service ~* '(entretien|nettoyage|maintenance)' then 'entretien'
    when v_service ~* 'installation' then 'installation'
    else 'reparation' end;
  v_statut := case new.statut
    when 'terminee' then 'terminee' when 'annulee' then 'annulee'
    when 'diagnostic' then 'en_cours' when 'en_cours' then 'en_cours' when 'suspendue' then 'en_cours'
    else 'prevue' end;
  v_le := (coalesce(case when new.statut = 'terminee' then new.rapport_le end, new.rdv_le, new.creee_le)
    at time zone 'Africa/Dakar')::date;
  v_texte := left(concat_ws(' · ', 'Dossier ' || new.code, v_appareil,
    nullif(new.rapport->>'travaux', ''), 'Matériel : ' || nullif(new.rapport->>'materiel', '')), 1500);

  insert into public.equipement_operations as o (equipement_id, type, statut, le, description, technicien, demande_id)
  values (new.equipement_id, v_type, v_statut, v_le, v_texte,
    coalesce((select nom from public.candidatures_prestataires where id = new.prestataire_id), ''), new.id)
  on conflict (demande_id) do update
    set equipement_id = excluded.equipement_id, type = excluded.type, statut = excluded.statut,
        le = excluded.le, description = excluded.description, technicien = excluded.technicien;

  if v_statut = 'en_cours' then
    update public.equipements set statut = 'en_reparation'
    where id = new.equipement_id and statut in ('actif', 'a_controler', 'hors_service');
  elsif v_statut in ('terminee', 'annulee') then
    update public.equipements set statut = 'actif' where id = new.equipement_id and statut = 'en_reparation';
  end if;
  -- Même délai que le carnet et le rappel de l'équipe : entretien conseillé six mois après.
  if v_statut = 'terminee' and (tg_op = 'INSERT' or old.statut is distinct from 'terminee' or old.equipement_id is distinct from new.equipement_id) then
    update public.equipements set prochaine_maintenance = (v_le + interval '6 months')::date
    where id = new.equipement_id and (prochaine_maintenance is null or prochaine_maintenance < (v_le + interval '6 months')::date);
  end if;
  return null;
end;
$$;
create trigger demandes_suivre_equipement
  after update of equipement_id, statut, rapport, rdv_le, prestataire_id on public.demandes
  for each row
  -- Les dossiers sans équipement, presque tous, n'appellent pas la fonction.
  when (new.equipement_id is not null or old.equipement_id is not null)
  execute function public.equipement_suivre_demande();

-- ---------- Droits ----------

create function public.equipement_a_moi(p_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.equipements where id = p_id and compte_id = (select auth.uid()));
$$;

-- Le technicien n'a accès que pendant une mission ouverte sur cet équipement.
create function public.equipement_de_ma_mission(p_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.demandes d
    join public.profils p on p.prestataire_id = d.prestataire_id
    join public.candidatures_prestataires c on c.id = p.prestataire_id and c.statut = 'acceptee'
    where d.equipement_id = p_id and p.user_id = (select auth.uid())
      and d.statut in ('affectee', 'diagnostic', 'en_cours', 'suspendue'));
$$;

-- Fiche complète, ou sa version technique (sans rien de commercial) pour un technicien.
create function public.equipement_json(e public.equipements, p_technique boolean) returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select case when p_technique then
    to_jsonb(e) - array['jeton', 'compte_id', 'prix_achat', 'reference_achat', 'fournisseur', 'ligne_id', 'unite',
      'abonnement_id', 'photo', 'garantie_conditions']
  else to_jsonb(e) - array['ligne_id', 'unite'] end
  || jsonb_build_object(
    'operations', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'type', o.type, 'statut', o.statut, 'le', o.le,
        'description', o.description, 'technicien', o.technicien,
        'code', (select code from public.demandes where id = o.demande_id)) order by o.le desc, o.cree_le desc)
      from public.equipement_operations o where o.equipement_id = e.id), '[]'),
    'documents', case when p_technique then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.type, 'nom', d.nom, 'chemin', d.chemin,
        'source', d.source, 'cree_le', d.cree_le) order by d.cree_le desc)
      from public.equipement_documents d where d.equipement_id = e.id), '[]') end,
    'contrat', case when p_technique then null else (
      select jsonb_build_object('formule', a.formule, 'statut', a.statut)
      from public.abonnements a where a.id = e.abonnement_id) end);
$$;

-- Champs communs à la saisie du client et de l'équipe.
create function public.equipement_champs(v public.equipements, p jsonb) returns public.equipements
language plpgsql stable
set search_path = ''
as $$
begin
  if p ? 'nom' then v.nom := btrim(coalesce(p->>'nom', '')); end if;
  if p ? 'categorie' then v.categorie := p->>'categorie'; end if;
  if p ? 'marque' then v.marque := btrim(coalesce(p->>'marque', '')); end if;
  if p ? 'modele' then v.modele := btrim(coalesce(p->>'modele', '')); end if;
  if p ? 'numero_serie' then v.numero_serie := upper(btrim(coalesce(p->>'numero_serie', ''))); end if;
  if p ? 'acquis_le' then v.acquis_le := nullif(p->>'acquis_le', '')::date; end if;
  if p ? 'site' then v.site := btrim(coalesce(p->>'site', '')); end if;
  if p ? 'emplacement' then v.emplacement := btrim(coalesce(p->>'emplacement', '')); end if;
  if p ? 'installe_le' then v.installe_le := nullif(p->>'installe_le', '')::date; end if;
  if p ? 'configuration' then v.configuration := btrim(coalesce(p->>'configuration', '')); end if;
  if p ? 'accessoires' then v.accessoires := btrim(coalesce(p->>'accessoires', '')); end if;
  return v;
end;
$$;

create function public.equipement_ecrire(v public.equipements) returns uuid
language plpgsql security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(v.nom, '')) < 2 then
    raise exception 'nom_requis';
  end if;
  insert into public.equipements select (v).*
  on conflict (id) do update set
    (compte_id, nom, categorie, marque, modele, numero_serie, photo, origine, fournisseur, acquis_le, prix_achat,
     reference_achat, site, emplacement, installe_le, technicien, configuration, accessoires, garantie_debut,
     garantie_fin, garantie_conditions, garantie_source, statut, prochaine_maintenance, abonnement_id)
    = (excluded.compte_id, excluded.nom, excluded.categorie, excluded.marque, excluded.modele, excluded.numero_serie,
     excluded.photo, excluded.origine, excluded.fournisseur, excluded.acquis_le, excluded.prix_achat,
     excluded.reference_achat, excluded.site, excluded.emplacement, excluded.installe_le, excluded.technicien,
     excluded.configuration, excluded.accessoires, excluded.garantie_debut, excluded.garantie_fin,
     excluded.garantie_conditions, excluded.garantie_source, excluded.statut, excluded.prochaine_maintenance,
     excluded.abonnement_id);
  return v.id;
exception
  when unique_violation then
    raise exception 'serie_en_double';
  when check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow then
    raise exception 'saisie_invalide';
end;
$$;

create function public.equipement_neuf() returns public.equipements
language plpgsql volatile
set search_path = ''
as $$
declare
  v public.equipements;
begin
  v.id := gen_random_uuid();
  v.jeton := replace(gen_random_uuid()::text, '-', '');
  v.categorie := 'autre';
  v.marque := ''; v.modele := ''; v.numero_serie := ''; v.origine := 'ailleurs'; v.fournisseur := '';
  v.reference_achat := ''; v.site := ''; v.emplacement := ''; v.technicien := ''; v.configuration := '';
  v.accessoires := ''; v.garantie_conditions := ''; v.garantie_source := 'client'; v.statut := 'actif';
  v.cree_le := now(); v.maj_le := now();
  return v;
end;
$$;

-- ---------- Client ----------

create function public.mes_equipements() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  return jsonb_build_object(
    'equipements', coalesce((
      select jsonb_agg(public.equipement_json(e, false) order by e.cree_le desc)
      from public.equipements e where e.compte_id = v_uid), '[]'),
    -- Matériels livrés, commandés avec ce compte, pas encore dans le parc : proposés, jamais ajoutés d'office.
    'propositions', coalesce((
      select jsonb_agg(jsonb_build_object('ligne', l.id, 'unite', n, 'nom', l.nom_produit, 'commande', c.numero,
        'le', c.creee_le) order by c.creee_le desc, l.nom_produit, n)
      from public.commandes c
      join public.lignes_commande l on l.commande_id = c.id
      cross join lateral generate_series(1, least(l.quantite, 20)) n
      where c.compte_id = v_uid and c.statut = 'livree'
        and not exists (select 1 from public.equipements e where e.ligne_id = l.id and e.unite = n)), '[]'),
    'contrats', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'formule', a.formule) order by a.cree_le desc)
      from public.abonnements a where a.compte_id = v_uid and a.statut = 'actif'), '[]'));
end;
$$;

create function public.enregistrer_equipement(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v public.equipements;
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  if p_id is null then
    if (select count(*) from public.equipements where compte_id = v_uid) >= 500 then
      raise exception 'trop_d_equipements';
    end if;
    v := public.equipement_neuf();
    v.compte_id := v_uid;
  else
    select * into v from public.equipements where id = p_id and compte_id = v_uid for update;
    if not found then
      raise exception 'equipement_introuvable';
    end if;
  end if;

  begin
    v := public.equipement_champs(v, p_valeurs);
    -- Ce qu'Hud Hud a établi (vente, garantie) ne se modifie pas côté client.
    if v.origine = 'ailleurs' then
      if p_valeurs ? 'fournisseur' then v.fournisseur := btrim(coalesce(p_valeurs->>'fournisseur', '')); end if;
      if p_valeurs ? 'prix_achat' then v.prix_achat := nullif(p_valeurs->>'prix_achat', '')::integer; end if;
      if p_valeurs ? 'reference_achat' then v.reference_achat := btrim(coalesce(p_valeurs->>'reference_achat', '')); end if;
    end if;
    if v.garantie_source = 'client' then
      if p_valeurs ? 'garantie_debut' then v.garantie_debut := nullif(p_valeurs->>'garantie_debut', '')::date; end if;
      if p_valeurs ? 'garantie_fin' then v.garantie_fin := nullif(p_valeurs->>'garantie_fin', '')::date; end if;
      if p_valeurs ? 'garantie_conditions' then v.garantie_conditions := btrim(coalesce(p_valeurs->>'garantie_conditions', '')); end if;
    end if;
  exception when others then
    raise exception 'saisie_invalide';
  end;

  if p_valeurs ? 'statut' and p_valeurs->>'statut' <> v.statut then
    if p_valeurs->>'statut' not in ('actif', 'a_controler', 'hors_service', 'archive') then
      raise exception 'statut_reserve';
    end if;
    v.statut := p_valeurs->>'statut';
  end if;
  if p_valeurs ? 'abonnement_id' then
    v.abonnement_id := nullif(p_valeurs->>'abonnement_id', '')::uuid;
    if v.abonnement_id is not null and not exists (
      select 1 from public.abonnements where id = v.abonnement_id and compte_id = v_uid and statut = 'actif') then
      raise exception 'contrat_introuvable';
    end if;
  end if;
  return public.equipement_ecrire(v);
end;
$$;

create function public.enregistrer_achat(p_ligne uuid, p_unite integer) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v public.equipements;
  v_nom text;
  v_prix integer;
  v_quantite integer;
  v_facture text;
  v_le date;
begin
  select l.nom_produit, l.prix_unitaire, l.quantite, c.facture, (c.creee_le at time zone 'Africa/Dakar')::date
  into v_nom, v_prix, v_quantite, v_facture, v_le
  from public.lignes_commande l join public.commandes c on c.id = l.commande_id
  where l.id = p_ligne and c.compte_id = v_uid and c.statut = 'livree';
  if not found or p_unite is null or p_unite < 1 or p_unite > least(v_quantite, 20) then
    raise exception 'achat_introuvable';
  end if;
  v := public.equipement_neuf();
  v.compte_id := v_uid;
  v.nom := left(v_nom, 120);
  v.origine := 'hudhud';
  v.fournisseur := 'Hud Hud Business Services';
  v.acquis_le := v_le;
  v.prix_achat := v_prix;
  v.reference_achat := v_facture;
  v.ligne_id := p_ligne;
  v.unite := p_unite;
  -- La garantie n'est pas déduite de la commande : l'équipe la saisit.
  return public.equipement_ecrire(v);
end;
$$;

-- Rattache une de mes demandes à un de mes équipements (panne signalée depuis le passeport, ou ancien dossier).
create function public.lier_demande_equipement(p_code text, p_equipement uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.equipement_a_moi(p_equipement) then
    raise exception 'equipement_introuvable';
  end if;
  update public.demandes set equipement_id = p_equipement
  where code = p_code and compte_id = (select auth.uid()) and equipement_id is null;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
end;
$$;

-- ---------- Technicien ----------

create function public.equipement_mission(p_code text) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v public.equipements;
begin
  perform public.mon_prestataire();
  select equipement_id into v_id from public.demandes where code = p_code;
  if v_id is null or not public.equipement_de_ma_mission(v_id)
    or not exists (select 1 from public.demandes d join public.profils p on p.prestataire_id = d.prestataire_id
      where d.code = p_code and p.user_id = (select auth.uid())) then
    return null;
  end if;
  select * into v from public.equipements where id = v_id;
  return public.equipement_json(v, true);
end;
$$;

-- ---------- QR code ----------

create function public.fiche_equipement(p_jeton text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'categorie', e.categorie,
    'marque', e.marque,
    'modele', e.modele,
    'statut', e.statut,
    'garantie_hudhud', e.garantie_source = 'hudhud' and e.garantie_fin >= (now() at time zone 'Africa/Dakar')::date,
    'derniere_intervention', (
      select to_char(max(o.le), 'YYYY-MM') from public.equipement_operations o
      where o.equipement_id = e.id and o.statut = 'terminee'))
  from public.equipements e
  where e.jeton = p_jeton and e.statut <> 'archive';
$$;

-- ---------- Documents et photos (espace privé) ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('equipements', 'equipements', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf']);

-- Chemin : « identifiant de l'équipement / nom aléatoire ».
create function public.acces_fichier_equipement(p_chemin text) returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_chemin !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|pdf)$' then
    return false;
  end if;
  v_id := split_part(p_chemin, '/', 1)::uuid;
  return public.equipement_a_moi(v_id) or public.est_administrateur();
end;
$$;

create policy "Dépôt des fichiers d'équipement"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'equipements' and (select public.acces_fichier_equipement(name)));
create policy "Lecture des fichiers d'équipement"
  on storage.objects for select to authenticated
  using (bucket_id = 'equipements' and (select public.acces_fichier_equipement(name)));

-- Enregistre un fichier déjà déposé ; sans type, c'est la photo de l'équipement.
create function public.ajouter_document_equipement(p_equipement uuid, p_chemin text, p_type text, p_nom text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin boolean := public.est_administrateur();
begin
  if not (v_admin or public.equipement_a_moi(p_equipement)) then
    raise exception 'equipement_introuvable';
  end if;
  if split_part(p_chemin, '/', 1) <> p_equipement::text
    or not exists (select 1 from storage.objects where bucket_id = 'equipements' and name = p_chemin) then
    raise exception 'fichier_absent';
  end if;
  if coalesce(p_type, '') = '' then
    update public.equipements set photo = p_chemin where id = p_equipement;
    return;
  end if;
  if (select count(*) from public.equipement_documents where equipement_id = p_equipement) >= 50 then
    raise exception 'trop_de_documents';
  end if;
  begin
    insert into public.equipement_documents (equipement_id, type, nom, chemin, source)
    values (p_equipement, p_type, left(btrim(p_nom), 160), p_chemin, case when v_admin then 'hudhud' else 'client' end);
  exception when check_violation or unique_violation then
    raise exception 'saisie_invalide';
  end;
end;
$$;

-- ---------- Administration ----------

create function public.admin_equipements() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(public.equipement_json(e, false) || jsonb_build_object(
      'client', (select jsonb_build_object('nom', p.nom, 'telephone', p.telephone) from public.profils p where p.user_id = e.compte_id))
      order by e.cree_le desc)
    from public.equipements e), '[]');
end;
$$;

create function public.admin_enregistrer_equipement(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v public.equipements;
  v_avant public.equipements;
  v_id uuid;
begin
  if p_id is null then
    v := public.equipement_neuf();
  else
    select * into v from public.equipements where id = p_id for update;
    if not found then
      raise exception 'equipement_introuvable';
    end if;
  end if;
  v_avant := v;
  begin
    v := public.equipement_champs(v, p_valeurs);
    if p_valeurs ? 'compte_id' then v.compte_id := nullif(p_valeurs->>'compte_id', '')::uuid; end if;
    if p_valeurs ? 'origine' then v.origine := p_valeurs->>'origine'; end if;
    if p_valeurs ? 'fournisseur' then v.fournisseur := btrim(coalesce(p_valeurs->>'fournisseur', '')); end if;
    if p_valeurs ? 'prix_achat' then v.prix_achat := nullif(p_valeurs->>'prix_achat', '')::integer; end if;
    if p_valeurs ? 'reference_achat' then v.reference_achat := btrim(coalesce(p_valeurs->>'reference_achat', '')); end if;
    if p_valeurs ? 'technicien' then v.technicien := btrim(coalesce(p_valeurs->>'technicien', '')); end if;
    if p_valeurs ? 'statut' then v.statut := p_valeurs->>'statut'; end if;
    if p_valeurs ? 'garantie_debut' then v.garantie_debut := nullif(p_valeurs->>'garantie_debut', '')::date; end if;
    if p_valeurs ? 'garantie_fin' then v.garantie_fin := nullif(p_valeurs->>'garantie_fin', '')::date; end if;
    if p_valeurs ? 'garantie_conditions' then v.garantie_conditions := btrim(coalesce(p_valeurs->>'garantie_conditions', '')); end if;
    if p_valeurs ? 'prochaine_maintenance' then v.prochaine_maintenance := nullif(p_valeurs->>'prochaine_maintenance', '')::date; end if;
  exception when others then
    raise exception 'saisie_invalide';
  end;
  -- Un passeport ne change pas de propriétaire : les factures et documents suivraient. En créer un nouveau.
  if v_avant.compte_id is not null and v.compte_id is distinct from v_avant.compte_id then
    raise exception 'transfert_interdit';
  end if;
  -- Une garantie saisie ou changée par l'équipe devient une garantie Hud Hud.
  if (v.garantie_debut, v.garantie_fin, v.garantie_conditions) is distinct from
     (v_avant.garantie_debut, v_avant.garantie_fin, v_avant.garantie_conditions) then
    v.garantie_source := 'hudhud';
  end if;
  v_id := public.equipement_ecrire(v);
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ÉQUIPEMENT', left(v.nom, 120), case when p_id is null then 'Passeport créé.' else 'Passeport modifié.' end);
  return v_id;
end;
$$;

create function public.admin_operation_equipement(p_equipement uuid, p_valeurs jsonb) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  begin
    insert into public.equipement_operations (equipement_id, type, statut, le, description, technicien)
    values (p_equipement, p_valeurs->>'type', p_valeurs->>'statut', (p_valeurs->>'le')::date,
      btrim(coalesce(p_valeurs->>'description', '')), btrim(coalesce(p_valeurs->>'technicien', '')));
  exception when others then
    raise exception 'saisie_invalide';
  end;
  if p_valeurs->>'type' = 'installation' and p_valeurs->>'statut' = 'terminee' then
    update public.equipements set installe_le = coalesce(installe_le, (p_valeurs->>'le')::date) where id = p_equipement;
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ÉQUIPEMENT', coalesce((select left(nom, 120) from public.equipements where id = p_equipement), '?'),
    'Opération ajoutée à l’historique.');
end;
$$;

create function public.admin_lier_demande_equipement(p_code text, p_equipement uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  if not exists (select 1 from public.equipements where id = p_equipement) then
    raise exception 'equipement_introuvable';
  end if;
  update public.demandes set equipement_id = p_equipement where code = upper(btrim(p_code));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ÉQUIPEMENT', upper(btrim(p_code)), 'Dossier rattaché à un passeport.');
end;
$$;

-- ---------- Exécution ----------

revoke all on function public.equipement_tracer(), public.equipement_suivre_demande(), public.equipement_a_moi(uuid),
  public.equipement_de_ma_mission(uuid), public.equipement_json(public.equipements, boolean),
  public.equipement_champs(public.equipements, jsonb), public.equipement_ecrire(public.equipements),
  public.equipement_neuf(), public.mes_equipements(), public.enregistrer_equipement(uuid, jsonb),
  public.enregistrer_achat(uuid, integer), public.lier_demande_equipement(text, uuid), public.equipement_mission(text),
  public.fiche_equipement(text), public.acces_fichier_equipement(text),
  public.ajouter_document_equipement(uuid, text, text, text), public.admin_equipements(),
  public.admin_enregistrer_equipement(uuid, jsonb), public.admin_operation_equipement(uuid, jsonb),
  public.admin_lier_demande_equipement(text, uuid)
  from public, anon, authenticated;

grant execute on function public.mes_equipements(), public.enregistrer_equipement(uuid, jsonb),
  public.enregistrer_achat(uuid, integer), public.lier_demande_equipement(text, uuid), public.equipement_mission(text),
  public.acces_fichier_equipement(text), public.ajouter_document_equipement(uuid, text, text, text),
  public.admin_equipements(), public.admin_enregistrer_equipement(uuid, jsonb),
  public.admin_operation_equipement(uuid, jsonb), public.admin_lier_demande_equipement(text, uuid)
  to authenticated;

grant execute on function public.fiche_equipement(text) to anon, authenticated;
