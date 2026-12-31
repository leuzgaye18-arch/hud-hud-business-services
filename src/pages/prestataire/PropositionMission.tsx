import { Bell, FilePenLine, FileText } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, Encart, EnTetePage, EtatVide, Zone } from '../../components/ui'
import { ecrire, etatConsole, type DossierConsole } from '../../donnees/console'
import { messagesDevis, type PropositionMission as Proposition, type StatutProposition } from '../../donnees/devis'
import { proposerDevisMission } from '../../donnees/espacePrestataire'
import { dateHeure } from '../../donnees/format'
import {
  assemblerConstat,
  garderBrouillon,
  marquerLues,
  notificationsTechnicien,
  separerConstat,
  useBrouillons,
  useNotificationsLues,
} from '../../donnees/notificationsPrestataire'
import { useMoi } from './moi'

/** Le libellé côté technicien (Figma « Mes propositions »), avec la réponse du client une fois validée. */
function etatProposition(p: Proposition, d: DossierConsole): { nom: string; ton: 'orange' | 'attente' | 'succes' | 'neutre' | 'info' } {
  const libelles: Record<StatutProposition, { nom: string; ton: 'orange' | 'attente' | 'succes' | 'neutre' | 'info' }> = {
    attente: { nom: 'En attente de Hud Hud', ton: 'orange' },
    correction: { nom: 'Correction demandée', ton: 'attente' },
    validee: { nom: 'En attente du client', ton: 'info' },
    refusee: { nom: 'Refusée', ton: 'neutre' },
  }
  if (p.statut === 'validee' && d.reponseDevis?.reponse === 'acceptee') return { nom: 'Acceptée par le client', ton: 'succes' }
  if (p.statut === 'validee' && d.reponseDevis?.reponse === 'refusee') return { nom: 'Refusée par le client', ton: 'neutre' }
  return libelles[p.statut]
}

const ouverte = (d: DossierConsole) => ['affectee', 'acceptee', 'diagnostic', 'cours', 'suspendue'].includes(d.statut)

function Texte({ constat }: { constat: string }) {
  const { travaux, duree } = separerConstat(constat)
  return (
    <>
      <p className={styles.fort}>{travaux}</p>
      {duree && <p className={styles.discret}>Durée estimée : {duree}</p>}
    </>
  )
}

/**
 * Migration 0037 et lot 5 : sur la fiche de mission, les propositions envoyées et la réponse de Hud Hud.
 * La rédaction se fait sur sa propre page (Figma « Proposition technique »). Jamais de prix.
 */
export function PropositionMission({ d }: { d: DossierConsole }) {
  const liste = d.propositions ?? []
  const brouillon = useBrouillons()[d.code]
  const derniere = liste[0]
  return (
    <Carte titre="Proposition technique">
      <p className={styles.petit}>
        Décrivez les travaux à faire et le matériel à prévoir. Hud Hud fixe le prix et vérifie la proposition avant de l’envoyer au client.
      </p>
      {brouillon && <p className={styles.orange}>Brouillon gardé sur cet appareil le {dateHeure(brouillon.le)}, pas encore envoyé.</p>}
      {liste.length > 0 && (
        <ul className={styles.relances}>
          {liste.map((p) => {
            const e = etatProposition(p, d)
            return (
              <li key={p.id}>
                <div>
                  <Texte constat={p.constat} />
                  {p.materiel && <p className={styles.discret}>Matériel : {p.materiel}</p>}
                  {p.note && <p className={p.statut === 'correction' ? styles.orange : styles.discret}>Hud Hud : {p.note}</p>}
                  <p className={styles.discret}>Envoyée le {dateHeure(p.le)}</p>
                </div>
                <Badge ton={e.ton}>{e.nom}</Badge>
              </li>
            )
          })}
        </ul>
      )}
      {ouverte(d) && (
        <Bouton variante="marine" to={`/prestataire/missions/${d.code}/proposition`}>
          <FilePenLine size={16} aria-hidden="true" />
          {derniere?.statut === 'attente' ? 'Modifier la proposition' : derniere?.statut === 'correction' ? 'Corriger la proposition' : brouillon ? 'Reprendre le brouillon' : 'Rédiger une proposition'}
        </Bouton>
      )}
    </Carte>
  )
}

