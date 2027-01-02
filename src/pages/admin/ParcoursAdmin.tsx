import { MessagesSquare, MonitorCheck, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { FilATrois } from '../../components/FilATrois'
import { Badge, Carte, Liste, Zone } from '../../components/ui'
import { lireMateriels, useAdmin, type MaterielAdmin } from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import {
  donnerCompatibilite,
  ecrireFilEquipe,
  fermerFil,
  proposerFil,
  reglerReserve,
  type CompatibiliteAVerifier,
  type FilAdmin,
  type ParcoursDossier,
  type ReserveClient,
} from '../../donnees/parcoursClient'
import { useAppel } from '../../donnees/suiviMission'
import { lienFichierEquipement } from '../../serveur'
import { useEssai } from './commun'

/**
 * Note 0047 · côté équipe : vérifier qu'un appareil du client peut être installé, répondre à une réserve
 * sur les travaux, et la conversation à trois d'une mission (le gérant la propose, le client l'accepte).
 */

/* ---------- Compatibilité ---------- */

export function CompatibiliteAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { donnees: p, relire } = useAppel<ParcoursDossier>('public', 'parcours_dossier', { p_code: d.code })
  const aVerifier = p?.compatibilite?.etat === 'a_verifier'
  const { donnees: liste } = useAppel<CompatibiliteAVerifier[]>('admin', 'admin_compatibilites', {}, aVerifier)
  const fiche = liste?.find((x) => x.code === d.code)
  const [photo, setPhoto] = useState<string | null>(null)
  const [motif, setMotif] = useState('')
  const [produit, setProduit] = useState('')
  const [materiels, setMateriels] = useState<MaterielAdmin[]>([])

  useEffect(() => {
    if (fiche?.photo) void lienFichierEquipement('admin', fiche.photo).then(setPhoto)
  }, [fiche?.photo])
  useEffect(() => {
    if (aVerifier) void lireMateriels().then((m) => setMateriels(m.filter((x) => x.actif && x.prix > 0))).catch(() => undefined)
  }, [aVerifier])

  if (!p?.compatibilite) return null
  const c = p.compatibilite

  const repondre = async (compatible: boolean) => {
    const ok = await essai(
      () => donnerCompatibilite(d.code, compatible, motif, compatible ? null : produit || null),
      compatible ? 'Installation possible' : 'Installation refusée',
      compatible ? 'Le dossier peut maintenant être confié à un technicien.' : 'Le dossier est fermé ; le client voit le motif sur son suivi.',
    )
    if (ok) {
      setMotif('')
      void relire()
    }
  }

  return (
    <Carte titre="Compatibilité de l’appareil">
      <p className={styles.groupe}>
        <MonitorCheck size={16} aria-hidden="true" />
        <Badge ton={c.etat === 'a_verifier' ? 'attente' : c.etat === 'compatible' ? 'succes' : 'neutre'}>
          {c.etat === 'a_verifier' ? 'À vérifier' : c.etat === 'compatible' ? 'Compatible' : 'Pas compatible'}
        </Badge>
        {p.equipement && <span>{p.equipement}</span>}
      </p>
      {c.etat === 'a_verifier' ? (
        <>
          {fiche && (
            <p className={styles.petit}>
              {[fiche.marque, fiche.modele].filter(Boolean).join(' ') || 'Marque et modèle non indiqués'} · zone {fiche.zone} · déclarée le {dateFr(fiche.creee_le)}
            </p>
          )}
          {photo && (
            <p className={styles.photoDemande}>
              <img src={photo} alt={`Photo de ${p.equipement ?? 'l’appareil'} envoyée par le client`} />
            </p>
          )}
          <p className={styles.petit}>Le technicien ne peut pas être choisi tant que la réponse n’est pas donnée.</p>
          <Zone label="Motif (lu par le client)" value={motif} maxLength={500} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : caméra Wi-Fi compatible avec votre box, pose possible au-dessus du portail" />
          <Liste label="Article à proposer si ce n’est pas compatible (facultatif)" value={produit} onChange={(e) => setProduit(e.target.value)}>
            <option value="">Aucun</option>
            {materiels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nom} · {fcfa(m.prix)}
              </option>
            ))}
          </Liste>
          <div className={styles.actions}>
            <Bouton variante="succes" onClick={() => void repondre(true)}>
              Compatible
            </Bouton>
            <Bouton variante="contour" onClick={() => void repondre(false)}>
              Pas compatible
            </Bouton>
          </div>
        </>
      ) : (
        <>
          {c.motif && <p>« {c.motif} »</p>}
          {c.produit && (
            <p className={styles.petit}>
              Article proposé : {c.produit.nom} · {fcfa(c.produit.prix)}
            </p>
          )}
          {c.le && <p className={styles.petit}>Réponse donnée le {dateFr(c.le)}</p>}
        </>
      )}
    </Carte>
  )
}

/* ---------- Réserve du client ---------- */

