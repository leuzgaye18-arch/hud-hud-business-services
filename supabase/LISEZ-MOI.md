# Brancher le site sur Supabase

1. Créer un compte sur https://supabase.com, puis un projet. Garder le mot de passe de la base pour soi.
   Région conseillée : Europe de l'Ouest (Paris).
2. Dans le projet : **SQL Editor** > **New query**, coller tout le contenu de
   `migrations/0001_demandes.sql`, puis **Run**. À faire une seule fois.
3. Ensuite, dans une nouvelle requête SQL, coller tout le contenu de
   `migrations/0002_plateforme.sql`, puis **Run** (ajoute le suivi, les avis, le catalogue, les commandes et les candidatures).
4. Dans les réglages du projet, page **API Keys** : copier l'adresse du projet et la clé **publishable**.
   Ne jamais copier la clé « secret » ou « service_role » dans le site.
5. À la racine du site, copier `.env.example` sous le nom `.env.local` et y coller les deux valeurs.
6. Relancer le site et envoyer une demande d'essai : elle apparaît dans **Table Editor** > `demandes`,
   sa photo dans **Storage** > `photos-demandes`.

Tant que `.env.local` est absent, le devis part par WhatsApp et le suivi/boutique utilisent les données de démonstration.

Si un prix, un appareil ou un produit change, le modifier aux deux endroits :
- tables `appareils` / `produits` dans Supabase ;
- `src/pages/devis/appareils.ts` et `src/donnees/produits.ts`.
