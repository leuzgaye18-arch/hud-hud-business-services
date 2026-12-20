-- Contenu du site, catalogue des services, messages des clients et abonnements.
-- À exécuter une seule fois après 0003_administration.sql.
-- Tant que ce fichier n'est pas exécuté, le site garde ses textes d'origine et les messages partent par WhatsApp.

create table public.contenu_site (
  cle text primary key check (cle in
    ('slogan', 'whatsapp', 'telephone', 'courriel', 'adresse', 'promotion', 'bandeau', 'zones')),
  valeur text not null check (char_length(valeur) between 1 and 1000)
);

create table public.services_site (
  id uuid primary key default gen_random_uuid(),
  rang bigint generated always as identity,
  nom text not null unique check (char_length(nom) between 2 and 80),
  wolof text not null default '' check (char_length(wolof) <= 80),
  description text not null default '' check (char_length(description) <= 300),
  tarif integer not null check (tarif between 1 and 100000000),
  delai text not null check (char_length(delai) between 1 and 60),
  garantie text not null check (char_length(garantie) between 1 and 60)
);

-- Mêmes services que src/pages/accueil/contenu.ts.
insert into public.services_site (nom, description, tarif, delai, garantie) values
  ('Réparation informatique', 'Diagnostic complet, remplacement écran, batterie, SSD, carte mère et désoxydation d’ordinateurs portables et de bureau.', 15000, '24h – 48h', '3 mois pièces & main-d’œuvre'),
  ('Réparation de téléphones', 'Remplacement d’écran certifié, connecteur de charge, batterie et récupération de données mobiles.', 10000, '2h – 24h', '3 mois'),
  ('Installation et configuration réseau', 'Câblage RJ45 structuré, Wi-Fi professionnel multi-étages, routeurs, VPN et brassage baie.', 25000, '1 – 2 jours', '6 mois'),
  ('Maintenance informatique', 'Nettoyage interne, optimisation système, sauvegarde sécurisée et protection antivirus PME.', 12000, 'Sous 24h', '1 mois'),
  ('Caméras de surveillance', 'Pose de caméras IP HD vision nocturne, enregistreur NVR et accès sécurisé sur téléphone.', 35000, '1 jour', '12 mois matériel & pose'),
  ('Domotique et sécurité numérique', 'Contrôle d’accès biométrique, alarmes connectées, onduleurs et sécurisation des accès réseau.', 30000, '1 – 3 jours', '12 mois'),
  ('Maintenance préventive TPE', 'Visites planifiées mensuelles, contrôle matériel et assistance prioritaire pour commerces et PME.', 45000, 'Sous 4h', 'Contrat continu');

create table public.messages_clients (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  nom text not null check (char_length(nom) between 2 and 120),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  objet text not null default '' check (char_length(objet) <= 120),
  dossier text not null default '' check (char_length(dossier) <= 40),
  message text not null check (char_length(message) between 5 and 2000),
  reponse text check (char_length(reponse) between 1 and 1000),
  repondu_le timestamptz
);

create index messages_clients_telephone_idx on public.messages_clients (telephone, cree_le);
create index messages_clients_date_idx on public.messages_clients (cree_le);

create table public.abonnements (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  -- Mêmes formules que src/pages/abonnements/Abonnements.tsx.
  formule text not null check (formule in
    ('Essentiel Boutique & TPE', 'Entreprise PME & Réseau', 'Sérénité Multi-Sites')),
  entreprise text not null check (char_length(entreprise) between 2 and 120),
  nom text not null default '' check (char_length(nom) <= 120),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  statut text not null default 'demande' check (statut in ('demande', 'actif', 'resilie'))
);

create index abonnements_telephone_idx on public.abonnements (telephone, cree_le);

-- Personne ne lit ni n'écrit ces tables directement : tout passe par les fonctions ci-dessous.
alter table public.contenu_site enable row level security;
alter table public.services_site enable row level security;
alter table public.messages_clients enable row level security;
alter table public.abonnements enable row level security;
revoke all on public.contenu_site, public.services_site, public.messages_clients, public.abonnements
  from anon, authenticated;

-- ---------- Site public ----------

create function public.contenu_public() returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'contenu', coalesce((select jsonb_object_agg(cle, valeur) from public.contenu_site), '{}'),
    'services', coalesce((select jsonb_agg(to_jsonb(s) - 'rang' order by s.rang) from public.services_site s), '[]')
  );
$$;

