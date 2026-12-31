import { BadgeDispo, BadgePrestataire, Portrait } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Encart } from '../../components/ui'
import { experience, useConsole, type DossierConsole } from '../../donnees/console'
import { useEspacePrestataire, type VisiteTechnicien } from '../../donnees/espacePrestataire'
import type { PieceAtelier } from '../../donnees/stock'
import { progression, type ObjectifTechnicien } from '../../donnees/objectifs'
import { jourIso } from '../../donnees/dates'
import { acompteDuDossier, acompteEnAttente } from '../../donnees/atelier'

/** Compte de démonstration (identifiant et mot de passe) : Moussa Diop et ses missions d'exemple. */
export const MOI = 'moussa'

/**
 * Le prestataire et ses missions. Connecté avec Google : ses vraies missions (reel non nul).
 * Sinon : la démonstration de console.ts.
 */
export function useMoi() {
  const etat = useConsole()
  const reel = useEspacePrestataire()
  if (reel)
    return { ...etat, moi: reel.moi, missions: reel.missions, pieces: reel.pieces, visites: reel.visites, objectif: reel.objectif, conges: reel.conges ?? [], reel }
  const trouve = etat.prestataires.find((p) => p.id === MOI)!
  // Migration 0030 : notes du dossier et acompte attendu, comme les renvoie mes_missions.
  const missions = etat.dossiers
    .filter((d) => d.prestataire === MOI)
    .map((d) => ({
      ...d,
      notes: (etat.notes ?? []).filter((n) => n.code === d.code).map((n) => ({ ...n, moi: n.role === 'technicien' && n.auteur === trouve.nom })),
      acompteAttendu: acompteEnAttente(d, acompteDuDossier(d, etat.clientsMensuels ?? [], false)) || undefined,
      // Migration 0031 : comme mes_missions.
      optionChoisie: d.devisChoix ? d.devisOptions?.[d.devisChoix - 1]?.libelle : undefined,
      optionsEnAttente: Boolean(d.devisOptions?.length && !d.devisChoix) || undefined,
      // Migration 0032 : ses propositions de pièces récupérables, comme mes_missions.
      recuperees: (etat.piecesRecuperees ?? [])
        .filter((r) => r.code === d.code && r.par === trouve.nom)
        .map(({ id, nom, quantite, note, statut, le }) => ({ id, nom, quantite, note, statut, le })),
      // Migration 0037 : ses propositions techniques, sans prix, comme mes_missions.
      propositions: (etat.propositionsDevis ?? [])
        .filter((p) => p.code === d.code)
        .map(({ id, constat, materiel, statut, note, le, decideLe }) => ({ id, constat, materiel, statut, note, le, decideLe })),
    }))
  // Démonstration : mêmes calculs que le serveur (part des réparations encaissées, versements notés par l'équipe).
  const versementsRecus = (etat.versements ?? []).filter((v) => v.prestataire === MOI)
  const moi = {
    ...trouve,
    gagne: missions.reduce((s, d) => s + (d.partPrestataire ?? 0), 0),
    recu: versementsRecus.reduce((s, v) => s + v.montant, 0),
    versementsRecus,
  }
  const pieces: PieceAtelier[] = (etat.pieces ?? [])
    .filter((p) => p.actif)
    .map(({ id, nom, categorie, quantite }) => ({ id, nom, categorie, quantite }))
  const visites: VisiteTechnicien[] = (etat.contrats ?? []).flatMap((c) =>
    c.visites
      .filter((v) => v.prestataire === MOI && v.statut !== 'annulee')
      .map((v) => ({
        id: v.id,
        mois: v.mois,
        prevueLe: v.prevueLe,
        statut: v.statut,
        compteRendu: v.compteRendu,
        faiteLe: v.faiteLe,
        entreprise: c.entreprise,
        formule: c.formule,
        contact: c.nom,
        adresse: c.adresse,
        note: c.note,
      })),
  )
  // Migration 0028 : l'objectif du mois et la progression, calculés comme le serveur.
  const mois = jourIso().slice(0, 7)
  const fixe = (etat.objectifs ?? []).find((o) => o.prestataire === MOI && o.mois.startsWith(mois))
  const objectif: ObjectifTechnicien | undefined = fixe && { ...fixe, ...progression(etat.dossiers, MOI, mois) }
  const conges = (etat.conges ?? []).filter((c) => c.prestataire === MOI)
  return { ...etat, moi, missions, pieces, visites, objectif, conges, reel: null }
}

/** « Zone (adresse) » quand l'adresse est connue ; les vraies missions ne donnent que la zone. */
export const lieu = (d: DossierConsole) => (d.adresse ? `${d.adresse}, ${d.zone}` : d.zone)

/** 1 Réponse, 2 Déplacement, 3 Intervention, 4 Rapport. */
export const etapeDe = (d: DossierConsole) =>
  d.statut === 'sollicite' ? 1 : d.statut === 'acceptee' ? 2 : d.statut === 'terminee' ? 4 : 3

/** Figma : en-tête « Moussa Diop · Validé · Disponible », commun à cinq écrans. */
export function EnTeteProfil({ page }: { page: string }) {
  const { moi } = useMoi()
  return (
    <>
      <h1 className="visuellement-cache">{page}</h1>
      <div className={styles.profil}>
        <Portrait photo={moi.photo} nom={moi.nom} taille={44} />
        <div>
          <div className={styles.groupe}>
            <p className={styles.h3}>{moi.nom}</p>
            <BadgePrestataire statut={moi.statut} />
            <BadgeDispo dispo={moi.dispo} />
          </div>
          <p className={styles.moyen}>
            {[moi.specialite, moi.zone, experience(moi)].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      {moi.statut === 'suspendu' && (
        <Encart ton="attente" rond={false}>
          Votre profil est suspendu : vous ne recevez plus de nouvelles missions. Écrivez à la coordination pour en savoir plus.
        </Encart>
      )}
    </>
  )
}
