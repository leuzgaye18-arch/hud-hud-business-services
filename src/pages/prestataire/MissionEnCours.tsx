import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { choixValides, EditeurPieces, piecesChangees } from '../../components/EditeurPieces'
import { BadgeDossier, PageConsole } from '../../components/espaces'
import { HistoriqueDossier } from '../../components/HistoriqueDossier'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Case, Champ, Encart, EnTetePage, Lignes, Zone } from '../../components/ui'
import { aLAtelier, heure, majDossier, majPrestataire, type DossierConsole } from '../../donnees/console'
import { appliquerPiecesDemo } from '../../donnees/administration'
import { agir, noterPieces, terminerMission, useRapportsEnAttente } from '../../donnees/espacePrestataire'
import { messagesStock, type ChoixPiece } from '../../donnees/stock'
import { etapeDe, lieu, MOI, useMoi } from './moi'
import { Photos } from './photos'
import { PadSignature } from '../../components/PadSignature'
import { AtelierMission } from './AtelierMission'
import { PropositionMission } from './PropositionMission'
import { EquipementMission } from './EquipementMission'
import { SignalerDifficulte } from './SuiviTerrain'
import { FilMission } from './FilMission'
import { controlesPour, type PointControle } from '../../donnees/restitution'
import { fcfa } from '../../donnees/format'

const minutes = (h: string) => {
  const [heures = 0, min = 0] = h.split(' h ').map(Number)
  return heures * 60 + min
}

