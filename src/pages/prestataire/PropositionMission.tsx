import { FileText } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, Zone } from '../../components/ui'
import { ecrire, etatConsole, type DossierConsole } from '../../donnees/console'
import { messagesDevis, statutsProposition, type StatutProposition } from '../../donnees/devis'
import { proposerDevisMission } from '../../donnees/espacePrestataire'
import { dateHeure } from '../../donnees/format'
import { useMoi } from './moi'

const tons: Record<StatutProposition, 'orange' | 'attente' | 'succes' | 'neutre'> = {
  attente: 'orange',
  correction: 'attente',
  validee: 'succes',
  refusee: 'neutre',
}

/**
 * Migration 0037 (Figma « Proposition technique ») : le technicien décrit ce qu'il a constaté et le matériel nécessaire.
 * Jamais de prix : Hud Hud le fixe, vérifie et l'envoie au client.
 */
export function PropositionMission({ d }: { d: DossierConsole }) {
  const { reel, moi } = useMoi()
  const notifier = useNotifier()
  const liste = d.propositions ?? []
  const enAttente = liste.find((p) => p.statut === 'attente')
  const [constat, setConstat] = useState(enAttente?.constat ?? '')
  const [materiel, setMateriel] = useState(enAttente?.materiel ?? '')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const ouverte = ['affectee', 'diagnostic', 'cours', 'suspendue'].includes(d.statut)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    const c = constat.trim()
    if (c.length < 5 || c.length > 1500) return setErreur(messagesDevis.constat_requis)
    if (materiel.trim().length > 1000) return setErreur('Le matériel tient en 1 000 caractères au plus.')
    setErreur('')
    setEnvoi(true)
    let probleme = ''
    if (reel) probleme = await proposerDevisMission(d.code, c, materiel)
    else {
      // Démonstration : comme prestataire_proposer_devis, une seule proposition à l'étude par dossier.
      const etat = etatConsole()
      const autres = (etat.propositionsDevis ?? []).filter((p) => !(p.code === d.code && p.statut === 'attente'))
      ecrire({
        propositionsDevis: [
          { id: enAttente?.id ?? `pd${Date.now()}`, code: d.code, appareil: d.appareil, par: moi.nom, constat: c, materiel: materiel.trim(), statut: 'attente', note: '', le: new Date().toISOString() },
          ...autres,
        ],
      })
    }
    setEnvoi(false)
    if (probleme) return notifier('Proposition non envoyée', probleme, 'erreur')
    notifier('Proposition envoyée', 'Hud Hud fixe le prix et le vérifie avant de l’envoyer au client.', 'succes')
  }

  return (
    <Carte titre="Proposition technique">
      <p className={styles.petit}>
        Décrivez ce que vous avez constaté et le matériel à prévoir. Hud Hud fixe le prix et vérifie la proposition avant de l’envoyer au client.
      </p>
      {liste.length > 0 && (
        <ul className={styles.relances}>
          {liste.map((p) => (
            <li key={p.id}>
              <div>
                <p className={styles.fort}>{p.constat}</p>
                {p.materiel && <p className={styles.discret}>Matériel : {p.materiel}</p>}
                {p.note && (
                  <p className={p.statut === 'correction' ? styles.orange : styles.discret}>
                    Hud Hud : {p.note}
                  </p>
                )}
                <p className={styles.discret}>Envoyée le {dateHeure(p.le)}</p>
              </div>
              <Badge ton={tons[p.statut]}>{statutsProposition[p.statut]}</Badge>
            </li>
          ))}
        </ul>
      )}
      {ouverte && (
        <form className={styles.envoi} onSubmit={envoyer} noValidate>
          <p className={`${styles.etiquette} ${styles.avecIcone}`}>
            <FileText size={14} aria-hidden="true" /> {enAttente ? 'Modifier la proposition à l’étude' : 'Nouvelle proposition'}
          </p>
          <Zone
            label="Constat"
            maxLength={1500}
            value={constat}
            onChange={(e) => setConstat(e.target.value)}
            placeholder="Ex : connecteur de charge oxydé, carte mère saine après nettoyage"
            erreur={erreur}
          />
          <Champ
            label="Matériel proposé (facultatif)"
            maxLength={1000}
            value={materiel}
            onChange={(e) => setMateriel(e.target.value)}
            placeholder="Ex : connecteur de charge DC"
          />
          <Bouton type="submit" variante="marine" disabled={envoi}>
            {enAttente ? 'Mettre à jour la proposition' : 'Envoyer à Hud Hud'}
          </Bouton>
        </form>
      )}
    </Carte>
  )
}
