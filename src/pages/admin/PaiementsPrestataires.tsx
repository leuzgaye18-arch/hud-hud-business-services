import { HandCoins, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Champ, EtatVide, Liste } from '../../components/ui'
import { ajouterVersement, supprimerVersement, useAdmin } from '../../donnees/administration'
import { moyensFrais, type DossierConsole, type MoyenFrais, type Prestataire, type Versement } from '../../donnees/console'
import { dateLongue, fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { EnTeteAdmin, useAction } from './commun'

export type Compte = { p: Prestataire; missions: DossierConsole[]; versements: Versement[]; du: number; verse: number; reste: number }

/** Ce que chaque technicien a gagné (sa part des réparations encaissées), ce qui lui a été versé, et le reste. */
export function comptesPrestataires(prestataires: Prestataire[], dossiers: DossierConsole[], versements: Versement[]): Compte[] {
  return prestataires
    .map((p) => {
      const missions = dossiers.filter((d) => d.prestataire === p.id && d.partPrestataire !== undefined)
      const siens = versements.filter((v) => v.prestataire === p.id)
      const du = missions.reduce((s, d) => s + (d.partPrestataire ?? 0), 0)
      const verse = siens.reduce((s, v) => s + v.montant, 0)
      return { p, missions, versements: siens, du, verse, reste: du - verse }
    })
    .filter((c) => c.p.statut === 'valide' || c.du || c.verse)
    .sort((a, b) => b.reste - a.reste)
}

/** Migration 0023 : part des techniciens et versements notés par l'équipe. */
export function PaiementsPrestataires() {
  const { prestataires, dossiers, versements = [] } = useAdmin()
  const comptes = comptesPrestataires(prestataires, dossiers, versements)
  const [params, setParams] = useSearchParams()
  const choisi = comptes.find((c) => c.p.id === params.get('prestataire')) ?? comptes[0]
  const total = (cle: 'du' | 'verse' | 'reste') => comptes.reduce((s, c) => s + c[cle], 0)

  return (
    <PageConsole>
      <EnTeteAdmin>Paiements prestataires</EnTeteAdmin>
      <Carte>
        <p className={styles.discret}>
          La part de chaque technicien est calculée quand une réparation est encaissée : son pourcentage (réglé dans sa fiche, 70 %
          par défaut) du prix payé, après avoir retiré le prix d’achat des pièces posées. Notez ici chaque versement que vous lui faites.
        </p>
      </Carte>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          Parts gagnées
          <b>{fcfa(total('du'))}</b>
        </p>
        <p className={styles.stat}>
          Déjà versé
          <b>{fcfa(total('verse'))}</b>
        </p>
        <p className={styles.stat} data-ton={total('reste') > 0 ? 'orange' : 'succes'}>
          Reste à verser
          <b>{fcfa(total('reste'))}</b>
        </p>
      </div>
      {!choisi ? (
        <EtatVide icone={HandCoins} titre="Aucun prestataire validé">
          Les comptes apparaissent dès qu’un prestataire est validé.
        </EtatVide>
      ) : (
        <div className={styles.partage}>
          <div className={styles.liste}>
            {comptes.map((c) => (
              <button
                key={c.p.id}
                type="button"
                className={styles.selection}
                aria-pressed={c === choisi}
                onClick={() => setParams({ prestataire: c.p.id }, { replace: true })}
              >
                <span className={styles.entre}>
                  <span className={styles.fort}>{c.p.nom}</span>
                  <span className={c.reste > 0 ? styles.orange : styles.vert}>{c.reste > 0 ? `${fcfa(c.reste)} à verser` : 'À jour'}</span>
                </span>
                <span>
                  {c.p.part ?? 70} % · {c.missions.length} réparation{c.missions.length > 1 && 's'} encaissée{c.missions.length > 1 && 's'} ·
                  gagné {fcfa(c.du)}
                </span>
              </button>
            ))}
          </div>
          <Detail key={choisi.p.id} c={choisi} />
        </div>
      )}
    </PageConsole>
  )
}

function Detail({ c }: { c: Compte }) {
  const agir = useAction()
  const [montant, setMontant] = useState(c.reste > 0 ? String(c.reste) : '')
  const [moyen, setMoyen] = useState<MoyenFrais>('wave')
  const [note, setNote] = useState('')
  const [erreur, setErreur] = useState('')

  function verser() {
    const valeur = Number(montant.replace(/\D/g, ''))
    if (!valeur || valeur > 100_000_000) return setErreur('Saisissez un montant en FCFA.')
    setErreur('')
    void agir(() => ajouterVersement(c.p, valeur, moyen, note), 'Versement enregistré', `${fcfa(valeur)} versés à ${c.p.nom}.`).then((ok) => {
      if (!ok) return
      setMontant('')
      setNote('')
    })
  }

  return (
    <div id="detail" className={styles.detail}>
      <Carte>
        <div className={styles.entre}>
          <h2 className={styles.h3}>{c.p.nom}</h2>
          <Link to={`/admin/prestataires?profil=${c.p.id}`} className={styles.petit}>
            Part : {c.p.part ?? 70} % · modifier dans sa fiche
          </Link>
        </div>
        <p className={c.reste > 0 ? styles.orange : styles.vert} role="status">
          Gagné {fcfa(c.du)} · versé {fcfa(c.verse)} · {c.reste > 0 ? `reste ${fcfa(c.reste)} à verser` : c.reste < 0 ? `avance de ${fcfa(-c.reste)}` : 'à jour'}
        </p>
        <div className={styles.section}>
          <p className={styles.etiquette}>Noter un versement</p>
          <div className={styles.champs}>
            <Champ
              label="Montant versé (FCFA)"
              inputMode="numeric"
              value={montant}
              erreur={erreur}
              onChange={(e) => {
                setMontant(e.target.value)
                setErreur('')
              }}
            />
            <Liste label="Moyen" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenFrais)}>
              {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
                <option key={m} value={m}>
                  {moyensFrais[m]}
                </option>
              ))}
            </Liste>
          </div>
          <Champ label="Note (facultatif)" maxLength={200} placeholder="Ex : missions de décembre" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className={styles.rangee}>
            <Bouton variante="marine" onClick={verser}>
              Enregistrer le versement
            </Bouton>
          </div>
        </div>
      </Carte>
      <Carte className={styles.carteTable}>
        <h2 className={styles.fort}>Versements ({c.versements.length})</h2>
        {c.versements.length === 0 ? (
          <p className={styles.discret}>Aucun versement noté pour le moment.</p>
        ) : (
          <table className={listes.tableau}>
            <thead>
              <tr>
                {['Date', 'Moyen', 'Note', 'Montant', ''].map((t, i) => (
                  <th key={i}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.versements.map((v) => (
                <tr key={v.id}>
                  <td data-nom="Date">{dateLongue(v.le)}</td>
                  <td data-nom="Moyen">{moyensFrais[v.moyen]}</td>
                  <td data-nom="Note">{v.note || '—'}</td>
                  <td data-nom="Montant">
                    <b>{fcfa(v.montant)}</b>
                  </td>
                  <td>
                    <Bouton
                      variante="contour"
                      aria-label={`Supprimer le versement de ${fcfa(v.montant)}`}
                      onClick={() => void agir(() => supprimerVersement(v, c.p.nom), 'Versement supprimé', 'Le reste à verser est recalculé.')}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </Bouton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Carte>
      <Carte className={styles.carteTable}>
        <h2 className={styles.fort}>Réparations encaissées ({c.missions.length})</h2>
        {c.missions.length === 0 ? (
          <p className={styles.discret}>Aucune réparation encaissée pour ce technicien.</p>
        ) : (
          <table className={listes.tableau}>
            <thead>
              <tr>
                {['Encaissée le', 'Dossier', 'Prix payé', 'Sa part'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.missions.map((d) => (
                <tr key={d.code}>
                  <td data-nom="Encaissée le">{d.paiement?.iso ? dateLongue(d.paiement.iso) : '—'}</td>
                  <td data-nom="Dossier">
                    <Link to={`/admin/dossiers?dossier=${d.code}`} className={styles.code}>
                      {d.code}
                    </Link>
                  </td>
                  <td data-nom="Prix payé">{fcfa(d.tarif ?? 0)}</td>
                  <td data-nom="Sa part">
                    <b>{fcfa(d.partPrestataire ?? 0)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Carte>
    </div>
  )
}
