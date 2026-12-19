import { Check, Clock, MapPin, Play, User, Wrench, X } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import {
  Badge,
  Carte,
  Encart,
  EnTetePage,
  EtatVide,
  Filtres,
  Modale,
  Page,
  Zone,
} from '../../components/ui'
import { fcfa } from '../../donnees/format'
import {
  changerStatutMission,
  refuserMission,
  statutsMission,
  usePrestataire,
  type Mission,
  type StatutMission,
} from '../../donnees/prestataire'
import styles from './prestataire.module.css'

type Filtre = 'toutes' | StatutMission

const options: { valeur: Filtre; libelle: string }[] = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'proposee', libelle: 'Proposées' },
  { valeur: 'acceptee', libelle: 'Acceptées' },
  { valeur: 'cours', libelle: 'En cours' },
  { valeur: 'terminee', libelle: 'Terminées' },
]

/** Gestion des missions affectées au technicien. */
export function Missions() {
  const { missions } = usePrestataire()
  const notifier = useNotifier()
  const [filtre, setFiltre] = useState<Filtre>('toutes')
  const [cloture, setCloture] = useState<Mission | null>(null)
  const [compteRendu, setCompteRendu] = useState('')

  const visibles = filtre === 'toutes' ? missions : missions.filter((m) => m.statut === filtre)

  function validerCloture() {
    if (!cloture) return
    changerStatutMission(
      cloture.code,
      'terminee',
      compteRendu.trim() || 'Intervention réalisée et vérifiée avec le client.',
    )
    notifier('Mission terminée', cloture.code)
    setCloture(null)
    setCompteRendu('')
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Prestataire', vers: '/prestataire' },
          { libelle: 'Missions' },
        ]}
        titre="Mes missions"
      >
        Acceptez les propositions, démarrez l’intervention sur site et transmettez votre compte rendu.
      </EnTetePage>

      <Filtres label="Filtrer les missions" options={options} valeur={filtre} onChange={setFiltre} />

      {visibles.length === 0 ? (
        <Carte>
          <EtatVide icone={Wrench} titre="Aucune mission dans cette catégorie">
            Changez de filtre ou vérifiez vos disponibilités pour recevoir de nouvelles propositions.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.liste}>
          {visibles.map((m) => {
            const st = statutsMission[m.statut]
            return (
              <Carte key={m.code}>
                <div className={styles.missionHaut}>
                  <div className={styles.missionTitre}>
                    <h2>{m.code}</h2>
                    <Badge ton={st.ton}>{st.nom}</Badge>
                  </div>
                  <strong className={styles.montant}>{fcfa(m.remuneration)}</strong>
                </div>

                <p>
                  <strong>{m.service}</strong> — {m.detail}
                </p>

                <div className={styles.meta}>
                  <span>
                    <User size={14} aria-hidden="true" />
                    {m.client}
                  </span>
                  <span>
                    <MapPin size={14} aria-hidden="true" />
                    {m.zone} · {m.adresse}
                  </span>
                  <span>
                    <Clock size={14} aria-hidden="true" />
                    {m.creneau}
                  </span>
                </div>

                {m.compteRendu && (
                  <Encart ton="succes">
                    <strong>Compte rendu :</strong> {m.compteRendu}
                  </Encart>
                )}

                <div className={styles.actions}>
                  {m.statut === 'proposee' && (
                    <>
                      <Bouton
                        variante="primaire"
                        taille="large"
                        onClick={() => {
                          changerStatutMission(m.code, 'acceptee')
                          notifier('Mission acceptée', m.code)
                        }}
                      >
                        <Check size={16} aria-hidden="true" />
                        Accepter
                      </Bouton>
                      <Bouton
                        variante="contour"
                        taille="large"
                        onClick={() => {
                          refuserMission(m.code)
                          notifier('Mission déclinée', m.code, 'info')
                        }}
                      >
                        <X size={16} aria-hidden="true" />
                        Décliner
                      </Bouton>
                    </>
                  )}
                  {m.statut === 'acceptee' && (
                    <Bouton
                      variante="marine"
                      taille="large"
                      onClick={() => {
                        changerStatutMission(m.code, 'cours')
                        notifier('Intervention démarrée', m.code)
                      }}
                    >
                      <Play size={16} aria-hidden="true" />
                      Démarrer l’intervention
                    </Bouton>
                  )}
                  {m.statut === 'cours' && (
                    <Bouton variante="succes" taille="large" onClick={() => setCloture(m)}>
                      <Check size={16} aria-hidden="true" />
                      Marquer comme terminée
                    </Bouton>
                  )}
                </div>
              </Carte>
            )
          })}
        </div>
      )}

      {cloture && (
        <Modale
          icone={Check}
          titre={`Clôturer ${cloture.code}`}
          onFermer={() => setCloture(null)}
          actions={
            <>
              <Bouton variante="contour" taille="large" onClick={() => setCloture(null)}>
                Annuler
              </Bouton>
              <Bouton variante="succes" taille="large" onClick={validerCloture}>
                Valider le rapport
              </Bouton>
            </>
          }
        >
          <p>Ajoutez un bref compte rendu des opérations réalisées pour la coordination et le client.</p>
          <div style={{ marginTop: 12 }}>
            <Zone
              label="Compte rendu technique"
              placeholder="Diagnostic confirmé, pièces remplacées, tests effectués…"
              rows={3}
              value={compteRendu}
              onChange={(e) => setCompteRendu(e.target.value)}
            />
          </div>
        </Modale>
      )}
    </Page>
  )
}