function dureeEntre(arrivee: string, depart: string) {
  const m = (minutes(depart) - minutes(arrivee) + 1440) % 1440
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

/** La mission de l'adresse, ou la redirection vers l'écran qui correspond à son état. */
function useMission(attendu: 'cours' | 'terminee'): { d: DossierConsole } | { ailleurs: React.ReactElement } {
  const { code = '' } = useParams()
  const d = useMoi().missions.find((m) => m.code === code)
  if (!d) return { ailleurs: <Navigate to="/prestataire/missions/liste" replace /> }
  const etape = etapeDe(d)
  if (attendu === 'cours' && etape === 4) return { ailleurs: <Navigate to={`/prestataire/missions/${code}/terminee`} replace /> }
  if (etape < 3 || (attendu === 'terminee' && etape === 3))
    return { ailleurs: <Navigate to={`/prestataire/missions?dossier=${code}`} replace /> }
  return { d }
}

const fil = (code: string, ...suite: { libelle: string }[]) => [
  { libelle: 'Missions', vers: '/prestataire/missions' },
  suite.length ? { libelle: code, vers: `/prestataire/missions/${code}` } : { libelle: code },
  ...suite,
]

/** Figma : « Prestataire Mission en cours » (1325:173046). */
export function MissionEnCours() {
  const mission = useMission('cours')
  const { reel } = useMoi()
  const notifier = useNotifier()
  if ('ailleurs' in mission) return mission.ailleurs
  const { d } = mission

  async function cocher(i: number) {
    const taches = d.taches.map((t, j): [string, boolean] => (j === i ? [t[0], !t[1]] : t))
    if (!reel) return majDossier(d.code, { taches })
    const probleme = await agir(d.code, 'taches', { taches })
    if (probleme) notifier('Action impossible', probleme, 'erreur')
  }

  return (
    <PageConsole>
      <EnTetePage fil={fil(d.code)} titre={`Mission ${d.code}`}>
        <p>
          {[d.appareil, d.adresse, d.zone, d.creneau].filter(Boolean).join(' · ')}
        </p>
        <BadgeDossier statut={d.statut} />
      </EnTetePage>
      <div className={styles.principal}>
        <div className={styles.colonne}>
          <Carte titre="Tâches de l’intervention">
            {d.taches.map(([nom, faite], i) => (
              <Case
                key={nom}
                checked={faite}
                onChange={() => void cocher(i)}
              >
                {nom}
              </Case>
            ))}
          </Carte>
          <Carte titre="Photos de l’intervention">
            <Photos code={d.code} />
          </Carte>
          {!d.retourDe && <PropositionMission key={`proposition-${d.code}-${d.propositions?.[0]?.statut ?? ''}`} d={d} />}
          <AtelierMission d={d} />
          {reel && <EquipementMission code={d.code} />}
          {reel && <FilMission key={`fil-${d.code}`} code={d.code} />}
          {reel && (
            <Carte titre="Historique de la mission">
              <HistoriqueDossier
                code={d.code}
                qui="technicien"
                cle={`${d.statut}-${d.enRoute}-${d.arrivee ?? ''}-${d.propositions?.[0]?.statut ?? ''}-${d.telephoneAutorise}`}
              />
            </Carte>
          )}
        </div>
        <div className={styles.colonne}>
          <Carte titre="Client">
            <Lignes
              lignes={[
                { nom: 'Téléphone', valeur: d.telephoneAutorise ? d.telephone : 'Sur autorisation' },
                { nom: d.adresse ? 'Adresse' : 'Zone', valeur: lieu(d) },
                { nom: aLAtelier(d) ? 'Début' : 'Arrivée', valeur: d.arrivee ?? 'Non signalée' },
                // Migration 0028 : le technicien sait si le client a validé le prix en ligne.
                // Migration 0042 : sa part une fois le prix confirmé, jamais le prix du client.
                ...(d.maPart !== undefined && !d.retourDe ? [{ nom: 'Votre part', valeur: fcfa(d.maPart), ton: 'succes' as const }] : []),
                ...((d.prixConfirme ?? Boolean(d.tarif)) && !d.retourDe
                  ? [
                      {
                        nom: 'Devis',
                        valeur:
                          d.reponseDevis?.reponse === 'acceptee'
                            ? 'Accepté par le client'
                            : d.reponseDevis?.reponse === 'refusee'
                              ? 'Refusé : attendez la coordination'
                              : 'En attente du client',
                        ton: d.reponseDevis?.reponse === 'acceptee' ? ('succes' as const) : ('attente' as const),
                      },
                    ]
                  : []),
              ]}
            />
          </Carte>
          <Carte>
            <div className={styles.actions}>
              <Bouton to={`/prestataire/missions/${d.code}/rapport`} taille="large">
                Terminer et rédiger le rapport
              </Bouton>
              {/* Migration 0039 : numéro reçu seulement avec l'accord du client et l'autorisation du gérant. */}
              {reel && d.telephoneAutorise ? (
                <>
                  <BoutonExterne variante="contour" href={`tel:${d.telephone.replace(/\s/g, '')}`} target="_self">
                    Appeler le client
                  </BoutonExterne>
                  <BoutonExterne href={`https://wa.me/${d.telephone.replace(/\D/g, '')}`}>Écrire sur WhatsApp</BoutonExterne>
                  <p className={styles.petit}>Contact direct autorisé par Hud Hud pendant cette mission.</p>
                </>
              ) : (
                <Bouton
                  variante="contour"
                  taille="large"
                  disabled={!d.telephoneAutorise}
                  onClick={() => notifier('Démonstration', `Numéro fictif ${d.telephone} : aucun appel n’est lancé.`, 'info')}
                >
                  Appeler le client
                </Bouton>
              )}
              <Bouton to={`/prestataire/messagerie?dossier=${d.code}`} variante="contour" taille="large">
                Écrire à Hud Hud
              </Bouton>
            </div>
          </Carte>
          <SignalerDifficulte d={d} />
        </div>
      </div>
    </PageConsole>
  )
}

/** Figma : « Prestataire Rapport d’intervention » (1325:173118). */
export function Rapport() {
  const mission = useMission('cours')
  const { moi, reel, pieces: catalogue } = useMoi()
  const naviguer = useNavigate()
  const notifier = useNotifier()
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [depart] = useState(heure)
  // Migration 0027 : signature obligatoire pour clôturer, sauf client absent ou refus (raison écrite).
  const [signature, setSignature] = useState('')
  const [signataire, setSignataire] = useState('')
  const [sansSignature, setSansSignature] = useState(false)
  const [raison, setRaison] = useState('')
  // Migration 0046 : réparation complémentaire conseillée.
  const [complementaire, setComplementaire] = useState(() => ('d' in mission ? Boolean(mission.d.rapport?.complementaire) : false))
  // Migration 0031 : contrôle avant restitution, obligatoire pour terminer.
  const [controle, setControle] = useState<(Omit<PointControle, 'etat'> & { etat: PointControle['etat'] | '' })[]>(() =>
    'd' in mission ? controlesPour(mission.d.appareil).map((point) => ({ point, etat: '', note: '' })) : [],
  )
  const [pieces, setPieces] = useState<ChoixPiece[]>(() =>
    'd' in mission ? (mission.d.pieces ?? []).map((p) => ({ piece: p.piece, quantite: p.quantite })) : [],
  )
  const enAttente = useRapportsEnAttente()
  if ('ailleurs' in mission) return mission.ailleurs
  const { d } = mission
  // Migration 0028 : rapport déjà gardé sur le téléphone, en attente de réseau.
  const garde = enAttente.find((r) => r.code === d.code && !r.erreur)
  const duree = d.rapport?.duree || (d.arrivee ? dureeEntre(d.arrivee, depart) : '')

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const texte = (nom: string) => String(champs.get(nom) ?? '').trim()
    const rapport = {
      travaux: texte('travaux'),
      materiel: texte('materiel'),
      duree: texte('duree'),
      observations: texte('observations'),
      difficultes: texte('difficultes'),
      equipements: texte('equipements'),
      complementaire,
      complementaire_texte: complementaire ? texte('complementaire_texte') : '',
      valide: champs.has('valide'),
    }
    const brouillon = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'brouillon'
    if (!brouillon && (!rapport.travaux || !rapport.duree)) {
      setErreur(rapport.travaux ? 'Indiquez la durée de l’intervention.' : 'Décrivez le diagnostic ou les travaux réalisés.')
      return
    }
    if (!brouillon && complementaire && rapport.complementaire_texte.length < 5)
      return setErreur('Précisez la réparation complémentaire conseillée (5 caractères au moins).')
    if (!brouillon && !sansSignature && !signature) return setErreur('Faites signer le client dans le cadre, ou cochez « Client absent ou refus ».')
    if (!brouillon && sansSignature && raison.trim().length < 5) return setErreur('Écrivez pourquoi le client n’a pas signé (5 caractères au moins).')
    if (!brouillon && controle.some((c) => !c.etat)) return setErreur('Cochez chaque point de la liste de contrôle : « Vérifié » ou « Non vérifiable ».')
    if (!brouillon && controle.some((c) => c.etat === 'nv' && c.note.trim().length < 3))
      return setErreur('Pour chaque point non vérifiable, écrivez pourquoi (3 caractères au moins).')
    const verifie = controle.map((c) => ({ point: c.point, etat: c.etat as PointControle['etat'], note: c.etat === 'nv' ? c.note.trim() : '' }))
    if (!choixValides(pieces)) return setErreur('Indiquez une quantité pour chaque pièce, ou retirez la ligne.')
    const signe = { ...(sansSignature ? { sans_signature: raison.trim() } : { signature, signataire: signataire.trim() }), controle: verifie }
    // Migration 0028 : vraie mission clôturée → pièces puis clôture, gardées sur le téléphone si le réseau manque.
    if (reel && !brouillon) {
      setEnvoi(true)
      const resultat = await terminerMission(d.code, piecesChangees(pieces, d.pieces ?? []) ? pieces : undefined, { ...rapport, ...signe })
      setEnvoi(false)
      if (resultat === 'attente') {
        notifier('En attente de réseau', 'Le rapport, la signature et les pièces sont gardés sur ce téléphone. Ils partiront dès le retour du réseau.', 'info')
        // On reste sur la page : sans réseau, l'écran suivant pourrait ne pas se charger.
        return
      }
      if (resultat) return setErreur(resultat)
      return naviguer(`/prestataire/missions/${d.code}/terminee`, { replace: true })
    }
    // Les pièces d'abord : le stock baisse, et une pièce manquante arrête l'envoi avant la fin de la mission.
    if (piecesChangees(pieces, d.pieces ?? [])) {
      setEnvoi(true)
      const probleme = reel ? await noterPieces(d.code, pieces) : messagesStock[appliquerPiecesDemo(d, pieces, moi.nom)] ?? ''
      setEnvoi(false)
      if (probleme) return setErreur(probleme)
    }
    if (reel) {
      setEnvoi(true)
      const probleme = await agir(d.code, brouillon ? 'brouillon' : 'terminer', brouillon ? rapport : { ...rapport, ...signe })
      setEnvoi(false)
      if (probleme) return setErreur(probleme)
      if (brouillon) return notifier('Brouillon enregistré', 'Vous pourrez le compléter plus tard.')
      return naviguer(`/prestataire/missions/${d.code}/terminee`, { replace: true })
    }
    if (brouillon) {
      majDossier(d.code, { rapport })
      notifier('Brouillon enregistré', 'Vous pourrez le compléter plus tard.')
      return
    }
    majDossier(
      d.code,
      {
        rapport,
        depart,
        rapportEnvoye: true,
        statut: 'terminee',
        controle: verifie,
        signature: sansSignature
          ? { refus: raison.trim() }
          : { le: new Date().toISOString(), nom: signataire.trim() || undefined, image: signature },
      },
      sansSignature ? `Rapport envoyé. Mission terminée sans signature du client : ${raison.trim()}` : 'Rapport d’intervention envoyé. Mission terminée.',
      moi.nom,
    )
    majPrestataire(MOI, { terminees: moi.terminees + 1, dispo: 'disponible' })
    naviguer(`/prestataire/missions/${d.code}/terminee`, { replace: true })
  }

  return (
    <PageConsole>
      <EnTetePage fil={fil(d.code, { libelle: 'Rapport' })} titre="Rapport d’intervention">
        Résumez ce qui a été fait. Hud Hud relit le rapport avant de le communiquer au client.
      </EnTetePage>
      <form className={styles.principal} onSubmit={(e) => void soumettre(e)} onChange={() => setErreur('')} noValidate>
        <div className={styles.colonne}>
          <Carte titre="Compte rendu">
            <Lignes
              lignes={[
                { nom: 'Mission', valeur: d.code, code: true },
                { nom: 'Date d’intervention', valeur: d.arrivee ? `Aujourd’hui, arrivée à ${d.arrivee}` : 'Aujourd’hui' },
              ]}
            />
            <Zone
              label="Diagnostic ou travaux réalisés"
              name="travaux"
              defaultValue={d.rapport?.travaux}
              placeholder="Remplacement de la pâte thermique et nettoyage du ventilateur."
            />
            <Champ
              label="Autre matériel utilisé (hors stock)"
              name="materiel"
              defaultValue={d.rapport?.materiel}
              placeholder="1 × Pâte thermique haute conductivité"
            />
            <Champ
              label="Équipements concernés"
              name="equipements"
              defaultValue={d.rapport?.equipements ?? d.appareil}
              placeholder="Imprimante du bureau, onduleur"
            />
            <Champ label="Durée de l’intervention" name="duree" defaultValue={duree} placeholder="2 h 15" />
            <Champ
              label="Recommandations pour le client"
              name="observations"
              defaultValue={d.rapport?.observations}
              placeholder="Conseils d’utilisation ou d’entretien (facultatif)"
            />
            <Zone
              label="Difficultés rencontrées (pour Hud Hud seulement)"
              name="difficultes"
              defaultValue={d.rapport?.difficultes}
              placeholder="Accès, pièce difficile à démonter… (facultatif, jamais montré au client)"
            />
            <Case checked={complementaire} onChange={(e) => setComplementaire(e.target.checked)}>
              Une réparation complémentaire est nécessaire
            </Case>
            {complementaire && (
              <Zone
                label="Réparation complémentaire conseillée"
                name="complementaire_texte"
                defaultValue={d.rapport?.complementaire_texte}
                placeholder="Batterie à remplacer dans les 3 mois"
              />
            )}
            <Case name="valide" defaultChecked={d.rapport?.valide}>
              Le client a validé l’intervention sur place
            </Case>
          </Carte>
          <Carte titre="Signature du client">
            <p className={styles.discret}>
              Obligatoire pour envoyer le rapport. Le client signe pour confirmer l’intervention ; il voit ensuite « Signé le … » dans son suivi.
            </p>
            {!sansSignature && (
              <>
                <PadSignature onChange={setSignature} desactive={envoi} />
                <Champ
                  label="Nom de la personne qui signe (facultatif)"
                  value={signataire}
                  maxLength={80}
                  onChange={(e) => setSignataire(e.target.value)}
                  placeholder="Aïda Sow"
                />
              </>
            )}
            <Case checked={sansSignature} onChange={(e) => setSansSignature(e.target.checked)}>
              Client absent ou refus de signer
            </Case>
            {sansSignature && (
              <Zone
                label="Raison (visible par Hud Hud seulement)"
                value={raison}
                maxLength={300}
                onChange={(e) => setRaison(e.target.value)}
                placeholder="Client absent, appareil remis à son voisin Moussa."
              />
            )}
          </Carte>
          <Carte titre="Contrôle avant restitution">
            <p className={styles.discret}>Obligatoire : vérifiez chaque point devant l’appareil. Le client voit la liste dans son rapport.</p>
            {controle.map((c, i) => (
              <div key={c.point} className={styles.cadre}>
                <div className={styles.pointControle}>
                  <span className={styles.fort}>{c.point}</span>
                  <div className={styles.puces} role="group" aria-label={`Contrôle : ${c.point}`}>
                    {(['ok', 'nv'] as const).map((e) => (
                      <button
                        key={e}
                        type="button"
                        aria-pressed={c.etat === e}
                        onClick={() => setControle((l) => l.map((x, j) => (j === i ? { ...x, etat: e } : x)))}
                      >
                        {e === 'ok' ? 'Vérifié' : 'Non vérifiable'}
                      </button>
                    ))}
                  </div>
                </div>
                {c.etat === 'nv' && (
                  <Champ
                    label={`Pourquoi « ${c.point} » n’est pas vérifiable`}
                    maxLength={120}
                    value={c.note}
                    onChange={(e) => { const note = e.target.value; setControle((l) => l.map((x, j) => (j === i ? { ...x, note } : x))) }}
                    placeholder="Chargeur du client absent"
                  />
                )}
              </div>
            ))}
          </Carte>
          <Carte titre="Pièces du stock utilisées">
            <p className={styles.discret}>Notez les pièces prises à l’atelier : le stock est mis à jour tout seul.</p>
            <EditeurPieces catalogue={catalogue} avant={d.pieces ?? []} valeur={pieces} onChange={setPieces} desactive={envoi} />
          </Carte>
          <Carte titre="Photos jointes">
            <Photos code={d.code} />
          </Carte>
        </div>
        <div className={styles.colonne}>
          <Carte titre="Récapitulatif">
            <Lignes
              lignes={[
                { nom: 'Dossier', valeur: d.code, code: true },
                { nom: aLAtelier(d) ? 'Début' : 'Arrivée', valeur: d.arrivee ?? 'Non signalée' },
                { nom: 'Départ', valeur: depart },
                { nom: 'Tâches', valeur: `${d.taches.filter((t) => t[1]).length} sur ${d.taches.length} faites` },
              ]}
            />
          </Carte>
          <Carte>
            {garde && (
              <Encart ton="attente" rond={false} role="status">
                En attente de réseau : ce rapport est gardé sur le téléphone et partira dès le retour du réseau.
              </Encart>
            )}
            {erreur && (
              <Encart ton="erreur" rond={false} role="alert">
                {erreur}
              </Encart>
            )}
            <div className={styles.actions}>
              <Bouton type="submit" taille="large" chargement={envoi} disabled={Boolean(garde)}>
                Envoyer le rapport
              </Bouton>
              <Bouton type="submit" name="action" value="brouillon" variante="contour" taille="large" disabled={envoi}>
                Enregistrer le brouillon
              </Bouton>
              <Bouton to={`/prestataire/missions/${d.code}`} variante="contour" taille="large">
                Retour à la mission
              </Bouton>
            </div>
          </Carte>
        </div>
      </form>
    </PageConsole>
  )
}

