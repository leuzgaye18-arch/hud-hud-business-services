# Brancher le site sur Supabase

1. Créer un compte sur https://supabase.com, puis un projet. Garder le mot de passe de la base pour soi.
   Région conseillée : Europe de l'Ouest (Paris).
2. Dans le projet : **SQL Editor** > **New query**, coller tout le contenu de
   `migrations/0001_demandes.sql`, puis **Run**. À faire une seule fois.
3. Dans les réglages du projet, page **API Keys** : copier l'adresse du projet et la clé **publishable**.
   Ne jamais copier la clé « secret » ou « service_role » dans le site.
4. À la racine du site, copier `.env.example` sous le nom `.env.local` et y coller les deux valeurs.
5. Relancer le site et envoyer une demande d'essai : elle apparaît dans **Table Editor** > `demandes`,
   sa photo dans **Storage** > `photos-demandes`.

Tant que `.env.local` est absent, le devis part par WhatsApp.

Si un prix ou un appareil change, le modifier aux deux endroits : la table `appareils` et
`src/pages/devis/appareils.ts`.
