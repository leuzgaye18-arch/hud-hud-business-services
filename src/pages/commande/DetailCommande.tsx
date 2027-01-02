import { DoorOpen } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Chronologie, EnTetePage, Lignes, LigneTotal, Modale, Page, type Jalon } from '../../components/ui'
import { dateHeure, dateLongue, fcfa } from '../../donnees/format'
import { Chargement } from '../../components/Chargement'
import { useCommandesClient } from '../../donnees/espaceClient'
import { annulerCommande, libelles, lieuDe, nomMoyen, statuts, totalCommandeClient, type Commande } from '../../donnees/magasin'
import { compteOuvert } from '../../serveur'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'

function jalonsDe(c: Commande): Jalon[] {
  const { mode, creneau } = c.livraison
  const retrait = mode === 'retrait'
  const remise = c.moyen === 'remise'
  const rang = { preparation: 2, livraison: 3, livree: 5, annulee: 2 }[c.statut]
  const etat = (i: number): Jalon['etat'] => (i < rang ? 'fait' : i === rang ? 'cours' : 'attente')
  const jalons: Jalon[] = [
    { titre: 'Commande confirmée', texte: 'Reçue par Hud Hud', date: dateHeure(c.date), etat: 'fait' },
    remise
      ? {
          titre: retrait ? 'Paiement en boutique choisi' : 'Paiement à la livraison choisi',
          texte: 'Espèces ou mobile money à la remise',
          date: dateHeure(c.date),
          etat: 'fait',
        }
      : { titre: 'Paiement reçu', texte: `${c.moyen} · ${c.reference}`, date: dateHeure(c.date), etat: 'fait' },
  ]
  if (c.statut === 'annulee') return [...jalons, { titre: 'Commande annulée', etat: 'cours' }]
  return [
    ...jalons,
    {
      titre: 'Préparation en atelier',
      texte: 'Contrôle et emballage de vos produits',
      date: rang === 2 ? 'En cours' : undefined,
      etat: etat(2),
    },
    { titre: libelles[mode].nom, texte: `Créneau : ${creneau.replace(' · ', ' ').toLowerCase()}`, etat: etat(3) },
    { titre: retrait ? 'Retirée' : 'Livrée', texte: 'La garantie Hud Hud s’applique dès la remise', etat: etat(4) },
  ]
}