/** Figma « Phase 5 · Proposition technique » : travaux, durée, matériel ; brouillon sur l'appareil ou envoi à Hud Hud. */
export function PagePropositionTechnique() {
  const { code = '' } = useParams()
  const { missions, reel, moi } = useMoi()
  const d = missions.find((m) => m.code === code)
  const brouillon = useBrouillons()[code]
  const aRevoir = d?.propositions?.find((p) => p.statut === 'attente' || p.statut === 'correction')
  const depart = brouillon ?? (aRevoir ? { ...separerConstat(aRevoir.constat), materiel: aRevoir.materiel } : undefined)
  const [travaux, setTravaux] = useState(depart && 'travaux' in depart ? depart.travaux : '')
  const [duree, setDuree] = useState(depart?.duree ?? '')
  const [materiel, setMateriel] = useState(depart?.materiel ?? '')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const notifier = useNotifier()
  const aller = useNavigate()
  if (!d) return <Navigate to="/prestataire/missions/liste" replace />
  const mission = d

  async function soumettre(e: FormEvent) {
    e.preventDefault()
    const constat = assemblerConstat(travaux, duree)
    if (travaux.trim().length < 5) return setErreur(messagesDevis.constat_requis)
    if (constat.length > 1500) return setErreur('La proposition tient en 1 500 caractères au plus.')
    if (materiel.trim().length > 1000) return setErreur('Le matériel tient en 1 000 caractères au plus.')
    setErreur('')
    setEnvoi(true)
    let probleme = ''
    if (reel) probleme = await proposerDevisMission(mission.code, constat, materiel)
    else {
      // Démonstration : comme prestataire_proposer_devis, une seule proposition à l'étude par dossier.
      const etat = etatConsole()
      const enAttente = (etat.propositionsDevis ?? []).find((p) => p.code === mission.code && p.statut === 'attente')
      ecrire({
        propositionsDevis: [
          { id: enAttente?.id ?? `pd${Date.now()}`, code: mission.code, appareil: mission.appareil, par: moi.nom, constat, materiel: materiel.trim(), statut: 'attente', note: '', le: new Date().toISOString() },
          ...(etat.propositionsDevis ?? []).filter((p) => p !== enAttente),
        ],
      })
    }
    setEnvoi(false)
    if (probleme) return notifier('Proposition non envoyée', probleme, 'erreur')
    garderBrouillon(mission.code, null)
    notifier('Proposition envoyée', 'Hud Hud fixe le prix et le vérifie avant de l’envoyer au client.', 'succes')
    aller(`/prestataire/missions/${mission.code}`)
  }

  function garder() {
    if (!travaux.trim() && !duree.trim() && !materiel.trim()) return setErreur('Écrivez au moins une ligne avant de garder le brouillon.')
    setErreur('')
    garderBrouillon(mission.code, { travaux, duree, materiel })
    notifier('Brouillon gardé', 'Il reste sur cet appareil ; Hud Hud ne le voit pas encore.', 'succes')
  }

  return (
    <PageConsole>
      <EnTetePage
        fil={[
          { libelle: 'Missions', vers: '/prestataire/missions' },
          { libelle: d.code, vers: `/prestataire/missions/${d.code}` },
          { libelle: 'Proposition technique' },
        ]}
        titre="Proposition technique"
      >
        <p>
          {d.service} · {d.code}
        </p>
      </EnTetePage>
      {!ouverte(d) ? (
        <Encart ton="neutre">La mission n’est plus en cours : la proposition n’est plus possible.</Encart>
      ) : (
        <form className={styles.colonne} onSubmit={soumettre} noValidate>
          <Carte titre="Proposition">
            {aRevoir?.statut === 'correction' && aRevoir.note && <p className={styles.orange}>Hud Hud demande : {aRevoir.note}</p>}
            <Zone
              label="Travaux proposés"
              maxLength={1400}
              rows={4}
              value={travaux}
              onChange={(e) => setTravaux(e.target.value)}
              placeholder="Ex : remplacer le connecteur de charge oxydé, nettoyer la carte mère"
              erreur={erreur}
            />
            <Champ label="Durée estimée (facultatif)" maxLength={60} value={duree} onChange={(e) => setDuree(e.target.value)} placeholder="Ex : 2 heures" />
            <Champ label="Matériel nécessaire (facultatif)" maxLength={1000} value={materiel} onChange={(e) => setMateriel(e.target.value)} placeholder="Ex : connecteur de charge DC" />
          </Carte>
          <Encart ton="info">Cette proposition est soumise à Hud Hud. Elle n’engage pas le client, et vous n’indiquez aucun prix.</Encart>
          <div className={styles.rangee}>
            <Bouton type="submit" disabled={envoi}>
              Soumettre à Hud Hud
            </Bouton>
            <Bouton variante="contour" onClick={garder}>
              Enregistrer en brouillon
            </Bouton>
            {brouillon && (
              <Bouton variante="contour" onClick={() => garderBrouillon(d.code, null)}>
                Effacer le brouillon
              </Bouton>
            )}
          </div>
        </form>
      )}
    </PageConsole>
  )
}

