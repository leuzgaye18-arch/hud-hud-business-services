import { Check, ClipboardList, MapPin, Phone, User } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import {
  Badge,
  Carte,
  Champ,
  EnTetePage,
  EtatVide,
  Filtres,
  Liste,
  Modale,
  Page,
} from '../../components/ui'
import {
  affecterDemande,
  changerStatutDemande,
  statutsDemande,
  techniciens,
  trouverTechnicien,
  useAdmin,
  type DemandeAdmin,
  type StatutDemande,
} from '../../donnees/admin'
import { dateHeure, fcfa } from '../../donnees/format'
import styles from './admin.module.css'

type Filtre = 'toutes' | StatutDemande

const filtres: { valeur: Filtre; libelle: string }[] = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'nouvelle', libelle: 'Nouvelles' },
  { valeur: 'affectee', libelle: 'Affectées' },
  { valeur: 'cours', libelle: 'En cours' },
  { valeur: 'terminee', libelle: 'Terminées' },
]

/** Affectation des demandes clients aux techniciens et suivi d'avancement. */
export function Affectations() {
  const { demandes } = useAdmin()
  const notifier = useNotifier()
  const [filtre, setFiltre] = useState<Filtre>('toutes')
  const [aCloturer, setACloturer] = useState<DemandeAdmin | null>(null)
  const [montant, setMontant] = useState('')

  const visibles = filtre === 'toutes' ? demandes : demandes.filter((d) => d.statut === filtre)

  function confirmerMontant() {
    if (!aCloturer) return
    const n = Number(montant.replace(/\D/g, ''))
    changerStatutDemande(aCloturer.code, 'terminee', n > 0 ? n : aCloturer.montantConfirme)
    notifier('Dossier clôturé', aCloturer.code)
    setACloturer(null)
    setMontant('')
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Admin', vers: '/admin' },
          { libelle: 'Affectations' },
        ]}
        titre="Affectations & dossiers"
      >
        Assignez chaque demande à un technicien disponible et mettez à jour son statut. Chaque action est inscrite au journal.
      </EnTetePage>

      <Filtres label="Filtrer les dossiers" options={filtres} valeur={filtre} onChange={setFiltre} />

      {visibles.length === 0 ? (
        <Carte>
          <EtatVide icone={ClipboardList} titre="Aucun dossier pour ce filtre">
            Sélectionnez un autre statut pour consulter les demandes enregistrées.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.liste}>
          {visibles.map((d) => {
            const st = statutsDemande[d.statut]
            const tech = trouverTechnicien(d.technicienId)
            return (
              <Carte key={d.code}>
                <div className={styles.ligneHaut}>
                  <div className={styles.titreLigne}>
                    <h2>{d.code}</h2>
                    <Badge ton={st.ton}>{st.nom}</Badge>
                  </div>
                  <strong className={styles.montant}>
                    {d.montantConfirme ? fcfa(d.montantConfirme) : d.estimation}
                  </strong>
                </div>

                <p>
                  <strong>{d.service}</strong>
                </p>

                <div className={styles.meta}>
                  <span>
                    <User size={14} aria-hidden="true" />
                    {d.client}
                  </span>
                  <span>
                    <Phone size={14} aria-hidden="true" />
                    {d.telephone}
                  </span>
                  <span>
                    <MapPin size={14} aria-hidden="true" />
                    {d.zone}
                  </span>
                  <span>{dateHeure(d.date)}</span>
                </div>

                <div className={styles.controlesLigne}>
                  <Liste
                    label="Technicien assigné"
                    value={d.technicienId ?? ''}
                    onChange={(e) => {
                      const id = e.target.value
                      if (!id) return
                      affecterDemande(d.code, id)
                      notifier('Technicien affecté', `${d.code} → ${trouverTechnicien(id)?.nom ?? ''}`)
                    }}
                  >
                    <option value="">— Choisir un technicien —</option>
                    {techniciens.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nom} ({t.specialite})
                      </option>
                    ))}
                  </Liste>

                  <Liste
                    label="Statut du dossier"
                    value={d.statut}
                    onChange={(e) => {
                      const next = e.target.value as StatutDemande
                      changerStatutDemande(d.code, next)
                      notifier('Statut mis à jour', `${d.code} → ${statutsDemande[next].nom}`)
                    }}
                  >
                    {(Object.keys(statutsDemande) as StatutDemande[]).map((cle) => (
                      <option key={cle} value={cle}>
                        {statutsDemande[cle].nom}
                      </option>
                    ))}
                  </Liste>

                  {d.statut !== 'terminee' && (
                    <Bouton
                      variante="succes"
                      taille="large"
                      onClick={() => {
                        setACloturer(d)
                        setMontant(d.montantConfirme ? String(d.montantConfirme) : '')
                      }}
                    >
                      <Check size={16} aria-hidden="true" />
                      Clôturer
                    </Bouton>
                  )}
                </div>

                {tech && (
                  <p className={styles.meta}>
                    <span>Assigné à : <strong>{tech.nom}</strong> ({tech.zone})</span>
                  </p>
                )}
              </Carte>
            )
          })}
        </div>
      )}

      {aCloturer && (
        <Modale
          icone={Check}
          titre={`Clôturer ${aCloturer.code}`}
          onFermer={() => setACloturer(null)}
          actions={
            <>
              <Bouton variante="contour" taille="large" onClick={() => setACloturer(null)}>
                Annuler
              </Bouton>
              <Bouton variante="succes" taille="large" onClick={confirmerMontant}>
                Valider et clôturer
              </Bouton>
            </>
          }
        >
          <p>Indiquez le montant final confirmé en FCFA (optionnel si déjà défini).</p>
          <div style={{ marginTop: 12 }}>
            <Champ
              label="Montant confirmé (FCFA)"
              placeholder="Ex. 28000"
              inputMode="numeric"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
            />
          </div>
        </Modale>
      )}
    </Page>
  )
}
