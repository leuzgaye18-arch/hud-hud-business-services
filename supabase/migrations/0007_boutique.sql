-- Boutique gérée depuis l'administration : matériels, sous-rubriques et photos.
-- À exécuter une seule fois après 0006_espace_client.sql.
-- Tant que ce fichier n'est pas exécuté, le site garde ses produits d'origine (src/donnees/produits.ts).

alter table public.produits
  add column sous_rubrique text not null default '' check (char_length(sous_rubrique) <= 60),
  add column nom_court text not null default '' check (char_length(nom_court) <= 80),
  add column detail text not null default '' check (char_length(detail) <= 300),
  add column detail_court text not null default '' check (char_length(detail_court) <= 160),
  add column qualite text not null default '' check (char_length(qualite) <= 60),
  add column photos text[] not null default '{}',
  add column caracteristiques jsonb not null default '[]',
  add column cree_le timestamptz not null default now();

-- Mêmes valeurs que src/donnees/produits.ts. Les photos restent celles du code tant qu'aucune n'est ajoutée ici.
update public.produits set sous_rubrique = 'ordinateurs-portables', nom_court = 'Dell Latitude 7420 Reconditionné',
  detail = 'Intel Core i7 11e gén · 16 Go RAM · 512 Go SSD NVMe · Écran 14" FHD', detail_court = 'Intel Core i7 11e gén · 16 Go RAM · 512 Go SSD NVMe',
  qualite = 'Qualité A', caracteristiques = '[["Processeur","Intel Core i7 11e génération"],["Mémoire","16 Go RAM"],["Stockage","512 Go SSD NVMe"]]'
  where id = 'dell-latitude-7420';
update public.produits set sous_rubrique = 'kits-videosurveillance', nom_court = 'Kit Vidéosurveillance IP 4 Caméras',
  detail = '4MP vision nocturne 30m · Accès mobile chiffré · Disque 2 To inclus', detail_court = '4MP vision nocturne 30m · Disque 2 To inclus',
  caracteristiques = '[["Caméras","4 caméras IP 4MP"],["Vision nocturne","30 m"],["Enregistreur","NVR, disque 2 To inclus"],["Accès","Mobile, chiffré"]]'
  where id = 'kit-videosurveillance';
update public.produits set sous_rubrique = 'ordinateurs-portables', nom_court = 'HP EliteBook 840 G8 Reconditionné',
  detail = 'Intel Core i5 11e gén · 16 Go RAM · 256 Go SSD · Clavier rétroéclairé', detail_court = 'Intel Core i5 11e gén · 16 Go RAM · 256 Go SSD',
  qualite = 'Entreprise', caracteristiques = '[["Processeur","Intel Core i5 11e génération"],["Mémoire","16 Go RAM"],["Stockage","256 Go SSD"],["Clavier","Rétroéclairé"]]'
  where id = 'hp-elitebook-840';
update public.produits set sous_rubrique = 'box-routeurs', nom_court = 'Routeur Wi-Fi 6 Entreprise AX3000',
  detail = '4 ports Gigabit · VPN intégré · Couverture jusqu’à 180 m²', detail_court = '4 ports Gigabit · VPN intégré',
  caracteristiques = '[["Norme","Wi-Fi 6, double bande AX3000"],["Ports","4 ports Gigabit"],["Sécurité","VPN intégré"],["Couverture","Jusqu’à 180 m²"]]'
  where id = 'routeur-wifi-6';
update public.produits set sous_rubrique = 'accessoires-informatiques', nom_court = 'Onduleur interactif 1200VA',
  detail = 'Régulateur AVR intégré · 4 prises protégées · Autonomie 25 min PME', detail_court = 'AVR intégré · 4 prises protégées',
  caracteristiques = '[["Puissance","1200 VA"],["Régulateur","AVR intégré"],["Prises","4 prises protégées"],["Autonomie","25 min"]]'
  where id = 'onduleur-1200va';
update public.produits set sous_rubrique = 'accessoires-informatiques', nom_court = 'Forfait SSD NVMe 512 Go + pose',
  detail = 'Lecture 3500 Mo/s · Clonage système & sauvegarde inclus', detail_court = 'Lecture 3500 Mo/s · Clonage inclus',
  caracteristiques = '[["Capacité","512 Go NVMe"],["Lecture","3500 Mo/s"],["Inclus","Clonage système, sauvegarde et pose en atelier"]]'
  where id = 'ssd-nvme-512';