/** Figma : « Prestataire Mission terminée » (1325:173189). */
export function MissionTerminee() {
  const mission = useMission('terminee')
  const { moi } = useMoi()
  if ('ailleurs' in mission) return mission.ailleurs
  const { d } = mission
  return (
    <PageConsole>
      <EnTetePage fil={fil(d.code)} titre="Mission terminée">
        <p>Merci {moi.nom.split(' ')[0]}, le rapport a bien été envoyé.</p>
        <BadgeDossier statut={d.statut} />
      </EnTetePage>
      <Carte>
        <span className={styles.coche} aria-hidden="true">
          <Check size={32} strokeWidth={3} />
        </span>
        <h2 className={styles.h3}>Rapport envoyé</h2>
        <Lignes
          lignes={[
            { nom: 'Dossier', valeur: d.code, code: true },
            { nom: 'Durée', valeur: d.rapport?.duree ?? 'Non renseignée' },
            {
              nom: 'Rapport',
              valeur:
                d.rapportControle === 'valide'
                  ? 'Validé par Hud Hud et communiqué au client'
                  : d.rapportControle === 'a_completer'
                    ? 'À compléter : voir votre tableau de bord'
                    : 'Envoyé à Hud Hud, qui le relit avant de le communiquer au client',
            },
          ]}
        />
        {/* Migration 0046 : les informations du client ne restent pas chez le technicien après la mission. */}
        {d.infosMasquees === 'mission_close' && (
          <Encart>
            Les informations du client (description, adresse, notes du dossier) ont été effacées 7 jours après la fin de la mission, pour
            les protéger. Vous gardez le code, l’appareil, votre rapport et votre part.
          </Encart>
        )}
        <Encart ton="succes">Le client sera invité à noter votre intervention.</Encart>
        <div className={styles.groupe}>
          <Bouton to="/prestataire/missions/liste">Retour aux missions</Bouton>
          <Bouton to="/prestataire/historique" variante="contour">
            Voir l’historique
          </Bouton>
        </div>
      </Carte>
    </PageConsole>
  )
}