create function public.envoyer_message(
  p_nom text, p_telephone text, p_message text, p_objet text default '', p_dossier text default ''
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_telephone text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
begin
  perform pg_advisory_xact_lock(hashtext('msg:' || v_telephone));
  if (select count(*) from public.messages_clients
      where telephone = v_telephone and cree_le > now() - interval '1 day') >= 5
    or (select count(*) from public.messages_clients where cree_le > now() - interval '1 day') >= 300
  then
    raise exception 'trop_de_messages';
  end if;
  insert into public.messages_clients (nom, telephone, objet, dossier, message) values
    (trim(p_nom), v_telephone, trim(coalesce(p_objet, '')), upper(trim(coalesce(p_dossier, ''))), trim(p_message));
end;
$$;

create function public.demander_abonnement(p_formule text, p_entreprise text, p_nom text, p_telephone text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_telephone text := regexp_replace(coalesce(p_telephone, ''), '[^0-9+]', '', 'g');
begin
  perform pg_advisory_xact_lock(hashtext('abo:' || v_telephone));
  if (select count(*) from public.abonnements
      where telephone = v_telephone and cree_le > now() - interval '1 day') >= 3
  then
    raise exception 'trop_d_abonnements';
  end if;
  insert into public.abonnements (formule, entreprise, nom, telephone) values
    (p_formule, trim(p_entreprise), trim(coalesce(p_nom, '')), v_telephone);
end;
$$;

-- ---------- Administration ----------

create function public.admin_site() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return public.contenu_public() || jsonb_build_object(
    'messages', coalesce((select jsonb_agg(to_jsonb(m) order by m.cree_le desc) from public.messages_clients m), '[]'),
    'abonnements', coalesce((select jsonb_agg(to_jsonb(a) order by a.cree_le desc) from public.abonnements a), '[]')
  );
end;
$$;

create function public.admin_publier_contenu(p_contenu jsonb, p_details text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  insert into public.contenu_site (cle, valeur)
  select key, trim(value) from jsonb_each_text(p_contenu)
  on conflict (cle) do update set valeur = excluded.valeur;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'CONTENU MODIFIÉ', 'Site public', left(coalesce(p_details, ''), 800));
end;
$$;

create function public.admin_enregistrer_service(p_id uuid, p_service jsonb) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  s record;
begin
  select * into s from jsonb_to_record(p_service)
    as x(nom text, wolof text, description text, tarif integer, delai text, garantie text);
  if p_id is null then
    insert into public.services_site (nom, wolof, description, tarif, delai, garantie) values
      (trim(s.nom), coalesce(s.wolof, ''), coalesce(s.description, ''), s.tarif, s.delai, s.garantie);
  else
    update public.services_site set
      nom = trim(s.nom), wolof = coalesce(s.wolof, ''), description = coalesce(s.description, ''),
      tarif = s.tarif, delai = s.delai, garantie = s.garantie
    where id = p_id;
    if not found then
      raise exception 'service_introuvable';
    end if;
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, case when p_id is null then 'SERVICE CRÉÉ' else 'SERVICE MODIFIÉ' end, trim(s.nom),
     'Tarif de départ : ' || s.tarif || ' FCFA.');
end;
$$;

create function public.admin_supprimer_service(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_service text;
begin
  delete from public.services_site where id = p_id returning nom into v_service;
  if not found then
    raise exception 'service_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'SERVICE SUPPRIMÉ', v_service, 'Service retiré du catalogue.');
end;
$$;

create function public.admin_repondre_message(p_id uuid, p_reponse text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_client text;
begin
  update public.messages_clients set reponse = trim(p_reponse), repondu_le = now()
  where id = p_id returning nom into v_client;
  if not found then
    raise exception 'message_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'RÉCLAMATION RÉSOLUE', v_client, left(trim(p_reponse), 800));
end;
$$;

create function public.admin_maj_abonnement(p_id uuid, p_statut text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_a public.abonnements;
begin
  update public.abonnements set statut = p_statut where id = p_id returning * into v_a;
  if not found then
    raise exception 'abonnement_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'ABONNEMENT ' || case p_statut when 'actif' then 'ACTIVÉ' when 'resilie' then 'ARRÊTÉ' else 'REMIS EN ATTENTE' end,
     v_a.entreprise, v_a.formule);
end;
$$;

-- Supabase donne par défaut l'exécution à anon : on la retire, puis on ouvre au plus juste.
revoke all on function public.contenu_public, public.envoyer_message, public.demander_abonnement, public.admin_site,
  public.admin_publier_contenu, public.admin_enregistrer_service, public.admin_supprimer_service,
  public.admin_repondre_message, public.admin_maj_abonnement
  from public, anon, authenticated;
grant execute on function public.contenu_public, public.envoyer_message, public.demander_abonnement to anon, authenticated;
grant execute on function public.admin_site, public.admin_publier_contenu, public.admin_enregistrer_service,
  public.admin_supprimer_service, public.admin_repondre_message, public.admin_maj_abonnement to authenticated;