/** Figma « Phase 5 · Mes propositions » : brouillons et propositions envoyées, une correction demandée revient ici. */
export function MesPropositions() {
  const { missions } = useMoi()
  const brouillons = useBrouillons()
  const lignes = missions.flatMap((d) => {
    const p = d.propositions?.[0]
    const b = brouillons[d.code]
    if (b && (!p || p.statut !== 'attente'))
      return [{ d, sous: `${d.service} · non transmise`, etat: { nom: 'Brouillon', ton: 'neutre' as const }, vers: `/prestataire/missions/${d.code}/proposition`, le: b.le }]
    if (!p) return []
    const e = etatProposition(p, d)
    const sous = p.statut === 'correction' ? `Correction : ${p.note || 'à revoir'}` : p.statut === 'validee' ? 'Validée par Hud Hud' : p.statut === 'refusee' ? 'Non retenue par Hud Hud' : 'Transmise à Hud Hud'
    return [{ d, sous, etat: e, vers: p.statut === 'correction' ? `/prestataire/missions/${d.code}/proposition` : `/prestataire/missions/${d.code}`, le: p.decideLe ?? p.le }]
  })
  lignes.sort((a, b) => b.le.localeCompare(a.le))
  return (
    <PageConsole>
      <EnTetePage titre="Mes propositions">
        <p>Une correction demandée par Hud Hud revient ici.</p>
      </EnTetePage>
      {lignes.length ? (
        <ul className={styles.listeCartes}>
          {lignes.map((l) => (
            <li key={l.d.code}>
              <Link to={l.vers} className={styles.carteLien}>
                <b>
                  {l.d.code} · {l.d.appareil}
                </b>
                <span className={styles.discret}>{l.sous}</span>
                <Badge ton={l.etat.ton}>{l.etat.nom}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EtatVide icone={FileText} titre="Aucune proposition pour le moment">
          Ouvrez une mission en cours, puis « Rédiger une proposition ».
        </EtatVide>
      )}
    </PageConsole>
  )
}

/** Figma « Phase 5 · Notifications » : envoyées par Hud Hud au sujet de ses missions. */
export function NotificationsTechnicien() {
  const { missions } = useMoi()
  const lues = useNotificationsLues()
  const liste = notificationsTechnicien(missions)
  const nonLues = liste.filter((n) => !lues.includes(n.id))
  return (
    <PageConsole>
      <EnTetePage titre="Notifications">
        <p>Envoyées par Hud Hud au sujet de vos missions.</p>
      </EnTetePage>
      {nonLues.length > 0 && (
        <div className={styles.rangee}>
          <Bouton variante="contour" onClick={() => marquerLues(liste.map((n) => n.id))}>
            Tout marquer comme lu
          </Bouton>
        </div>
      )}
      {liste.length ? (
        <ul className={styles.listeCartes}>
          {liste.map((n) => (
            <li key={n.id}>
              <Link to={n.vers} className={styles.carteLien} data-nonlu={!lues.includes(n.id) || undefined} onClick={() => marquerLues([n.id])}>
                <b>{n.titre}</b>
                <span className={styles.discret}>{n.texte}</span>
                <Badge ton={n.ton}>{n.etat}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EtatVide icone={Bell} titre="Aucune notification">
          Les nouvelles missions et les réponses de Hud Hud à vos propositions apparaîtront ici.
        </EtatVide>
      )}
    </PageConsole>
  )
}

export const useNonLuesTechnicien = () => {
  const { missions } = useMoi()
  const lues = useNotificationsLues()
  return notificationsTechnicien(missions).filter((n) => !lues.includes(n.id)).length
}
