# Brancher le site sur Supabase

1. Créer un compte sur https://supabase.com, puis un projet. Garder le mot de passe de la base pour soi.
   Région conseillée : Europe de l'Ouest (Paris).
2. Dans le projet : **SQL Editor** > **New query**, coller tout le contenu de
   `migrations/0001_demandes.sql`, puis **Run**. À faire une seule fois.
3. Ensuite, dans une nouvelle requête SQL, coller tout le contenu de
   `migrations/0002_plateforme.sql`, puis **Run** (ajoute le suivi, les avis, le catalogue, les commandes et les candidatures).
   Faire de même avec `migrations/0003_administration.sql` (accès et décisions de l'équipe),
   puis avec `migrations/0004_contenu.sql` (textes du site, services, messages et abonnements).
4. Dans les réglages du projet, page **API Keys** : copier l'adresse du projet et la clé **publishable**.
   Ne jamais copier la clé « secret » ou « service_role » dans le site.
5. À la racine du site, copier `.env.example` sous le nom `.env.local` et y coller les deux valeurs.
6. Relancer le site et envoyer une demande d'essai : elle apparaît dans **Table Editor** > `demandes`,
   sa photo dans **Storage** > `photos-demandes`.

Tant que `.env.local` est absent, le devis part par WhatsApp et le suivi/boutique utilisent les données de démonstration.

Si un prix, un appareil ou un produit change, le modifier aux deux endroits :
- tables `appareils` / `produits` dans Supabase ;
- `src/pages/devis/appareils.ts` et `src/donnees/produits.ts`.

## Ouvrir l'administration à un membre de l'équipe

1. **Authentication** > **Users** > **Add user** > **Create new user** : son courriel, un mot de passe long, cocher **Auto Confirm User**.
2. **SQL Editor** > **New query**, avec le même courriel et le nom à afficher dans le journal, puis **Run** :

   ```sql
   insert into public.administrateurs (user_id, nom)
   select id, 'Nom à afficher' from auth.users where email = 'courriel@exemple.sn';
   ```

3. La personne se connecte sur `/admin/connexion`.

Pour retirer l'accès : supprimer sa ligne dans **Table Editor** > `administrateurs`.
Désactiver aussi les inscriptions publiques : **Authentication** > **Sign In / Providers** > **Allow new users to sign up**.
Un compte absent de `administrateurs` ne voit rien, même s'il se connecte.
