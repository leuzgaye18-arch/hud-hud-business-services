-- Horaires d'ouverture réglés depuis l'administration (page Contenu & Journal).
-- À exécuter une seule fois dans Supabase (SQL Editor), après les migrations 0001 à 0017.
-- Ajoute la clé « horaires » aux textes du site : un texte JSON
-- { "jours": 7 × { "ouvert", "debut", "fin" } du lundi au dimanche, "note" }, lu par src/donnees/horaires.ts.
-- Tant qu'elle n'est pas publiée, le site affiche lundi – samedi, 9 h – 22 h.

alter table public.contenu_site drop constraint if exists contenu_site_cle_check;
alter table public.contenu_site add constraint contenu_site_cle_check check (cle in
  ('slogan', 'whatsapp', 'telephone', 'courriel', 'adresse', 'promotion', 'bandeau', 'zones', 'horaires'));
