import { ClipboardCheck, MessageCircleQuestion } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Zone } from '../../components/ui'
import { lienWhatsappVers } from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { controlerRapport, demanderPrecision, useAppel, type Precision, type RapportAControler } from '../../donnees/suiviMission'
import { useEssai } from './commun'

/** Message WhatsApp prêt à envoyer : la question et le lien du suivi, où le client répond. */
const messagePrecision = (code: string, question: string) =>
  `Bonjour, ici Hud Hud. Pour avancer sur votre dossier ${code}, nous avons besoin d’une précision : ${question}\n` +
  `Vous pouvez répondre directement sur votre suivi : ${location.origin}/client/suivi/${code}\nMerci !`

/** Migration 0045 : l'équipe pose une question au client ; il répond sur son suivi de dossier. */
export function PrecisionsAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { donnees: liste, relire } = useAppel<Precision[]>('admin', 'admin_precisions', { p_code: d.code })
  const [question, setQuestion] = useState('')
  const [envoyee, setEnvoyee] = useState('')
  const ouvert = d.statut !== 'terminee' && d.statut !== 'annulee'
  if (!liste) return null
  if (!ouvert && liste.length === 0) return null

  const demander = async () => {
    const q = question.trim()
    if (await essai(() => demanderPrecision(d.code, q), 'Question enregistrée', 'Le client la voit sur son suivi de dossier.')) {
      setEnvoyee(q)
      setQuestion('')
      void relire()
    }
  }

  return (
    <Carte titre="Précisions demandées au client">
      {liste.length === 0 && <p className={styles.petit}>Aucune question posée pour ce dossier.</p>}
      {liste.map((p) => (
        <div key={p.id} className={styles.cadre}>
          <p className={styles.groupe}>
            <MessageCircleQuestion size={16} aria-hidden="true" />
            <b>{p.question}</b>
            <Badge ton={p.reponse ? 'succes' : 'attente'}>{p.reponse ? 'Répondu' : 'En attente'}</Badge>
          </p>
          <p className={styles.petit}>
            Posée par {p.par} le {dateFr(p.pose_le)}
          </p>
          {p.reponse && (
            <p>
              Réponse du client : {p.reponse}
              {p.repondu_le && <span className={styles.petit}> · {dateFr(p.repondu_le)}</span>}
            </p>
          )}
        </div>
      ))}
      {ouvert && (
        <>
          <Zone label="Question au client" rows={2} maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ex. : quelle est la marque et le modèle de l’appareil ?" />
          <div className={styles.rangee}>
            <Bouton variante="marine" onClick={() => void demander()} disabled={question.trim().length < 5}>
              Demander une précision
            </Bouton>
          </div>
        </>
      )}
      {envoyee && d.telephone && (
        <div className={styles.cadre}>
          <p className={styles.petit}>Prévenez le client : le message contient la question et le lien de son suivi.</p>
          <BoutonExterne href={lienWhatsappVers(d.telephone, messagePrecision(d.code, envoyee))}>Prévenir le client sur WhatsApp</BoutonExterne>
        </div>
      )}
    </Carte>
  )
}

type Controle = {
  recu: boolean
  recu_le: string | null
  etat: 'a_controler' | 'valide' | 'a_completer' | null
  note: string | null
  par: string | null
  le: string | null
  complement: string | null
  complete_le: string | null
}

const etats = {
  a_controler: ['À relire', 'attente'],
  valide: ['Rapport validé', 'succes'],
  a_completer: ['À compléter par le technicien', 'orange'],
} as const

/** Migration 0045 : contrôle du rapport d'intervention, sans bloquer la clôture ni le paiement. */
export function ControleRapport({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { donnees: c, relire } = useAppel<Controle>('admin', 'admin_controle_rapport', { p_code: d.code })
  const [note, setNote] = useState('')
  if (!c?.recu || !c.etat) return null
  const [nom, ton] = etats[c.etat]

  const decider = async (decision: 'valide' | 'a_completer') => {
    const ok = await essai(
      () => controlerRapport(d.code, decision, decision === 'a_completer' ? note : ''),
      decision === 'valide' ? 'Rapport validé' : 'Complément demandé',
      decision === 'valide' ? 'Le contrôle est noté au journal du dossier.' : 'Le technicien reçoit le message dans sa messagerie.',
    )
    if (ok) {
      setNote('')
      void relire()
    }
  }

  return (
    <Carte titre="Contrôle du rapport">
      <p className={styles.groupe}>
        <ClipboardCheck size={16} aria-hidden="true" />
        <Badge ton={ton}>{nom}</Badge>
        {c.recu_le && <span className={styles.petit}>Rapport reçu le {dateFr(c.recu_le)}</span>}
      </p>
      {c.etat !== 'a_controler' && c.par && (
        <p className={styles.petit}>
          {c.etat === 'valide' ? 'Validé' : 'Complément demandé'} par {c.par}
          {c.le && ` le ${dateFr(c.le)}`}
          {c.note && ` : ${c.note}`}
        </p>
      )}
      {c.complement && (
        <p>
          Complément du technicien : {c.complement}
          {c.complete_le && <span className={styles.petit}> · {dateFr(c.complete_le)}</span>}
        </p>
      )}
      <p className={styles.petit}>
        Le dossier reste terminé et le paiement suit son cours. Le client lit le rapport sur son suivi seulement une fois validé (sans les
        difficultés, qui restent internes).
      </p>
      {c.etat !== 'valide' && (
        <>
          <div className={styles.rangee}>
            <Bouton variante="succes" onClick={() => void decider('valide')}>
              Valider le rapport
            </Bouton>
          </div>
          {c.etat === 'a_controler' && (
            <>
              <Zone label="À compléter par le technicien" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : préciser la référence de la pièce changée" />
              <div className={styles.rangee}>
                <Bouton variante="contour" onClick={() => void decider('a_completer')} disabled={note.trim().length < 5}>
                  Demander un complément
                </Bouton>
              </div>
            </>
          )}
        </>
      )}
    </Carte>
  )
}

/** Tableau de bord : rapports reçus ces 60 derniers jours qui attendent une relecture. */
export function RapportsAControler() {
  const { donnees: liste } = useAppel<RapportAControler[]>('admin', 'admin_rapports_a_controler', {})
  if (!liste || liste.length === 0) return null
  return (
    <Carte titre={`Rapports à relire (${liste.length})`}>
      {liste.slice(0, 8).map((r) => (
        <div key={r.code} className={`${styles.cadre} ${styles.entre}`}>
          <div>
            <p className={styles.groupe}>
              <span className={styles.code}>{r.code}</span>
              <Badge ton={r.etat === 'a_completer' ? 'orange' : 'attente'}>{r.etat === 'a_completer' ? 'Complément attendu' : r.complete_le ? 'Complété, à relire' : 'À relire'}</Badge>
              {r.complementaire && <Badge ton="orange">Réparation complémentaire conseillée</Badge>}
              {r.difficultes && <Badge ton="neutre">Difficultés notées</Badge>}
            </p>
            <p className={styles.petit}>
              {r.technicien ?? 'Technicien'} · reçu le {dateFr(r.rapport_le)}
            </p>
          </div>
          <Link to={`/admin/dossiers?dossier=${r.code}`} className={styles.petit}>
            Ouvrir
          </Link>
        </div>
      ))}
    </Carte>
  )
}