/** Figma : « Client Détail commande » (1325:172762), ses variantes et la modale d'annulation (1325:172783). */
export function DetailCommande() {
  const { numero = '' } = useParams()
  const { commandes, chargement } = useCommandesClient()
  const commande = commandes.find((c) => c.numero === numero)
  const notifier = useNotifier()
  const [annulation, setAnnulation] = useState(false)
  if (!commande) return chargement ? <Chargement /> : <PageIntrouvable />

  const { livraison: l, articles } = commande
  const statut = statuts[commande.statut]
  const retrait = l.mode === 'retrait'
  const remise = commande.moyen === 'remise'
  const annulee = commande.statut === 'annulee'
  const total = fcfa(totalCommandeClient(commande))

  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Mon Espace', vers: '/client/espace' },
          { libelle: 'Commandes', vers: '/client/commandes' },
          { libelle: numero },
        ]}
        titre={`Commande ${numero}`}
      >
        Passée le {dateLongue(commande.date)} · {libelles[l.mode].nom}
        <p className={styles.statut}>
          <Badge ton={statut.ton}>{statut.nom}</Badge>
        </p>
      </EnTetePage>

      <div className={`${styles.colonnes} ${styles.deuxTiers}`}>
        <div className={styles.principal}>
          <Carte titre="Suivi de commande">
            <Chronologie jalons={jalonsDe(commande)} />
          </Carte>
          <Carte titre="Articles commandés">
            <Lignes
              lignes={[
                ...articles.map((a) => ({ nom: `${a.qte} × ${a.nom}`, valeur: fcfa(a.prix * a.qte) })),
                ...(commande.remise ? [{ nom: `Code ${commande.remise.code}`, valeur: `− ${fcfa(commande.remise.montant)}` }] : []),
                { nom: libelles[l.mode].nom, valeur: libelles[l.mode].frais },
              ]}
            />
            <LigneTotal nom={libelles[l.mode].total}>{total}</LigneTotal>
          </Carte>
        </div>
        <div className={styles.cote}>
          {commande.installation && (
            <Carte titre="Installation">
              <Lignes
                lignes={[
                  { nom: 'Dossier', valeur: commande.installation, code: true },
                  { nom: 'Tarif', valeur: 'Confirmé par Hud Hud avant l’intervention' },
                ]}
              />
              <Bouton variante="contour" to={`/client/suivi/${commande.installation}`}>
                Suivre l’installation
              </Bouton>
            </Carte>
          )}
          <Carte titre={retrait ? 'Retrait' : 'Livraison'}>
            <Lignes
              lignes={[
                { nom: retrait ? 'Boutique' : 'Adresse', valeur: lieuDe(l) },
                { nom: 'Créneau', valeur: l.creneau },
                { nom: 'Contact', valeur: l.nom },
              ]}
            />
          </Carte>
          <Carte titre="Paiement">
            <Lignes
              lignes={[
                { nom: 'Moyen', valeur: nomMoyen(commande) },
                annulee
                  ? { nom: 'Statut', valeur: 'Annulé' }
                  : remise
                    ? { nom: 'Statut', valeur: 'À régler' }
                    : { nom: 'Statut', valeur: 'Payé', ton: 'succes' },
                ...(remise ? [] : [{ nom: 'Référence', valeur: commande.reference, code: true }]),
              ]}
            />
          </Carte>
          <Carte className={styles.actionsCote}>
            <Bouton taille="large" to={`/client/commandes/${numero}/facture`}>
              Télécharger la facture
            </Bouton>
            {/* Passeport numérique : proposé une fois le matériel livré, sur un compte Google. */}
            {commande.statut === 'livree' && compteOuvert() && (
              <Bouton variante="marine" taille="large" to="/client/parc">
                Ajouter à mon parc d’équipements
              </Bouton>
            )}
            {!remise && (
              <Bouton variante="contour" taille="large" to={`/client/commandes/${numero}/recu`}>
                Voir le reçu
              </Bouton>
            )}
            <BoutonExterne href={lienWhatsapp(`Bonjour Hud Hud, j’ai une question sur ma commande ${numero}.`)}>
              Écrire sur WhatsApp
            </BoutonExterne>
            {commande.statut === 'preparation' &&
              (commande.transmise ? (
                // Commande réelle : Hud Hud doit être prévenu, l'annuler ici ne suffirait pas.
                <BoutonExterne
                  variante="contour"
                  href={lienWhatsapp(`Bonjour Hud Hud, je souhaite annuler ma commande ${numero}.`)}
                >
                  Demander l’annulation
                </BoutonExterne>
              ) : (
                <Bouton variante="contour" taille="large" onClick={() => setAnnulation(true)}>
                  Annuler la commande
                </Bouton>
              ))}
          </Carte>
        </div>
      </div>

      {annulation && (
        <Modale
          icone={DoorOpen}
          titre="Annuler la commande ?"
          onFermer={() => setAnnulation(false)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setAnnulation(false)}>
                Garder ma commande
              </Bouton>
              <Bouton
                variante="marine"
                onClick={() => {
                  annulerCommande(numero)
                  setAnnulation(false)
                  notifier('Commande annulée', numero, 'info')
                }}
              >
                Confirmer l’annulation
              </Bouton>
            </>
          }
        >
          {remise
            ? `La commande ${numero} sera annulée. Aucun paiement n’a été effectué.`
            : `La commande ${numero} sera annulée et votre paiement de ${total} sera remboursé sous 48 h.`}
        </Modale>
      )}
    </Page>
  )
}
