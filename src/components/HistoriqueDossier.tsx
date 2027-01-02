import type { Evenement } from '../donnees/console'
import { dateHistorique, phraseHistorique, rolesHistorique, useHistorique, type LigneHistorique } from '../donnees/historique'
import styles from './espaces.module.css'
import { Badge } from './ui'

/**
 * Migration 0040 : l'historique commun d'un dossier, le même pour l'équipe et le technicien.
 * L'équipe voit chaque ligne et qui d'autre la voit ; le technicien ne reçoit que ce qui le concerne.
 * En démonstration (sans serveur), l'ancien historique de l'écran reste affiché.
 */
export function HistoriqueDossier({
  code,
  qui,
  cle,
  secours = [],
  titre,
}: {
  code: string
  qui: 'equipe' | 'technicien'
  /** Change après chaque action sur le dossier : l'historique est alors relu. */
  cle: string
  secours?: Evenement[]
  titre?: string
}) {
  const h = useHistorique(code, qui, cle)
  if (h.etat === 'demo') {
    return (
      <>
        {titre && <h3 className={styles.etiquette}>{`${titre} (${secours.length})`}</h3>}
        {secours.map((e, i) => (
          <div key={i} className={styles.cadre}>
            <p className={styles.entre}>
              <b className={styles.etiquette}>{e.acteur}</b>
              <span className={styles.petit}>{e.date}</span>
            </p>
            <p className={styles.fort}>{e.texte}</p>
          </div>
        ))}
      </>
    )
  }
  return (
    <>
      {titre && <h3 className={styles.etiquette}>{h.etat === 'pret' ? `${titre} (${h.lignes.length})` : titre}</h3>}
      {h.etat === 'chargement' && <p className={styles.discret}>Chargement de l’historique…</p>}
      {h.etat === 'erreur' && <p className={styles.discret}>L’historique n’a pas pu être chargé. Rechargez la page.</p>}
      {h.etat === 'pret' && !h.lignes.length && <p className={styles.discret}>Rien n’est encore noté sur ce dossier.</p>}
      {regrouper(h.lignes).map((groupe) => {
        const l = groupe[0]
        return (
          <div key={l.id} className={styles.cadre}>
            <p className={styles.entre}>
              <b className={styles.etiquette}>
                {l.acteur || rolesHistorique[l.role]}
                {l.acteur && l.role !== 'systeme' && l.acteur !== rolesHistorique[l.role] && (
                  <span className={styles.discret}> · {rolesHistorique[l.role]}</span>
                )}
              </b>
              <span className={styles.petit}>{dateHistorique(l)}</span>
            </p>
            {groupe.map((x) => (
              <div key={x.id} className={styles.entre}>
                <p className={styles.fort}>{phraseHistorique(x)}</p>
                <Audience l={x} qui={qui} />
              </div>
            ))}
          </div>
        )
      })}
    </>
  )
}

/** Une même action écrit souvent deux lignes (l'action et le statut) : une seule carte par personne et par instant. */
function regrouper(lignes: LigneHistorique[]) {
  const groupes: LigneHistorique[][] = []
  for (const l of lignes) {
    const dernier = groupes.at(-1)?.[0]
    if (dernier && dernier.acteur === l.acteur && dernier.role === l.role && Math.abs(Date.parse(l.le) - Date.parse(dernier.le)) <= 5000)
      groupes.at(-1)!.push(l)
    else groupes.push([l])
  }
  return groupes
}

/** Qui d'autre voit la ligne : utile à l'équipe pour savoir ce qui a été dit au client ou au technicien. */
function Audience({ l, qui }: { l: LigneHistorique; qui: 'equipe' | 'technicien' }) {
  if (qui === 'technicien') return l.genre === 'message_client' ? <Badge ton="info">Message envoyé au client</Badge> : null
  return (
    <span className={styles.groupe}>
      {l.vuClient && <Badge ton="info">Vu par le client</Badge>}
      {l.vuTechnicien && <Badge ton="orange">Vu par le technicien</Badge>}
      {!l.vuClient && !l.vuTechnicien && <Badge ton="neutre">Équipe seulement</Badge>}
    </span>
  )
}
