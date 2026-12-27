# Brancher le site sur Supabase

1. Créer un compte sur https://supabase.com, puis un projet. Garder le mot de passe de la base pour soi.
   Région conseillée : Europe de l'Ouest (Paris).
2. Dans le projet : **SQL Editor** > **New query**, coller tout le contenu de
   `migrations/0001_demandes.sql`, puis **Run**. À faire une seule fois.
3. Ensuite, dans une nouvelle requête SQL, coller tout le contenu de
   `migrations/0002_plateforme.sql`, puis **Run** (ajoute le suivi, les avis, le catalogue, les commandes et les candidatures).
   Faire de même avec `migrations/0003_administration.sql` (accès et décisions de l'équipe),
   puis avec `migrations/0004_contenu.sql` (textes du site, services, messages et abonnements),
   puis avec `migrations/0005_comptes.sql` (comptes clients et prestataires ouverts avec Google),
   puis avec `migrations/0006_espace_client.sql` (vraies données dans l’espace client),
   puis avec `migrations/0007_boutique.sql` (matériels de la boutique gérés depuis l’administration),
   puis avec `migrations/0008_espace_prestataire.sql` (vraies missions dans l’espace prestataire),
   puis avec `migrations/0009_catalogue.sql` (description des fiches et 102 matériels du catalogue élargi ; leurs photos sont dans `public/produits`),
   puis avec `migrations/0010_accessoires_electromenager.sql` (5 accessoires électroménager),
   puis avec `migrations/0011_corrections_prix.sql` (9 prix ajustés ; un prix déjà changé dans l'administration est conservé).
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
Un compte absent de `administrateurs` ne voit rien, même s'il se connecte.
Sans la connexion Google, désactiver les inscriptions publiques : **Authentication** > **Sign In / Providers** > **Allow new users to sign up**.
Avec la connexion Google, ce réglage doit rester **activé**, sinon aucun nouveau client ne peut entrer (voir ci-dessous).

## Connexion avec Google (clients et prestataires)

Le bouton « Continuer avec Google » n'apparaît sur le site qu'une fois ces étapes faites.
Google donne le nom et le courriel ; le site exige ensuite le téléphone avant d'ouvrir l'espace.

1. Exécuter `migrations/0005_comptes.sql` dans **SQL Editor**, comme les précédentes.
2. Sur https://console.cloud.google.com avec le compte Google de l'entreprise :
   - créer un projet « Hud Hud » ;
   - **APIs & Services** > **OAuth consent screen** : type **External**, nom « Hud Hud Business Services »,
     courriel d'assistance, logo, puis **Publish app** (sinon seuls les comptes de test peuvent entrer) ;
   - **Credentials** > **Create credentials** > **OAuth client ID** > **Web application** ;
   - **Authorized JavaScript origins** : `https://hud-hud-business.vercel.app` ;
   - **Authorized redirect URIs** : `https://vbjmzgfwtoosclfdnqic.supabase.co/auth/v1/callback` ;
   - copier le **Client ID** et le **Client secret**.
3. Dans Supabase : **Authentication** > **Sign In / Providers** > **Google** : activer, coller le Client ID
   et le Client secret, enregistrer. Le Client secret reste dans Supabase, jamais dans le site ni dans git.
4. **Authentication** > **URL Configuration** :
   - **Site URL** : `https://hud-hud-business.vercel.app` ;
   - **Redirect URLs** : ajouter `https://hud-hud-business.vercel.app/client/google`
     et `https://hud-hud-business.vercel.app/prestataire/google`.
     Pour essayer sur l'ordinateur, ajouter aussi `http://localhost:5173/**`.
5. **Allow new users to sign up** doit rester activé : les comptes ainsi créés ne voient que leur propre profil.

Côté prestataire, le numéro saisi n'est pas vérifié par SMS. L'espace prestataire ne s'ouvre donc qu'après
l'accord de l'équipe : **Administration** > **Prestataires** > profil validé > « Autoriser ce compte »,
après un appel pour vérifier que le compte est bien le sien.
Les clients inscrits avec Google apparaissent dans **Clients & factures**, avec leur courriel.


## Alertes téléphone de l'équipe (nouvelle demande de devis)

Une notification arrive sur chaque appareil de l'équipe qui a activé les alertes, même application fermée.
Chemin : nouvelle demande → déclencheur de la base (`migrations/0012_alertes_telephone.sql`)
→ fonction Edge `alerte-equipe` (`functions/alerte-equipe/index.ts`) → téléphones abonnés.

1. Exécuter `migrations/0012_alertes_telephone.sql` puis `migrations/0013_alerte_cle_publique.sql` dans
   **SQL Editor**, comme les précédentes. La 0013 ajoute la clé publique du site à l'appel de la base :
   Supabase la demande désormais sur chaque appel de fonction.
2. **Edge Functions** > **Secrets** : ajouter `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` (paire de clés créée
   pour Hud Hud). La clé privée reste dans Supabase, jamais dans le site ni dans git.
   La clé publique est aussi écrite dans `src/donnees/alertesTelephone.ts` : les deux doivent aller ensemble.
3. **Edge Functions** > **Deploy a new function** > **Via Editor** : nom `alerte-equipe`, coller tout le contenu
   de `functions/alerte-equipe/index.ts` à la place de l'exemple proposé, puis **Deploy**.
4. Dans les réglages de la fonction, désactiver **Verify JWT with legacy secret** (ou « Enforce JWT verification ») :
   la base l'appelle sans jeton. La fonction ne fait confiance qu'à la base (demande de moins de 10 minutes,
   jamais signalée deux fois) ; l'alerte d'essai exige un administrateur connecté.
5. Sur chaque téléphone de l'équipe : ouvrir l'administration (sur iPhone, depuis l'application installée
   sur l'écran d'accueil), **Tableau de bord** > « Activer les alertes », puis « Envoyer une alerte d'essai ».

## Messagerie coordination ↔ prestataires

Un fil de messages par prestataire validé, dans son espace (« 4. Messagerie Coordination ») et dans
l'administration (**Prestataires** > fiche du prestataire). Le client final n'y a jamais accès.

1. Exécuter `migrations/0014_messagerie_prestataires.sql` dans **SQL Editor**.
2. C'est tout : les messages se relisent toutes les 15 secondes sur l'écran ouvert. Les messages non lus
   apparaissent en pastille dans le menu et dans les alertes de l'administration.

## Photos d'intervention

Le prestataire envoie ses photos depuis la mission (« Photos de l'intervention », « Photos jointes »).
Elles sont rangées dans le stockage privé `photos-interventions` et visibles par l'équipe seulement,
dans le détail de la mission (**Supervision dossiers** > **Voir le détail**). Le client n'y a pas accès.
12 photos au plus par mission ; ajout et retrait possibles tant que la mission n'est pas terminée.

1. Exécuter `migrations/0015_photos_interventions.sql` dans **SQL Editor**.

## 0017 : service « Maintenance informatique & TPE »

Ajoute l'appareil `maintenance-tpe` (fourchette 15 000 – 45 000 FCFA) à la table `appareils`, pour le nouveau
service de la demande de devis. Sans cette migration, une demande envoyée pour ce service est refusée.
À exécuter une seule fois ; la relancer ne change rien.

## 0018 : horaires d'ouverture

Autorise la clé `horaires` dans les textes du site (`contenu_site`). Les horaires se règlent dans l'administration,
page « Contenu & Journal », carte « Horaires d'ouverture ». Tant que rien n'est publié, le site affiche
lundi – samedi, 9 h – 22 h. À exécuter **avant** de mettre en ligne cette version : sans elle, la publication
des textes du site serait refusée.

## 0019 : suppression définitive d'un prestataire

Ajoute `admin_supprimer_prestataire` (bouton « Supprimer définitivement » au bas de la fiche prestataire).
Refusée tant qu'une mission du prestataire est ouverte. Sinon, la fiche et les messages sont effacés, le compte
Google perd l'accès, et les dossiers passés gardent le nom (nouvelle colonne `demandes.prestataire_nom`) et leurs photos.

## 0020 : façon de confier l'appareil (livreur, atelier, sur place)

Ajoute `demandes.mode` (`livraison`, `depot` ou `sur_place`) et `demandes.pris_en_charge_le`. Pour un ordinateur,
un téléphone ou un TPE, le client choisit : un livreur passe (2 500 FCFA, retour offert), il dépose à l'atelier, ou un
technicien vient (entreprises). Les installations restent toujours sur place. L'administration marque l'arrivée
à l'atelier (`admin_prise_en_charge`), puis le prestataire clique « Commencer la réparation ». « Je suis en route »
n'existe plus que pour les interventions sur place. Tant que la migration n'est pas passée, le site envoie la demande
sans le mode (elle est alors traitée comme « sur place »).

## 0021 : suivi des frais de livraison

À exécuter une fois dans l'éditeur SQL. Ajoute à chaque demande le livreur choisi et l'encaissement des 2 500 FCFA de la course aller (espèces, Wave ou Orange Money, avec la date). Dans Supervision dossiers, une demande en livraison montre un bloc « Livraison » ; la liste signale « frais de livraison à encaisser ». Chaque changement est noté au journal (action LIVRAISON). Le client ne voit ni le livreur ni ce suivi. Tant que 0021 n'est pas exécutée, le bouton « Enregistrer la livraison » affiche « Action non enregistrée » ; le reste du site fonctionne.

## 0022 : reçus, avis publiés, relances

À exécuter une fois dans l'éditeur SQL.

- **Reçu d'intervention** : dans la fiche d'un dossier terminé (prix confirmé), l'équipe note le paiement de la réparation (espèces, Wave ou Orange Money). Le premier encaissement crée un reçu numéroté REC-AAAA-NNNN, visible par le client sur sa page de suivi (bouton « Voir et imprimer le reçu »). Les frais de livraison encaissés (0021) y figurent sur une ligne à part, avec « Retour à domicile : offert ». Ni le livreur ni le téléphone n'y apparaissent.
- **Avis** : le client ajoute s'il le veut un commentaire et un prénom à sa note, et coche son accord pour la publication. L'équipe publie ou retire chaque avis (page Avis clients, ou fiche du dossier). L'accueil n'affiche que les avis publiés ; la section reste cachée tant qu'il n'y en a aucun. Un avis modifié par le client repasse par l'équipe.
- **Relances** : chaque message WhatsApp ouvert depuis l'encadré « À relancer aujourd'hui » du tableau de bord est noté au journal (action RELANCE).
- **Encaissements** : la page du même nom calcule les totaux à partir de ces données ; elle n'a pas besoin d'autre migration.

Tant que 0022 n'est pas exécutée : la page de suivi ne montre pas de reçu, l'envoi d'un avis échoue avec un message d'erreur, et les boutons « Enregistrer le paiement » et « Publier sur le site » affichent « Action non enregistrée ».

## 0023 : rendez-vous, part des prestataires, garanties

À exécuter une fois dans l'éditeur SQL.

- **Rendez-vous** : au devis, le client peut indiquer un moment souhaité (aujourd'hui, demain ou un autre jour, puis matin ou après-midi). La question n'est pas posée pour un dépôt à l'atelier. Dans la fiche du dossier, l'équipe fixe la date et l'heure (champ prérempli avec le souhait). Le client voit « Rendez-vous : … » dans son suivi, et le prestataire voit la date dans sa mission. La veille, l'encadré « À relancer aujourd'hui » propose le rappel WhatsApp.
- **Part des prestataires** : chaque fiche prestataire a un pourcentage, 70 % par défaut. La part est calculée et figée quand la réparation est encaissée ; changer le pourcentage ne s'applique qu'aux encaissements suivants. La page « Paiements prestataires » montre ce qui est dû à chacun, et l'équipe y note ses versements (espèces, Wave ou Orange Money). Tout est noté au journal. Le prestataire voit ses gains dans son tableau de bord.
- **Garanties** : la garantie démarre quand le dossier passe « Terminée ». Sa durée vient du catalogue (« 3 mois », « 12 mois… », 3 mois à défaut), et l'équipe peut la changer dans la fiche. Le client voit « Garantie jusqu'au … » sur son suivi et sur son reçu. Pendant la garantie, le bouton « Signaler un problème sous garantie » crée un nouveau dossier lié, sans frais et sans photo : l'alerte habituelle de l'équipe part, et un seul retour peut être ouvert à la fois. Dans l'administration, ce dossier porte la mention « retour garantie » et un lien vers l'intervention d'origine.

Tant que 0023 n'est pas exécutée : le devis part quand même (le moment souhaité est alors écrit dans le détail), mais les boutons « Fixer le rendez-vous », « Enregistrer la part », « Enregistrer le versement » et « Enregistrer la garantie » affichent « Action non enregistrée ». Aucune garantie n'apparaît non plus côté client.

## 0024 : pièces et stock, contrats entreprises, reçus dans « Mes factures »

À exécuter une fois dans l'éditeur SQL, après 0023.

- **Stock de pièces** : page « Stock de pièces » de l'administration (ajout, prix d'achat, seuil d'alerte, réapprovisionnement, pièces retirées). Le technicien note les pièces posées dans son rapport ; l'équipe peut aussi les corriger dans la fiche du dossier. Le stock baisse ou remonte tout seul, et une pièce ne peut pas être posée au-delà de ce qui reste. La fiche du dossier montre le coût des pièces et la « Marge Hud Hud » (prix payé − pièces − part du technicien). Les pièces à racheter apparaissent dans « À relancer aujourd'hui ».
- **Contrats entreprises** : les demandes d'abonnement arrivent dans « Contrats entreprises ». À l'activation, on choisit le début, le paiement (mensuel, trimestriel, ou annuel avec un mois offert), le prix, le nombre de visites par mois, le technicien référent et l'adresse. Les visites du mois et du mois suivant sont créées toutes seules, ainsi qu'une facture CTR-AAAA-NNNN à chaque échéance. L'équipe fixe la date de chaque visite (rappel WhatsApp prêt la veille) et note les paiements, y compris par virement. Le technicien voit ses visites dans son tableau de bord, sans le numéro du client, et envoie le compte rendu.
- **Statistiques** : chiffre d'affaires encaissé, marge, devis acceptés, délais, retours sous garantie, activités, quartiers, techniciens, avec un export Excel des dossiers.
- **Espace client** : « Mes factures » liste les reçus des réparations payées, les factures de contrat et les garanties en cours. La carte « Abonnements » de Mon Espace montre la prochaine et la dernière visite.

Tant que 0024 n'est pas exécutée, les pages Stock et Contrats restent vides et leurs boutons affichent « Action non enregistrée » ; le rapport du technicien s'envoie quand même, sans les pièces.

## 0025 : part du technicien après les pièces

À exécuter une fois dans l'éditeur SQL, après 0024.

- La part du technicien = (prix payé − prix d'achat des pièces posées) × son pourcentage, jamais en dessous de 0. Exemple : réparation à 50 000 FCFA, écran acheté 20 000 FCFA, 70 % → 21 000 FCFA pour le technicien, 9 000 FCFA pour Hud Hud.
- Le pourcentage est gardé sur le dossier au moment de l'encaissement. Si l'équipe corrige ensuite les pièces d'un dossier déjà encaissé, la part est recalculée avec ce même pourcentage, et une ligne est ajoutée au journal.
- Les dossiers déjà encaissés sans pièce ne changent pas.

Tant que 0025 n'est pas exécutée, la part reste calculée sur le prix entier.

## 0026 : planning, codes promo et parrainage, rôles de l'équipe, dépenses

À exécuter une fois dans l'éditeur SQL, après 0025.

- **Rôles** : chaque compte de l'administration est « Gérant » (tout) ou « Secrétaire » (dossiers, clients, planning,
  stock, contrats, messages). La secrétaire ne voit ni les encaissements, ni les dépenses, ni les statistiques, ni les
  parts et paiements des techniciens, ni les codes promo, ni l'équipe ; la base refuse aussi ces actions pour elle.
  Elle peut encore noter les frais de livraison (2 500 FCFA) encaissés par le livreur. Les comptes déjà là deviennent gérants.
- **Ajouter la secrétaire** : Supabase → Authentication → Users → Add user (son courriel et un mot de passe à lui
  transmettre), puis Administration → Équipe → courriel, nom, rôle « Secrétaire » → Enregistrer. Il reste toujours au moins un gérant.
- **Codes promo** : Administration → Codes promo. Montant en FCFA ou pourcentage, boutique, réparations ou les deux,
  date de fin et nombre d'utilisations facultatifs. Le client tape le code au devis ou au panier.
- **Parrainage** : chaque client connecté a son code AMI-… dans Mon Espace. Son proche a 2 000 FCFA de remise sur sa
  première réparation (numéro jamais vu chez Hud Hud). Quand cette réparation est payée, le parrain reçoit 2 000 FCFA,
  déduits automatiquement de sa prochaine réparation.
- La remise se voit dans le suivi, le reçu et la facture. La part du technicien est calculée sur le prix confirmé, avant la remise.
- **Dépenses** : Administration → Dépenses (loyer, carburant, salaires…). Statistiques affiche le bénéfice réel :
  encaissé − parts des techniciens − pièces posées − dépenses.
- **Planning de l'équipe** : rendez-vous et visites de la semaine, par technicien. Un passage à moins de 2 heures d'un
  autre est signalé en orange, sans bloquer. Le technicien voit ses 7 prochains jours sur son tableau de bord.

Tant que 0026 n'est pas exécutée, le site marche comme avant : les codes sont refusés (« Ce code n'existe pas »).

## 0027 : signature du client, rappels de la veille, bilan du mois, fournisseurs

À exécuter après 0026 (SQL Editor → New query → coller `0027_signature_rappels_fournisseurs.sql` → Run).

- **Signature** : le technicien ne peut plus clôturer sans faire signer le client au doigt, sauf s'il coche
  « Client absent ou refus de signer » et écrit la raison. L'image est rangée à part (`signatures_dossiers`) et seule
  l'administration la voit. Le client voit « Signé par … le … » dans son suivi et sur son reçu, jamais l'image ni la raison.
- **Rappels** : carte « À prévenir pour demain » sur le tableau de bord (rendez-vous et visites d'entretien du lendemain),
  message WhatsApp prêt, puis bouton « Prévenu » (table `rappels_rdv`, gardée 60 jours). La secrétaire y a accès.
- **Bilan du mois** (gérant) : Statistiques → « Télécharger le bilan (Excel) ». Calculé dans le navigateur, rien en base.
- **Fournisseurs** (gérant) : tables `fournisseurs`, `commandes_fournisseurs`, `lignes_commandes_fournisseurs`.
  La réception d'un bon augmente le stock, met à jour le prix d'achat et crée une dépense « Achats » liée. Cette dépense
  ne se modifie pas et n'est pas retirée du bénéfice, car les pièces comptent quand elles sont posées.

Tant que 0027 n'est pas exécutée, le technicien fait signer mais la signature n'est pas gardée (l'ancien serveur
clôture sans elle), et les boutons « Prévenu » et les fournisseurs affichent une erreur. Exécuter 0027 juste après la mise en ligne.

## 0028 : devis en ligne, carnet de l'appareil, caisse du jour, renouvellement, objectifs

À exécuter après 0027 (SQL Editor → New query → coller `0028_devis_carnet_caisse_objectifs.sql` → Run).

- **Devis en ligne** : le message WhatsApp du prix donne le lien du suivi. Le client y clique « J'accepte le devis » ou
  « Je refuse » (motif facultatif, case « Rappelez-moi »), sans compte (`repondre_devis`). La page ne montre ni le nom ni
  le téléphone, ni le motif. Un refus apparaît dans « À relancer » ; un nouveau prix ouvre un nouveau devis.
  Le technicien voit « Accepté par le client » ou « Refusé » sur sa mission.
- **Carnet de l'appareil** : Mon espace → « Carnet de mes appareils » (réparations, pièces sans prix d'achat, garanties,
  bons signés). Six mois après une intervention, la carte « À prévenir » propose un WhatsApp d'entretien et le bouton
  « Prévenu » (clé `entretien:CODE` dans `rappels_rdv`).
- **Caisse du jour** (gérant) : table `caisses_jours`. Attendu par moyen de paiement (paiements du jour moins versements
  aux techniciens), compté, écart, note. Une clôture ne se modifie plus. Le bilan du mois reprend les clôtures.
- **Renouvellement des contrats** : colonnes `renouvele_jusqu_au` et `fin_le` des abonnements. Alerte 30 jours avant la
  date anniversaire dans « À relancer » avec un WhatsApp prêt ; boutons « Renouvelé » ou « Ne renouvelle pas » sur la fiche.
  « Ne renouvelle pas » note seulement la date de fin : le contrat est à résilier ce jour-là.
- **Objectifs des techniciens** (gérant) : table `objectifs_techniciens`, réglage et classement dans Statistiques.
  Chaque technicien voit seulement son objectif et sa progression sur son tableau de bord.
- **Rapport sans réseau** : rien en base. Sans réseau, le rapport, la signature et les pièces restent sur le téléphone
  (« En attente de réseau ») et partent seuls au retour du réseau, ou avec « Réessayer ». Les photos ne sont pas gardées
  ainsi : elles s'envoient seulement avec du réseau.

Tant que 0028 n'est pas exécutée, le suivi n'affiche pas les boutons du devis, le carnet montre moins de détails, et la
caisse, les objectifs, le renouvellement et le bouton « Prévenu » de l'entretien affichent une erreur. Exécuter 0028 juste
après la mise en ligne.

## 0029 : devis détaillé, reprise d'appareils, fidélité, dossiers bloqués, boutique, congés

À exécuter après 0028 (SQL Editor → New query → coller `0029_devis_detaille_reprises_fidelite_conges.sql` → Run).

- **Devis détaillé** : colonne `devis_lignes` des demandes, réglée par `admin_devis_lignes` (fiche dossier → « Devis
  détaillé »). Jusqu'à 15 lignes : main-d'œuvre, pièce, déplacement, autre. Le prix du dossier devient le total des lignes.
  Le client voit le détail au moment d'accepter le devis et sur son reçu, jamais le prix d'achat des pièces.
  Un nouveau prix saisi sans lignes efface le détail.
- **Fidélité** : table `fidelite_gains` et colonne `fidelite` des demandes. Chaque réparation payée par un client qui a un
  compte lui rapporte 1 % du montant payé (1 point = 1 FCFA). Le gérant déduit des points avant d'encaisser (fiche
  dossier → paiement). Le client voit son solde dans Mon espace. Les points commencent à partir de cette migration :
  les réparations payées avant ne rapportent rien. Un paiement annulé retire le gain.
- **Reprise d'appareils** (rachat en argent) : tables `reprises` et `compteurs_reprises`. Le client propose son appareil
  sur « Faire reprendre mon appareil » (photo dans `photos-demandes`, 3 propositions par jour et par numéro au plus) et
  suit l'offre avec son code `RP-…`, sans que son nom ni son téléphone soient affichés. Le gérant seul fait l'offre, note
  le rachat payé et peut annuler (page « Reprises »). Le rachat devient une dépense « achats » protégée, retirée de la
  caisse du jour et comptée dans le bilan du mois.
- **Dossiers bloqués** : colonne `statut_le` (date du dernier changement d'étape). Le tableau de bord signale un dossier
  sans technicien depuis plus de 4 h, en diagnostic depuis plus de 2 jours, en réparation depuis plus de 5 jours, ou
  suspendu depuis plus de 7 jours.
- **Stock de la boutique** : le stock existait déjà. Il baisse dès la commande (on ne vend pas deux fois le même appareil)
  et revient si la commande est annulée. Nouveau : colonne `seuil` des produits (2 par défaut, réglée dans « Boutique
  matériels »), l'alerte « À racheter » dans « À relancer », et « Épuisé » sur le site, sans ajout au panier.
- **Congés des techniciens** : table `conges`. Le technicien demande ses congés dans « Disponibilités ». Le gérant ou la
  secrétaire accepte ou refuse dans « Planning de l'équipe ». Un congé accepté apparaît dans la grille du planning, et
  l'affectation ou le rendez-vous prévient si le technicien est en congé ce jour-là.
- **Photos sans réseau** : rien en base. Sans réseau, les photos d'intervention restent sur le téléphone (« En attente de
  réseau ») et partent seules au retour du réseau, toujours avant le rapport de la mission. Le client ne les voit jamais.

Tant que 0029 n'est pas exécutée, le site fonctionne comme avant, mais les nouveautés affichent une erreur ou restent vides :
devis détaillé, points de fidélité, reprises, seuil de la boutique et congés. Exécuter 0029 juste après la mise en ligne.

## 0030 : fiche de dépôt, acompte, facture mensuelle, attente de pièce, notes, inventaire

À exécuter après 0029 (SQL Editor → New query → coller `0030_depot_acompte_factures_mensuelles_notes_inventaire.sql` → Run).

- **Fiche de dépôt** : colonne `depot` des demandes, remplie par `admin_depot` (fiche dossier → « Fiche de dépôt à
  l'atelier ») : état de l'appareil à l'arrivée, accessoires laissés, remarques internes. Elle s'imprime en deux
  exemplaires avec une étiquette à code QR à coller sur l'appareil (`/admin/depot/CODE`). Le QR de l'étiquette ouvre le
  dossier dans l'administration ; celui de la fiche client ouvre son suivi. Le client et le technicien voient l'état et les
  accessoires ; les remarques internes restent à l'équipe et au technicien.
- **Acompte** : colonnes `acompte`, `acompte_moyen`, `acompte_le`. Un devis confirmé de 50 000 FCFA ou plus demande un
  acompte de 30 % (arrondi à la centaine supérieure), sauf retour sous garantie et entreprise à facture mensuelle. Tant
  qu'il n'est pas noté (gérant seul, `admin_acompte`), le dossier ne peut pas passer « En cours » ni « Terminé » (erreur
  `acompte_requis`). Le client voit le montant et comment payer (Wave, Orange Money, espèces) ; l'équipe confirme la
  réception. Le paiement final ne compte plus que le reste. Dossier annulé : l'acompte apparaît « à rembourser ».
  Attention : un dossier déjà en diagnostic ou suspendu de 50 000 FCFA ou plus demandera lui aussi son acompte avant de
  reprendre.
- **Facture mensuelle des entreprises** : tables `clients_mensuels`, `factures_mensuelles` et
  `compteurs_factures_mensuelles`, colonne `facture_mensuelle_id`. Le gérant coche l'entreprise depuis sa fiche client.
  Ses réparations terminées et non payées d'un mois écoulé sont regroupées dans une facture `FM-AAAA-NNNN`, préparée au
  passage quotidien (`admin_preparer_contrats`). Le gérant la règle en une fois (« Clients & factures ») : chaque dossier
  reçoit son reçu. Un dossier sur une facture ne s'encaisse plus seul.
- **Attente de pièce** : colonnes `attente_piece_le`, `attente_piece_note`, `attente_commande_id`, `piece_arrivee_le`.
  Le dossier en attente n'est pas compté comme bloqué. Le gérant peut le relier à un bon de commande fournisseur : quand le
  bon est reçu, la pièce passe « arrivée » toute seule et le tableau de bord propose de prévenir le client sur WhatsApp.
- **Notes internes** : table `notes_dossiers`. Le gérant, la secrétaire et le technicien de la mission écrivent des notes
  sur le dossier ; le technicien ne voit que ses missions. Jamais montrées au client.
- **Inventaire du stock** : table `inventaires`. La secrétaire (ou le gérant) compte les pièces et le matériel de la
  boutique (page « Inventaire du stock ») ; un seul comptage en attente à la fois. Le gérant valide : chaque écart est
  appliqué au stock actuel (jamais sous zéro) et noté au journal. Refuser ne change rien.
- **Fiche client** : rien en base. Cliquer sur un nom dans « Clients & factures » ouvre tout l'historique du client
  (dossiers, appareils, commandes, reprises, réclamations, points). Les montants ne sont montrés qu'au gérant.

Tant que 0030 n'est pas exécutée, le site fonctionne comme avant, mais les nouveautés affichent une erreur ou restent vides.
Exécuter 0030 juste après la mise en ligne.

## 0031 : devis à plusieurs choix, contrôle avant restitution, bon de restitution, relance des impayés

À exécuter après 0030 (SQL Editor → New query → coller `0031_devis_options_controle_restitution_impayes.sql` → Run).

- **Devis à plusieurs choix** : colonnes `devis_options` et `devis_choix`. Depuis la fiche dossier, l'équipe propose 2 ou
  3 options (nom et prix, `admin_devis_options`). Le prix du dossier prend celui de la 1re option en attendant. Le client
  choisit sur son suivi (`choisir_devis`) : le prix devient celui de son choix et le devis est accepté. Il peut aussi tout
  refuser. Tant qu'il n'a pas choisi, aucun acompte n'est demandé ; ensuite l'acompte (30 % dès 50 000 FCFA) est calculé
  sur l'option choisie. Changer le prix à la main retire les options.
- **Contrôle avant restitution** : colonne `controle`. Pour terminer une mission, le technicien coche une liste de
  points adaptée à l'appareil (« Vérifié » ou « Non vérifiable » avec une raison). Sans elle, la mission ne se termine pas
  (erreurs `controle_requis`, `controle_invalide`, `controle_raison`). Le client et l'équipe voient la liste.
- **Bon de restitution** : colonnes `restitution_*` et table `signatures_restitutions`. Un appareil déposé à l'atelier ou
  livré ne passe « rendu au client » qu'avec ce bon (`admin_restitution`) : accessoires rendus cochés et signature du
  client, ou refus de signer avec une raison écrite. Le client voit « Appareil rendu le … » ; la signature et la raison
  restent à l'équipe. Intervention sur place : rien ne change.
- **Relance des impayés** : table `relances_impayes`. Le gérant seul voit la carte « Impayés » (tableau de bord et
  Encaissements) : réparations terminées et non payées depuis 7 jours ou plus, factures mensuelles non réglées 15 jours
  après leur émission. Il relance sur WhatsApp et note la relance (`admin_relance_impaye`) : la date et le nombre de
  relances s'affichent.

Entre la mise en ligne et l'exécution de 0031, rendre un appareil déposé ou livré et proposer des options affichent une
erreur. Après l'exécution, l'ancien site ne peut plus terminer de mission (le contrôle manque). Exécuter 0031 juste après
la mise en ligne.

## 0032 : frais de diagnostic, liste d'attente des pièces, pièces récupérées

À exécuter après 0031 (SQL Editor → New query → coller `0032_diagnostic_attente_pieces_recuperees.sql` → Run).

- **Frais de diagnostic** : 5 000 FCFA pour un ordinateur, 2 000 FCFA pour les autres appareils (`frais_diagnostic`).
  Compris dans la réparation si le client accepte le devis ; dus seulement s'il refuse, c'est-à-dire quand le dossier est
  annulé après un prix confirmé (`diagnostic_du`, jamais pour un retour sous garantie). Colonnes `diagnostic_*`. Le
  gérant note l'encaissement (espèces, Wave, Orange Money) ou offre les frais (`admin_diagnostic`). Le montant est annoncé
  au devis, sur la fiche de dépôt et sur le suivi ; le règlement compte dans les encaissements, la caisse et le bilan.
- **Liste d'attente des pièces** : table `attentes_pieces`. L'équipe inscrit un client sur une pièce du stock
  (`admin_attente_client`) ; le client dont le dossier attend une pièce peut aussi s'inscrire depuis son suivi
  (`inscrire_attente_piece`). Dès que la pièce revient en stock (réception d'un bon, réapprovisionnement, pièce
  récupérée) ou que la pièce du dossier arrive, le client passe « à prévenir » : la carte du tableau de bord ouvre le
  message WhatsApp prêt et note qu'il a été prévenu.
- **Pièces récupérées** : table `pieces_recuperees` et colonne `pieces.occasion`. Le technicien (ou l'équipe) note les
  pièces encore bonnes d'un appareil non réparable ou abandonné (`prestataire_piece_recuperee`,
  `admin_proposer_recuperee`). Le gérant seul valide (`admin_decider_recuperee`) : la pièce s'ajoute à une pièce du stock
  ou à « nom (occasion) », créée au besoin, avec un prix d'achat de 0 ; ou il refuse.
- **Stock bas** et **retours sous garantie par technicien** : rien à exécuter. Le gérant seul voit la carte « Stock bas »
  (pièces sous leur seuil, bon WhatsApp par fournisseur) et la colonne « Retours garantie » du classement des
  techniciens (Statistiques).

L'ordre n'a pas d'importance : l'ancien site marche avec 0032 et le nouveau site marche sans (seules les nouvelles actions
attendent la migration).

## Alertes par courriel de l'équipe (Resend)

La fonction `alerte-equipe` envoie aussi un courriel à chaque nouvelle demande de devis, en plus de la notification
téléphone, dès que ces secrets existent (Edge Functions → Secrets) :

- `RESEND_API_KEY` : clé créée sur resend.com (API Keys → Create API Key, droit « Sending access ») ;
- `ALERTE_COURRIEL` : adresse qui reçoit les alertes (plusieurs possibles, séparées par des virgules) ;
- `ALERTE_EXPEDITEUR` (facultatif) : « Hud Hud <alertes@votre-domaine> », une fois le domaine vérifié chez Resend.
  Sans domaine vérifié, Resend n'envoie qu'à l'adresse qui a créé le compte Resend.

Ensuite, remplacer le code de la fonction par le nouveau `functions/alerte-equipe/index.ts` (Code → coller → Deploy).
Sans ces secrets, rien ne change : la notification téléphone part seule. Le courriel ne contient pas le numéro du client.

## Alertes WhatsApp de l'équipe (CallMeBot, gratuit)

La fonction `alerte-equipe` envoie aussi un WhatsApp à chaque nouvelle demande de devis, par CallMeBot
(service gratuit, réservé à un usage personnel : chaque membre de l'équipe reçoit l'alerte sur son propre numéro).

1. Sur le téléphone qui doit recevoir l'alerte, ajouter aux contacts le numéro du robot indiqué sur
   https://www.callmebot.com/blog/free-api-whatsapp-messages/ (le 26/12/2026 : +34 644 17 94 64).
2. Lui envoyer sur WhatsApp : `I allow callmebot to send me messages`. Le robot répond avec une clé (APIKEY).
   Sans réponse en 2 minutes, réessayer 24 h plus tard.
3. Supabase → Edge Functions → Secrets : ajouter `CALLMEBOT_WHATSAPP` = `+221XXXXXXXXX:CLE`.
   Plusieurs personnes : séparer par des virgules (`+22177…:CLE1,+22176…:CLE2`), chacune avec sa clé.
4. Redéployer la fonction `alerte-equipe`, puis Administration → Alertes téléphone → « Envoyer une alerte d'essai ».

Le message contient l'appareil, la zone, l'estimation, le code du dossier et le lien vers l'administration,
jamais le numéro du client. Il transite par CallMeBot. Sans le secret, rien ne change.
