import { MessageCircle, Recycle } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, EtatVide, Filtres, Liste, Zone } from '../../components/ui'
import { agirReprise, lienWhatsappVers, useAdmin } from '../../donnees/administration'
import { moyensFrais, type MoyenFrais } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import { etatsReprise, statutsReprise, typesReprise, type Reprise } from '../../donnees/reprises'
import { EnTeteAdmin, PhotoDemande, useEssai } from './commun'

type Filtre = 'a_traiter' | 'toutes' | 'closes'
const aTraiter = (r: Reprise) => r.statut === 'recue' || r.statut === 'acceptee'
const close = (r: Reprise) => r.statut === 'rachetee' || r.statut === 'refusee' || r.statut === 'annulee'

/** Migration 0029 : reprise d'appareils (gérant). Offre en argent, réponse du client en ligne, rachat compté en dépense. */
export function Reprises() {
  const { reprises = [] } = useAdmin()
  const [filtre, setFiltre] = useState<Filtre>('a_traiter')
  const visibles = reprises.filter((r) => (filtre === 'toutes' ? true : filtre === 'closes' ? close(r) : !close(r)))
  const mois = new Date().toISOString().slice(0, 7)
  const rachetees = reprises.filter((r) => r.statut === 'rachetee' && r.payeLe?.startsWith(mois))

  return (
    <PageConsole>
      <EnTeteAdmin>Reprise d’appareils</EnTeteAdmin>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          À traiter
          <b>{reprises.filter(aTraiter).length}</b>
        </p>
        <p className={styles.stat}>
          Offres en attente du client
          <b>{reprises.filter((r) => r.statut === 'offre').length}</b>
        </p>
        <p className={styles.stat}>
          Rachats ce mois
          <b>{fcfa(rachetees.reduce((s, r) => s + (r.offre ?? 0), 0))}</b>
        </p>
      </div>
      <Filtres
        label="Reprises à afficher"
        options={[
          { valeur: 'a_traiter', libelle: 'En cours' },
          { valeur: 'closes', libelle: 'Closes' },
          { valeur: 'toutes', libelle: 'Toutes' },
        ]}
        valeur={filtre}
        onChange={setFiltre}
      />
      {visibles.length ? (
        visibles.map((r) => <FicheReprise key={`${r.id}-${r.statut}-${r.offre ?? 0}`} r={r} />)
      ) : (
        <EtatVide icone={Recycle} titre="Aucune reprise ici">
          Les clients proposent leur appareil depuis la page « Faire reprendre mon appareil » du site.
        </EtatVide>
      )}
    </PageConsole>
  )
}

function FicheReprise({ r }: { r: Reprise }) {
  const essai = useEssai()
  const [offre, setOffre] = useState(r.offre ? String(r.offre) : '')
  const [note, setNote] = useState(r.noteOffre)
  const [moyen, setMoyen] = useState<MoyenFrais | ''>('')
  const s = statutsReprise[r.statut]
  const montant = Number(offre.replace(/\D/g, '')) || 0
  const suivi = `${location.origin}/client/reprise/${r.code}`
  const message =
    r.statut === 'offre' || r.statut === 'recue'
      ? `Bonjour ${r.nom}, ici Hud Hud Business Services. Pour votre ${r.modele}, nous vous proposons ${fcfa(r.offre ?? montant)}. Acceptez ou refusez l’offre ici : ${suivi}`
      : `Bonjour ${r.nom}, ici Hud Hud Business Services, au sujet de votre ${r.modele} (reprise ${r.code}).`

  return (
    <Carte
      titre={
        <span className={styles.avecIcone}>
          {r.modele} · <Badge ton={s.ton}>{s.nom}</Badge>
        </span>
      }
    >
      <p className={styles.discret}>
        {r.code} · {typesReprise[r.type]} · {etatsReprise[r.etat]} · proposé le {dateFr(r.creeLe)} · {r.nom} · {r.telephone}
      </p>
      {r.detail && <p>{r.detail}</p>}
      {r.photo ? <PhotoDemande nom={r.photo} /> : <p className={styles.discret}>Photo de démonstration non disponible.</p>}
      {r.offre !== undefined && (
        <p className={styles.fort}>
          Offre : {fcfa(r.offre)}
          {r.offreLe ? ` · envoyée le ${dateFr(r.offreLe)}` : ''}
          {r.reponseLe ? ` · réponse le ${dateFr(r.reponseLe)}` : ''}
          {r.payeLe ? ` · payée le ${dateFr(r.payeLe)} (${moyensFrais[r.payeMoyen!]})` : ''}
        </p>
      )}
      {(r.statut === 'recue' || r.statut === 'offre' || r.statut === 'refusee') && (
        <>
          <div className={styles.champs}>
            <Champ label="Offre de rachat (FCFA)" inputMode="numeric" placeholder="Ex : 60000" value={offre} onChange={(e) => setOffre(e.target.value.replace(/\D/g, ''))} />
          </div>
          <Zone label="Message au client (facultatif)" maxLength={300} placeholder="Offre valable 7 jours…" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className={styles.rangee}>
            <Bouton
              variante="marine"
              disabled={montant < 1000}
              onClick={() => void essai(() => agirReprise(r, 'offre', { offre: montant, note }), 'Offre enregistrée', 'Envoyez maintenant le lien au client sur WhatsApp.')}
            >
              {r.statut === 'recue' ? 'Faire l’offre' : 'Changer l’offre'}
            </Bouton>
          </div>
        </>
      )}
      {r.statut === 'acceptee' && (
        <>
          <div className={styles.champs}>
            <Liste label="Rachat payé par" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenFrais | '')}>
              <option value="">Choisissez</option>
              {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
                <option key={m} value={m}>
                  {moyensFrais[m]}
                </option>
              ))}
            </Liste>
          </div>
          <p className={styles.discret}>Vérifiez l’appareil avant de payer. Le rachat est noté dans les dépenses et retiré de la caisse du jour.</p>
          <div className={styles.rangee}>
            <Bouton
              variante="marine"
              disabled={!moyen}
              onClick={() =>
                void essai(() => agirReprise(r, 'payer', { moyen: moyen as MoyenFrais }), 'Rachat enregistré', `${fcfa(r.offre ?? 0)} notés dans les dépenses.`)
              }
            >
              Noter le rachat payé
            </Bouton>
          </div>
        </>
      )}
      <div className={styles.rangee}>
        <Bouton variante="contour" onClick={() => window.open(lienWhatsappVers(r.telephone, message), '_blank', 'noopener')}>
          <MessageCircle size={14} aria-hidden="true" /> WhatsApp
        </Bouton>
        {r.statut !== 'rachetee' && r.statut !== 'annulee' && (
          <Bouton variante="contour" onClick={() => void essai(() => agirReprise(r, 'annuler'), 'Reprise annulée', r.code)}>
            Annuler la reprise
          </Bouton>
        )}
      </div>
    </Carte>
  )
}
