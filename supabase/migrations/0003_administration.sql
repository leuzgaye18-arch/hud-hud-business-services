-- Administration : comptes autorisés, lecture des données et décisions.
-- À exécuter une seule fois après 0002_plateforme.sql.
-- Un compte Supabase ne suffit pas : il faut aussi être dans la table administrateurs,
-- que seul le propriétaire du projet peut remplir.

create table public.administrateurs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 2 and 80),
  ajoute_le timestamptz not null default now()
);

create table public.journal_admin (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  acteur text not null,
  action text not null,
  cible text not null,
  details text not null default '' check (char_length(details) <= 800)
);

create index journal_admin_cible_idx on public.journal_admin (cible, id);

alter table public.administrateurs enable row level security;
alter table public.journal_admin enable row level security;
revoke all on public.administrateurs, public.journal_admin from anon, authenticated;

alter table public.demandes
  add column prestataire_id uuid references public.candidatures_prestataires (id),
  add column instructions text not null default '' check (char_length(instructions) <= 500),
  add column publication_bloquee boolean not null default false,
  add column restitue boolean not null default false,
  drop constraint demandes_statut_check,
  add constraint demandes_statut_check check (statut in
    ('recue', 'attente', 'sollicite', 'affectee', 'diagnostic', 'en_cours', 'suspendue', 'terminee', 'annulee'));

create index demandes_prestataire_idx on public.demandes (prestataire_id);

alter table public.candidatures_prestataires
  drop constraint candidatures_prestataires_statut_check,
  add constraint candidatures_prestataires_statut_check check (statut in
    ('recue', 'en_etude', 'acceptee', 'refusee', 'suspendue'));

alter table public.commandes
  add column relance_le timestamptz,
  alter column statut set default 'a_preparer',
  drop constraint commandes_statut_check,
  add constraint commandes_statut_check check (statut in
    ('a_preparer', 'preparation', 'prete', 'livraison', 'livree', 'annulee'));

create index lignes_commande_commande_idx on public.lignes_commande (commande_id);

-- ---------- Droits ----------

create function public.est_administrateur() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.administrateurs where user_id = (select auth.uid()));
$$;

-- Rend le nom de l'administrateur, ou arrête tout.
create function public.exiger_administrateur() returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_nom text;
begin
  select nom into v_nom from public.administrateurs where user_id = (select auth.uid());
  if v_nom is null then
    raise exception 'acces_refuse';
  end if;
  return v_nom;
end;
$$;

create policy "Lecture des photos par les administrateurs"
  on storage.objects for select to authenticated
  using (bucket_id = 'photos-demandes' and (select public.est_administrateur()));

-- ---------- Lecture ----------

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  return jsonb_build_object(
    'nom', v_nom,
    'demandes', coalesce((
      select jsonb_agg(to_jsonb(d) - 'id' - 'appareil_id' || jsonb_build_object(
        'appareil', a.nom, 'service', a.service, 'note', v.note, 'commentaire', v.commentaire
      ) order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id), '[]'),
    'commandes', coalesce((
      select jsonb_agg(to_jsonb(c) - 'id' || jsonb_build_object('lignes', (
        select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'quantite', l.quantite))
        from public.lignes_commande l where l.commande_id = c.id)
      ) order by c.creee_le desc)
      from public.commandes c), '[]'),
    'prestataires', coalesce((
      select jsonb_agg(to_jsonb(p) || (
        select jsonb_build_object(
          'terminees', count(*), 'volume', coalesce(sum(d.montant_confirme), 0), 'note', round(avg(v.note), 1))
        from public.demandes d
        left join public.avis_demandes v on v.demande_id = d.id
        where d.prestataire_id = p.id and d.statut = 'terminee'
      ) order by p.creee_le desc)
      from public.candidatures_prestataires p), '[]'),
    'journal', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.id desc) from public.journal_admin j), '[]')
  );
end;
$$;

-- ---------- Décisions ----------