-- Sous-rubriques encore sans matériel : un emplacement « à venir » (stock 0, sans prix).
insert into public.produits (id, nom, nom_court, sous_rubrique, etat, prix, stock, garantie, detail, detail_court) values
  ('a-venir-telephones', 'Téléphones & accessoires — article à venir', 'Téléphones & accessoires — à venir', 'telephones', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-ordinateurs-bureau', 'Ordinateurs de bureau — article à venir', 'Ordinateurs de bureau — à venir', 'ordinateurs-bureau', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-petit-electromenager', 'Petit électroménager — article à venir', 'Petit électroménager — à venir', 'petit-electromenager', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-gros-electromenager', 'Gros électroménager — article à venir', 'Gros électroménager — à venir', 'gros-electromenager', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-accessoires-electromenager', 'Accessoires électroménager — article à venir', 'Accessoires électroménager — à venir', 'accessoires-electromenager', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-switches-cablage', 'Switches, câblage & accessoires réseau — article à venir', 'Switches, câblage & accessoires réseau — à venir', 'switches-cablage', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-alarmes', 'Alarmes, contrôle d''accès & accessoires sécurité — article à venir', 'Alarmes, contrôle d''accès & accessoires sécurité — à venir', 'alarmes', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-ampoules-prises', 'Ampoules & prises connectées — article à venir', 'Ampoules & prises connectées — à venir', 'ampoules-prises', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-thermostats-capteurs', 'Thermostats & capteurs — article à venir', 'Thermostats & capteurs — à venir', 'thermostats-capteurs', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-assistants-vocaux', 'Assistants vocaux — article à venir', 'Assistants vocaux — à venir', 'assistants-vocaux', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter'),
  ('a-venir-accessoires-domotique', 'Accessoires domotique — article à venir', 'Accessoires domotique — à venir', 'accessoires-domotique', 'Neuf', 0, 0, 'À définir', 'Fiche à compléter', 'Fiche à compléter')
on conflict (id) do nothing;

-- Photos des matériels : bucket public en lecture, écriture réservée aux administrateurs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-produits', 'photos-produits', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Ajout des photos produits par les administrateurs"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-produits' and (select public.est_administrateur()));

create policy "Remplacement des photos produits par les administrateurs"
  on storage.objects for update to authenticated
  using (bucket_id = 'photos-produits' and (select public.est_administrateur()));

create policy "Suppression des photos produits par les administrateurs"
  on storage.objects for delete to authenticated
  using (bucket_id = 'photos-produits' and (select public.est_administrateur()));

-- ---------- Site public ----------

-- Matériels visibles (actif = true), dans l'ordre d'ajout.
create function public.boutique_public() returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'etat', p.etat,
    'sousRubrique', p.sous_rubrique,
    'nom', p.nom,
    'nomCourt', p.nom_court,
    'detail', p.detail,
    'detailCourt', p.detail_court,
    'garantie', p.garantie,
    'stock', p.stock,
    'prix', p.prix,
    'photos', to_jsonb(p.photos),
    'qualite', nullif(p.qualite, ''),
    'caracteristiques', p.caracteristiques
  ) order by p.cree_le, p.id), '[]'::jsonb)
  from public.produits p
  where p.actif;
$$;

-- ---------- Administration ----------

create function public.admin_produits() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'etat', p.etat, 'sousRubrique', p.sous_rubrique, 'nom', p.nom, 'nomCourt', p.nom_court,
      'detail', p.detail, 'detailCourt', p.detail_court, 'garantie', p.garantie, 'stock', p.stock, 'prix', p.prix,
      'photos', to_jsonb(p.photos), 'qualite', p.qualite, 'caracteristiques', p.caracteristiques, 'actif', p.actif
    ) order by p.sous_rubrique, p.cree_le, p.id)
    from public.produits p
  ), '[]'::jsonb);
end;
$$;

-- Crée un matériel (p_id nul) ou modifie-le. Retirer du catalogue = actif à faux (les commandes gardent leur historique).
create function public.admin_enregistrer_produit(
  p_id text,
  p_nom text,
  p_nom_court text,
  p_sous_rubrique text,
  p_etat text,
  p_prix integer,
  p_stock integer,
  p_garantie text,
  p_detail text,
  p_detail_court text,
  p_qualite text,
  p_caracteristiques jsonb,
  p_photos text[],
  p_actif boolean
) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_id text := coalesce(p_id, 'mat-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if p_id is null then
    insert into public.produits (id, nom, nom_court, sous_rubrique, etat, prix, stock, garantie, detail, detail_court,
      qualite, caracteristiques, photos, actif)
    values (v_id, trim(p_nom), trim(p_nom_court), p_sous_rubrique, p_etat, p_prix, p_stock, trim(p_garantie),
      trim(p_detail), trim(p_detail_court), trim(p_qualite), coalesce(p_caracteristiques, '[]'), coalesce(p_photos, '{}'), p_actif);
  else
    update public.produits set
      nom = trim(p_nom), nom_court = trim(p_nom_court), sous_rubrique = p_sous_rubrique, etat = p_etat, prix = p_prix,
      stock = p_stock, garantie = trim(p_garantie), detail = trim(p_detail), detail_court = trim(p_detail_court),
      qualite = trim(p_qualite), caracteristiques = coalesce(p_caracteristiques, '[]'), photos = coalesce(p_photos, '{}'),
      actif = p_actif
    where id = p_id;
    if not found then
      raise exception 'produit_introuvable';
    end if;
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, case when p_id is null then 'MATÉRIEL CRÉÉ' else 'MATÉRIEL MODIFIÉ' end, trim(p_nom),
     case when p_actif then 'Prix : ' || p_prix || ' FCFA · stock : ' || p_stock else 'Retiré de la boutique.' end);
  return v_id;
end;
$$;

revoke all on function public.boutique_public, public.admin_produits, public.admin_enregistrer_produit from public;
grant execute on function public.boutique_public to anon, authenticated;
grant execute on function public.admin_produits, public.admin_enregistrer_produit to authenticated;
