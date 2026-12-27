-- Migration 0033 : réparation d'imprimantes et d'électroménagers, photos des matériels qui n'en avaient pas.
-- À exécuter une seule fois dans Supabase (SQL Editor), après 0032. Sans danger si elle est relancée.
-- Mêmes valeurs que src/pages/devis/appareils.ts et src/pages/accueil/contenu.ts.

-- Demande de devis : deux nouveaux appareils (frais de diagnostic : 2 000 FCFA, comme tout ce qui n'est pas un ordinateur).
insert into public.appareils (id, nom, service, estimation_min, estimation_max) values
  ('imprimante', 'Imprimante', 'Réparation d’imprimantes', 10000, 25000),
  ('electromenager', 'Électroménager', 'Réparation d’électroménagers', 15000, 35000)
on conflict (id) do nothing;

-- Page d'accueil et catalogue des services (modifiables ensuite depuis l'administration).
insert into public.services_site (nom, description, tarif, delai, garantie) values
  ('Réparation d’imprimantes',
   'Jet d’encre, laser et imprimantes de tickets : bourrage, têtes bouchées, cartouches non reconnues, Wi-Fi et entretien.',
   10000, '24h – 72h', '3 mois'),
  ('Réparation d’électroménagers',
   'Réfrigérateurs, lave-linge, climatiseurs, fours et micro-ondes : diagnostic, pièces, recharge de gaz et entretien.',
   15000, '24h – 72h', '3 mois pièces & main-d’œuvre')
on conflict (nom) do nothing;

-- Boutique : les matériels sans photo prennent leur photo sur fond blanc, livrée avec le site (public/produits/).
-- Une photo déjà ajoutée depuis l'administration n'est jamais remplacée.
update public.produits p
set photos = array['/produits/' || p.id || '.webp']
where cardinality(p.photos) = 0
  and p.id in ('dell-latitude-7420', 'hp-elitebook-840', 'kit-videosurveillance', 'onduleur-1200va', 'routeur-wifi-6', 'ssd-nvme-512', 'mat-43e0422a53');