create function public.admin_maj_demande(p_code text, p_changement jsonb, p_texte text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_avant public.demandes;
  v_apres public.demandes;
  v_etape integer;
  v_message text;
begin
  select * into v_avant from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;

  update public.demandes set
    statut = coalesce(p_changement->>'statut', statut),
    montant_confirme = case when p_changement ? 'montant' then (p_changement->>'montant')::integer else montant_confirme end,
    prestataire_id = case when p_changement ? 'prestataire' then (p_changement->>'prestataire')::uuid else prestataire_id end,
    instructions = coalesce(p_changement->>'instructions', instructions),
    publication_bloquee = coalesce((p_changement->>'publication_bloquee')::boolean, publication_bloquee),
    restitue = coalesce((p_changement->>'restitue')::boolean, restitue)
  where id = v_avant.id
  returning * into v_apres;

  if v_apres.prestataire_id is distinct from v_avant.prestataire_id
    and v_apres.prestataire_id is not null
    and not exists (
      select 1 from public.candidatures_prestataires
      where id = v_apres.prestataire_id and statut = 'acceptee')
  then
    raise exception 'prestataire_non_valide';
  end if;

  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'MISE À JOUR INTERVENTION', v_avant.code, coalesce(p_texte, ''));

  -- Ce que le client lit dans son suivi. Les notes internes n'y vont jamais.
  if v_apres.montant_confirme is distinct from v_avant.montant_confirme and v_apres.montant_confirme is not null then
    insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values
      (v_avant.id, 2, 'Tarif confirmé : ' || replace(to_char(v_apres.montant_confirme, 'FM999,999,999'), ',', ' ') || ' FCFA.', clock_timestamp());
  end if;

  if v_apres.statut <> v_avant.statut then
    select e, m into v_etape, v_message from (values
      ('affectee', 2, 'Un technicien Hud Hud est affecté à votre dossier.'),
      ('diagnostic', 2, 'Le diagnostic de votre appareil est en cours.'),
      ('en_cours', 3, 'L’intervention est en cours.'),
      ('suspendue', 2, 'L’intervention est suspendue. Notre équipe vous contacte.'),
      ('terminee', 4, 'Intervention terminée et contrôlée par Hud Hud.'),
      ('annulee', 1, 'La demande est annulée.')
    ) t (s, e, m) where s = v_apres.statut;
    if found then
      insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values (v_avant.id, v_etape, v_message, clock_timestamp());
    end if;
  end if;
end;
$$;

create function public.admin_maj_commande(p_numero text, p_statut text default null, p_relance boolean default false)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_c public.commandes;
begin
  select * into v_c from public.commandes where numero = p_numero for update;
  if not found then
    raise exception 'commande_introuvable';
  end if;
  -- Le stock d'une commande annulée est déjà rendu : elle ne peut plus changer.
  if v_c.statut = 'annulee' then
    raise exception 'commande_annulee';
  end if;

  if p_statut is not null and p_statut <> v_c.statut then
    update public.commandes set statut = p_statut where id = v_c.id;
    if p_statut = 'annulee' then
      update public.produits p set stock = p.stock + l.quantite
      from (select produit_id, sum(quantite)::integer as quantite
            from public.lignes_commande where commande_id = v_c.id group by produit_id) l
      where p.id = l.produit_id;
    end if;
    insert into public.journal_admin (acteur, action, cible, details) values
      (v_nom, 'MISE À JOUR COMMANDE', v_c.numero, 'Nouveau statut : ' || replace(p_statut, '_', ' ') || '.');
  end if;

  if p_relance then
    update public.commandes set relance_le = now() where id = v_c.id;
    insert into public.journal_admin (acteur, action, cible, details) values
      (v_nom, 'RELANCE PAIEMENT', v_c.facture, 'Rappel préparé sur WhatsApp.');
  end if;
end;
$$;

create function public.admin_decider_prestataire(p_id uuid, p_statut text, p_motif text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_prestataire text;
begin
  update public.candidatures_prestataires set statut = p_statut where id = p_id returning nom into v_prestataire;
  if not found then
    raise exception 'prestataire_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'DÉCISION PRESTATAIRE', v_prestataire,
     'Nouveau statut : ' || replace(p_statut, '_', ' ') || '.' ||
     case when coalesce(p_motif, '') = '' then '' else ' Motif : ' || p_motif end);
end;
$$;

-- Supabase donne par défaut l'exécution à anon : on la retire explicitement.
revoke all on function public.est_administrateur, public.exiger_administrateur, public.admin_donnees,
  public.admin_maj_demande, public.admin_maj_commande, public.admin_decider_prestataire
  from public, anon, authenticated;
grant execute on function public.est_administrateur, public.admin_donnees, public.admin_maj_demande,
  public.admin_maj_commande, public.admin_decider_prestataire to authenticated;

-- ---------- Suivi client ----------

-- Comme dans 0002, avec la réception toujours en tête du journal et les dossiers bloqués masqués.
create or replace function public.consulter_dossier(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_a public.appareils;
  v_events jsonb;
  v_note smallint;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    return null;
  end if;

  select * into v_a from public.appareils where id = v_d.appareil_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', to_char(e.cree_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
    'etape', e.etape,
    'texte', e.texte
  ) order by e.cree_le), '[]')
  into v_events
  from public.suivi_evenements e
  where e.demande_id = v_d.id;

  select note into v_note from public.avis_demandes where demande_id = v_d.id;

  return jsonb_build_object(
    'code', v_d.code,
    'statut', v_d.statut,
    'zone', v_d.zone,
    'creneau', coalesce(v_d.creneau, 'Créneau à confirmer'),
    'service', v_a.service,
    'appareil', v_a.nom,
    'estimation_min', v_d.estimation_min,
    'estimation_max', v_d.estimation_max,
    'montant_confirme', v_d.montant_confirme,
    'creee_le', v_d.creee_le,
    'journal', jsonb_build_array(jsonb_build_object(
      'date', to_char(v_d.creee_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
      'etape', 1,
      'texte', 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.'
    )) || v_events,
    'note', v_note
  );
end;
$$;
