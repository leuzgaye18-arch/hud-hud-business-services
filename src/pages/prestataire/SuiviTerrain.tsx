import { AlertTriangle, CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, Liste, Zone } from '../../components/ui'
import type { DossierConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { missionsReelles, rechargerMissions } from '../../donnees/espacePrestataire'
import { proposerCreneaux, signalerDifficulte, typesDifficulte, type TypeDifficulte } from '../../donnees/missionExterne'

const actives = ['acceptee', 'diagnostic', 'cours', 'suspendue']

/** Migration 0046 : le technicien signale une difficulté ; l'équipe est alertée sur son téléphone et lui répond. */
export function SignalerDifficulte({ d }: { d: DossierConsole }) {
  const notifier = useNotifier()
  const [type, setType] = useState<TypeDifficulte | ''>('')
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  if (!missionsReelles() || !actives.includes(d.statut)) return null
  const liste = d.difficultes ?? []

  const envoyer = async () => {
    if (!type) return setErreur('Choisissez le type de difficulté.')
    if (texte.trim().length < 5) return setErreur('Décrivez la difficulté (5 caractères au moins).')
    setEnvoi(true)
    const probleme = await signalerDifficulte(d.code, type, texte)
    setEnvoi(false)
    if (probleme) return setErreur(probleme)
    setType('')
    setTexte('')
    notifier('Difficulté signalée', 'L’équipe Hud Hud est prévenue. Sa réponse arrive ici et dans votre messagerie.')
    void rechargerMissions()
  }

  return (
    <Carte titre="Signaler une difficulté">
      {liste.map((x) => (
        <div key={x.id} className={styles.cadre}>
          <p className={styles.groupe}>
            <AlertTriangle size={16} aria-hidden="true" />
            <b>{typesDifficulte[x.type]}</b>
            <Badge ton={x.regle_le ? 'succes' : 'attente'}>{x.regle_le ? 'Réglée' : 'Hud Hud est prévenu'}</Badge>
          </p>
          <p>{x.texte}</p>
          <p className={styles.petit}>Signalée le {dateFr(x.le)}</p>
          {x.reponse && <p>Réponse de Hud Hud : {x.reponse}</p>}
        </div>
      ))}
      <p className={styles.petit}>
        Client absent, accès impossible, pièce manquante, danger : prévenez Hud Hud ici. Ne contactez pas le client sans autorisation.
      </p>
      <Liste
        label="Type de difficulté"
        value={type}
        onChange={(e) => {
          setType(e.target.value as TypeDifficulte | '')
          setErreur('')
        }}
      >
        <option value="">Choisir…</option>
        {Object.entries(typesDifficulte).map(([cle, nom]) => (
          <option key={cle} value={cle}>
            {nom}
          </option>
        ))}
      </Liste>
      <Zone
        label="Ce qui se passe"
        rows={2}
        maxLength={800}
        value={texte}
        erreur={erreur}
        onChange={(e) => {
          setTexte(e.target.value)
          setErreur('')
        }}
        placeholder="Ex. : personne au portail depuis 20 minutes."
      />
      <div className={styles.rangee}>
        <Bouton variante="marine" chargement={envoi} onClick={() => void envoyer()}>
          Prévenir Hud Hud
        </Bouton>
      </div>
    </Carte>
  )
}

/** Valeur minimale d'un champ « date et heure » : dans une heure, à l'heure du téléphone. */
function dansUneHeure() {
  const t = new Date(Date.now() + 3600e3 - new Date().getTimezoneOffset() * 60e3)
  return t.toISOString().slice(0, 16)
}

/** Migration 0046 : sur une mission acceptée, avant le départ, le technicien propose jusqu'à 3 créneaux. */
export function CreneauxMission({ d }: { d: DossierConsole }) {
  const notifier = useNotifier()
  const [choix, setChoix] = useState(['', '', ''])
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  if (!missionsReelles() || d.statut !== 'acceptee' || d.enRoute) return null
  const deja = d.creneauxProposes ?? []
  const retenu = deja.find((c) => c.choisi)

  const envoyer = async () => {
    const dates = choix.filter(Boolean)
    if (dates.length === 0) return setErreur('Indiquez au moins un créneau.')
    setEnvoi(true)
    const probleme = await proposerCreneaux(d.code, dates)
    setEnvoi(false)
    if (probleme) return setErreur(probleme)
    setChoix(['', '', ''])
    notifier('Créneaux envoyés', 'L’équipe Hud Hud en choisit un et vous prévient.')
    void rechargerMissions()
  }

  return (
    <Carte titre="Mes disponibilités pour cette mission">
      {deja.length > 0 && (
        <ul className={styles.puces}>
          {deja.map((c) => (
            <li key={c.id} className={styles.groupe}>
              <CalendarClock size={14} aria-hidden="true" />
              {dateFr(c.debut)}
              {c.choisi && <Badge ton="succes">Rendez-vous fixé</Badge>}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.petit}>
        {retenu
          ? 'Hud Hud a fixé le rendez-vous. Vous pouvez encore proposer d’autres créneaux si besoin.'
          : deja.length
            ? 'En attente du choix de Hud Hud. Une nouvelle proposition remplace la précédente.'
            : 'Proposez jusqu’à 3 créneaux : Hud Hud en choisit un et prévient le client.'}
      </p>
      <div className={styles.champs}>
        {choix.map((v, i) => (
          <Champ
            key={i}
            type="datetime-local"
            label={`Créneau ${i + 1}${i ? ' (facultatif)' : ''}`}
            min={dansUneHeure()}
            value={v}
            onChange={(e) => {
              setChoix(choix.map((x, j) => (j === i ? e.target.value : x)))
              setErreur('')
            }}
          />
        ))}
      </div>
      {erreur && (
        <p className={styles.danger} role="alert">
          {erreur}
        </p>
      )}
      <div className={styles.rangee}>
        <Bouton variante="marine" chargement={envoi} onClick={() => void envoyer()}>
          Envoyer mes créneaux
        </Bouton>
      </div>
    </Carte>
  )
}
