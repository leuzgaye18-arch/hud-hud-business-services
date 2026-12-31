import { CalendarHeart, PenLine, Receipt, ShieldCheck, Wrench } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, EtatVide, Page } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import { useEspaceClient, type InterventionClient } from '../../donnees/espaceClient'
import { useMagasin } from '../../donnees/magasin'
import styles from './Espace.module.css'

/** Six mois après la dernière intervention : entretien conseillé (même délai que le rappel de l'équipe). */
export const MOIS_ENTRETIEN = 6

export const entretienConseille = (iso: string) => {
  const d = new Date(iso)
  d.setMonth(d.getMonth() + MOIS_ENTRETIEN)
  return d.toISOString()
}

const demo: InterventionClient[] = [
  {
    code: 'HH-2026-0036',
    appareil: 'Ordinateur portable HP',
    service: 'Réparation informatique',
    creeLe: '2026-11-26T09:00:00',
    finLe: '2026-11-27T16:45:00',
    recu: { numero: 'REC-2026-0001', le: '2026-11-27T16:50:00', moyen: 'wave', montant: 28000 },
    garantie: { mois: 3, jusquAu: '2027-02-27', active: true },
    retourGarantie: false,
    pieces: [{ nom: 'Pâte thermique', quantite: 1 }],
    signature: { le: '2026-11-27T16:45:00', nom: 'Awa Mbaye' },
  },
  {
    code: 'HH-2026-0012',
    appareil: 'Ordinateur portable HP',
    service: 'Nettoyage et entretien',
    creeLe: '2026-05-10T09:00:00',
    finLe: '2026-05-10T12:00:00',
    garantie: { mois: 1, jusquAu: '2026-06-10', active: false },
    retourGarantie: false,
    pieces: [],
  },
  {
    code: 'HH-2026-0021',
    appareil: 'iPhone 11',
    service: 'Réparation téléphone',
    creeLe: '2026-08-02T10:00:00',
    finLe: '2026-08-02T15:20:00',
    garantie: { mois: 3, jusquAu: '2026-11-02', active: false },
    retourGarantie: false,
    pieces: [{ nom: 'Écran iPhone 11 (compatible)', quantite: 1 }],
    signature: { le: '2026-08-02T15:20:00', nom: null },
  },
]

/** Migration 0028 : historique de chaque appareil du client (réparations, pièces, garanties, bons signés). */
export function Carnet() {
  const { session } = useMagasin()
  const espace = useEspaceClient()
  if (!session) return <Navigate to="/client/connexion" replace />
  const interventions = espace ? (espace.etat === 'pret' ? espace.espace.interventions : []) : demo
  const fin = (i: InterventionClient) => i.finLe ?? i.recu?.le ?? i.creeLe
  const appareils = [...new Set(interventions.map((i) => i.appareil))].map((nom) => ({
    nom,
    liste: interventions.filter((i) => i.appareil === nom).sort((a, b) => fin(b).localeCompare(fin(a))),
  }))

  return (
    <Page>
      <EnTetePage
        titre="Carnet de mes appareils"
        actions={
          <>
            <Bouton variante="marine" taille="large" to="/client/parc">
              Mon parc d’équipements
            </Bouton>
            <Bouton variante="contour" taille="large" to="/client/espace">
              Retour à mon espace
            </Bouton>
          </>
        }
      >
        Toutes les interventions Hud Hud sur vos appareils : travaux, pièces posées, garanties et bons signés.
      </EnTetePage>
      {espace?.etat === 'chargement' ? (
        <Carte>
          <p>Chargement de votre carnet…</p>
        </Carte>
      ) : appareils.length === 0 ? (
        <EtatVide
          icone={Wrench}
          titre="Aucune intervention terminée"
          action={
            <Bouton variante="marine" to="/client/devis">
              Demander un devis
            </Bouton>
          }
        >
          Vos appareils réparés par Hud Hud apparaîtront ici, avec leur historique.
        </EtatVide>
      ) : (
        appareils.map(({ nom, liste }) => {
          const prochain = entretienConseille(fin(liste[0]))
          return (
            <Carte key={nom} titre={nom}>
              <p className={styles.entretien}>
                <CalendarHeart size={16} aria-hidden="true" />
                {new Date(prochain) > new Date() ? 'Prochain entretien conseillé' : 'Entretien conseillé depuis'} : <b>{dateFr(prochain, false)}</b>
              </p>
              <ol className={styles.carnet}>
                {liste.map((i) => (
                  <li key={i.code}>
                    <p className={styles.carnetTitre}>
                      <b>{dateFr(fin(i), false)}</b> · {i.service} {i.retourGarantie && <Badge ton="orange">Retour garantie</Badge>}
                    </p>
                    <p>
                      Dossier {i.code}
                      {i.pieces?.length ? ` · pièces posées : ${i.pieces.map((p) => `${p.quantite} × ${p.nom}`).join(', ')}` : ''}
                    </p>
                    <div className={styles.carnetDetails}>
                      {i.garantie && (
                        <span>
                          <ShieldCheck size={14} aria-hidden="true" />
                          {i.garantie.active ? `Garanti jusqu’au ${dateFr(i.garantie.jusquAu, false)}` : `Garantie terminée le ${dateFr(i.garantie.jusquAu, false)}`}
                        </span>
                      )}
                      {i.signature && (
                        <span>
                          <PenLine size={14} aria-hidden="true" />
                          Bon signé{i.signature.nom ? ` par ${i.signature.nom}` : ''} le {dateFr(i.signature.le, false)}
                        </span>
                      )}
                      {i.recu && (
                        <Bouton variante="contour" taille="petit" to={`/client/recu/${i.code}`}>
                          <Receipt size={14} aria-hidden="true" /> Reçu {i.recu.numero}
                        </Bouton>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Carte>
          )
        })
      )}
    </Page>
  )
}