export function ReserveAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { donnees: liste, relire } = useAppel<ReserveClient[]>('admin', 'admin_reserves', { p_code: d.code }, d.statut === 'terminee')
  const [reponse, setReponse] = useState('')
  const r = liste?.[0]
  if (!r) return null

  const regler = async () => {
    if (await essai(() => reglerReserve(d.code, reponse), 'Réserve réglée', 'Le client lit votre réponse sur son suivi.')) {
      setReponse('')
      void relire()
    }
  }

  return (
    <Carte titre="Réserve du client">
      <p className={styles.groupe}>
        <ShieldAlert size={16} aria-hidden="true" />
        <Badge ton={r.reponse ? 'succes' : 'attente'}>{r.reponse ? 'Réglée' : 'À traiter'}</Badge>
        <span className={styles.petit}>Signalée le {dateFr(r.le)}</span>
      </p>
      <p>« {r.texte} »</p>
      {r.reponse ? (
        <p className={styles.petit}>
          Réponse{r.reglee_par ? ` de ${r.reglee_par}` : ''}
          {r.reglee_le ? ` le ${dateFr(r.reglee_le)}` : ''} : {r.reponse}
        </p>
      ) : (
        <>
          <Zone label="Réponse au client" value={reponse} maxLength={800} onChange={(e) => setReponse(e.target.value)} placeholder="Ex. : le technicien repasse jeudi matin, sans frais" />
          <div className={styles.actions}>
            <Bouton variante="marine" onClick={() => void regler()}>
              Répondre et régler
            </Bouton>
          </div>
        </>
      )}
    </Carte>
  )
}

/* ---------- Conversation à trois ---------- */

export function FilAdminDossier({ d }: { d: DossierConsole }) {
  const { role } = useAdmin()
  const gerant = role !== 'secretaire'
  const essai = useEssai()
  const { donnees: f, relire } = useAppel<FilAdmin>('admin', 'admin_fil', { p_code: d.code })
  if (!f) return null
  const active = ['acceptee', 'diagnostic', 'cours', 'suspendue'].includes(d.statut) && Boolean(d.prestataire)
  if (f.etat === 'aucun' && !(gerant && active)) return null

  const etats = { aucun: ['Pas ouverte', 'neutre'], propose: ['Proposée au client', 'attente'], ouvert: ['Ouverte', 'succes'], refuse: ['Refusée par le client', 'neutre'], ferme: ['Fermée', 'neutre'] } as const
  const [nom, ton] = etats[f.etat]

  return (
    <Carte titre="Conversation à trois">
      <p className={styles.groupe}>
        <MessagesSquare size={16} aria-hidden="true" />
        <Badge ton={ton}>{nom}</Badge>
        {f.propose_par && <span className={styles.petit}>Proposée par {f.propose_par}{f.propose_le ? ` le ${dateFr(f.propose_le)}` : ''}</span>}
      </p>
      {f.etat === 'aucun' && (
        <>
          <p className={styles.petit}>Le client, le technicien et Hud Hud échangent ici pendant la mission, sans numéro partagé. Le client doit accepter.</p>
          <div className={styles.actions}>
            <Bouton variante="marine" onClick={() => void essai(() => proposerFil(d.code), 'Conversation proposée', 'Le client l’accepte ou la refuse sur son suivi.').then((ok) => {
              if (ok) void relire()
            })}>
              Proposer au client
            </Bouton>
          </div>
        </>
      )}
      {(f.etat === 'ouvert' || f.etat === 'ferme') && (
        <FilATrois
          messages={f.messages}
          moi="equipe"
          ouvert={f.etat === 'ouvert'}
          ecrire={async (t) => {
            const probleme = await ecrireFilEquipe(d.code, t)
            if (!probleme) await relire()
            return probleme
          }}
        />
      )}
      {gerant && (f.etat === 'propose' || f.etat === 'ouvert') && (
        <div className={styles.actions}>
          <Bouton variante="contour" onClick={() => void essai(() => fermerFil(d.code), 'Conversation fermée', 'Plus personne ne peut y écrire.').then((ok) => {
              if (ok) void relire()
            })}>
            Fermer la conversation
          </Bouton>
        </div>
      )}
    </Carte>
  )
}

/* ---------- Tableau de bord ---------- */

/** À traiter : les appareils à vérifier et les réserves sans réponse. Rien ne s'affiche s'il n'y a rien. */
export function ParcoursATraiter() {
  const { donnees: compat } = useAppel<CompatibiliteAVerifier[]>('admin', 'admin_compatibilites', {})
  const { donnees: reserves } = useAppel<ReserveClient[]>('admin', 'admin_reserves', { p_code: null })
  const ouvertes = (reserves ?? []).filter((r) => !r.reponse)
  if (!compat?.length && !ouvertes.length) return null
  return (
    <>
      {!!compat?.length && (
        <Carte titre={`Compatibilités à vérifier (${compat.length})`}>
          <ul className={styles.liste}>
            {compat.map((c) => (
              <li key={c.code}>
                <Link to={`/admin/missions/${c.code}`}>{c.code}</Link> · {c.equipement ?? 'Appareil'} {[c.marque, c.modele].filter(Boolean).join(' ')} · {c.zone}
              </li>
            ))}
          </ul>
        </Carte>
      )}
      {!!ouvertes.length && (
        <Carte titre={`Réserves des clients (${ouvertes.length})`}>
          <ul className={styles.liste}>
            {ouvertes.map((r) => (
              <li key={r.code}>
                <Link to={`/admin/missions/${r.code}`}>{r.code}</Link> · {r.appareil} · « {r.texte.length > 80 ? `${r.texte.slice(0, 80)}…` : r.texte} »
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </>
  )
}
