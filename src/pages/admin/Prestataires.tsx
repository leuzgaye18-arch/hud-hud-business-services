import { CircleCheck, CircleX, KeyRound, MessageSquare, Pause, Phone, RotateCcw, Send, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { BadgeDispo, BadgePrestataire, FilMessages, PageConsole, Portrait, versDetail, type Bulle } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, Encart, EtatVide, Filtres, Modale } from '../../components/ui'
import { autoriserCompte, deciderPrestataire, lienWhatsappVers, useAdmin, type CompteGoogle } from '../../donnees/administration'
import { envoyerMessage, experience, type Prestataire } from '../../donnees/console'
import { heureMessage, useFilAdmin, useNonLusAdmin } from '../../donnees/messagerie'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin, useAction } from './commun'

type Onglet = 'tous' | 'attente' | 'valide' | 'suspendu'

/** Figma : « Admin Prestataires » (1325:171829), ses quatre onglets et ses états après décision. */
export function Prestataires() {
  const { prestataires } = useAdmin()
  const nonLus = useNonLusAdmin()
  const [params, setParams] = useSearchParams()
  const onglet = (['attente', 'valide', 'suspendu'].find((o) => o === params.get('liste')) ?? 'tous') as Onglet
  const de = (o: Onglet) => prestataires.filter((p) => o === 'tous' || p.statut === o)
  const visibles = de(onglet)
  const choisi = visibles.find((p) => p.id === params.get('profil')) ?? visibles[0]

  return (
    <PageConsole>
      <EnTeteAdmin>Prestataires</EnTeteAdmin>
      <Filtres<Onglet>
        label="Filtrer les prestataires"
        options={[
          { valeur: 'tous', libelle: `Tous (${de('tous').length})` },
          { valeur: 'attente', libelle: `Candidatures (${de('attente').length})` },
          { valeur: 'valide', libelle: `Validés (${de('valide').length})` },
          { valeur: 'suspendu', libelle: `Suspendus (${de('suspendu').length})` },
        ]}
        valeur={onglet}
        onChange={(liste) => setParams(liste === 'tous' ? {} : { liste }, { replace: true })}
      />
      {!choisi ? (
        <EtatVide icone={Users} titre="Liste vide">
          {onglet === 'suspendu' ? 'Aucun prestataire suspendu pour le moment.' : 'Aucun prestataire dans cette liste.'}
        </EtatVide>
      ) : (
        <div className={styles.partage}>
          <div className={styles.liste}>
            {visibles.map((p) => (
              <button
                key={p.id}
                type="button"
                className={styles.selection}
                aria-pressed={p === choisi}
                onClick={() => {
                  setParams({ ...(onglet !== 'tous' && { liste: onglet }), profil: p.id }, { replace: true })
                  versDetail()
                }}
              >
                <span className={styles.entre}>
                  <span className={styles.groupe}>
                    <Portrait photo={p.photo} nom={p.nom} />
                    <span className={styles.fort}>{p.nom}</span>
                  </span>
                  <BadgePrestataire statut={p.statut} />
                </span>
                <span>
                  {p.specialite} · {p.zone} · {experience(p)}
                </span>
                {Boolean(nonLus[p.id]) && (
                  <Badge ton="orange">
                    {nonLus[p.id]} message{nonLus[p.id] > 1 ? 's' : ''} non lu{nonLus[p.id] > 1 ? 's' : ''}
                  </Badge>
                )}
                <BadgeDispo dispo={p.dispo} />
              </button>
            ))}
          </div>
          <div id="detail" className={styles.detail}>
            <Profil key={choisi.id} p={choisi} />
            {choisi.statut === 'valide' && <MessagerieDirecte key={`m${choisi.id}`} p={choisi} />}
          </div>
        </div>
      )}
    </PageConsole>
  )
}

const memeNumero = (a = '', b = '') => a.replace(/\D/g, '') === b.replace(/\D/g, '')

/** Connexion Google du prestataire : l'équipe relie le compte au profil validé qui porte le même numéro. */
function AccesGoogle({ p }: { p: Prestataire }) {
  const { comptes = [] } = useAdmin()
  const agir = useAction()
  const relie = comptes.find((c) => c.prestataire_id === p.id)
  const enAttente = comptes.filter((c) => !c.prestataire_id && c.role === 'prestataire' && memeNumero(c.telephone, p.telephone))
  if (!relie && (!enAttente.length || p.statut !== 'valide')) return null

  const lier = (c: CompteGoogle, oui: boolean) =>
    void agir(
      () => autoriserCompte(c, oui ? p.id : null),
      oui ? 'Accès autorisé' : 'Accès retiré',
      oui ? `${p.nom} peut se connecter avec ${c.courriel}.` : `${c.courriel} ne peut plus ouvrir l’espace prestataire.`,
    )

  return (
    <div className={styles.gris}>
      <p className={styles.avecIcone}>
        <KeyRound size={14} aria-hidden="true" />
        Connexion avec Google
      </p>
      {relie ? (
        <div className={styles.groupe}>
          <p>
            Autorisée pour <b>{relie.courriel}</b>
          </p>
          <Bouton variante="contour" taille="petit" onClick={() => lier(relie, false)}>
            Retirer l’accès
          </Bouton>
        </div>
      ) : (
        enAttente.map((c) => (
          <div key={c.id} className={styles.groupe}>
            <p>
              {c.nom} · <b>{c.courriel}</b> · même numéro ({c.telephone})
            </p>
            <Bouton variante="succes" taille="petit" onClick={() => lier(c, true)}>
              Autoriser ce compte
            </Bouton>
          </div>
        ))
      )}
      <p className={styles.petit}>Vérifiez par un appel que ce compte appartient bien au prestataire avant de l’autoriser.</p>
    </div>
  )
}

const decisions = {
  valide: {
    icone: CircleCheck,
    verbe: 'Valider',
    bouton: 'Valider la candidature',
    texte: 'Le prestataire sera validé et pourra être proposé pour les missions de sa zone.',
    fait: 'est validé.',
  },
  refuse: {
    icone: CircleX,
    verbe: 'Refuser',
    bouton: 'Refuser la candidature',
    texte: 'La candidature sera refusée. Aucune mission ne sera affectée à ce candidat.',
    fait: 'est refusé.',
  },
  suspendu: {
    icone: Pause,
    verbe: 'Suspendre',
    bouton: 'Suspendre le prestataire',
    texte:
      'Le prestataire ne recevra plus de nouvelles missions et ne sera plus proposé dans l’affectation. Ses missions en cours restent visibles.',
    fait: 'est suspendu.',
  },
} as const
type Decision = keyof typeof decisions

function Profil({ p }: { p: Prestataire }) {
  const agir = useAction()
  const [decision, setDecision] = useState<Decision | null>(null)
  const [motif, setMotif] = useState('')
  const choix = decision && decisions[decision]

  const appliquer = (statut: Prestataire['statut'], texte: string) => {
    void agir(() => deciderPrestataire(p, statut, motif.trim()), 'Décision enregistrée', texte)
    setDecision(null)
    setMotif('')
  }

  return (
    <Carte>
      <div className={styles.profil}>
        <Portrait photo={p.photo} nom={p.nom} taille={56} />
        <div>
          <div className={styles.groupe}>
            <h2 className={styles.h3}>{p.nom}</h2>
            <BadgePrestataire statut={p.statut} />
          </div>
          <p className={`${styles.petit} ${styles.avecIcone}`}>
            <Phone size={14} aria-hidden="true" />
            {p.telephone ?? 'Coordonnées à vérifier'}
            {p.adresse && ` · ${p.adresse}`}
          </p>
        </div>
      </div>
      <div className={styles.champs}>
        <div className={styles.gris}>
          <p>Spécialité & Compétences</p>
          <p>{p.competences}</p>
          <p className={styles.petit}>{p.appareils}</p>
        </div>
        <div className={styles.gris}>
          <p>Zones & Justificatifs</p>
          <p>{p.zones.join(', ')}</p>
          <p className={styles.petit}>{p.justificatifs}</p>
        </div>
      </div>
      {serveurActif && p.statut !== 'refuse' && p.telephone && <MissionsWhatsapp p={p} telephone={p.telephone} />}
      {serveurActif && <AccesGoogle p={p} />}
      <div className={`${styles.cadre} ${styles.groupe}`}>
        {p.statut === 'attente' && (
          <>
            <Bouton variante="succes" onClick={() => setDecision('valide')}>
              Valider la candidature
            </Bouton>
            <Bouton variante="contour" className={styles.danger} onClick={() => setDecision('refuse')}>
              Refuser la candidature
            </Bouton>
          </>
        )}
        {p.statut === 'valide' && (
          <Bouton variante="contour" className={styles.suspension} onClick={() => setDecision('suspendu')}>
            <Pause size={16} aria-hidden="true" />
            Suspendre
          </Bouton>
        )}
        {p.statut === 'suspendu' && (
          <Bouton variante="succes" onClick={() => appliquer('valide', `${p.nom} peut de nouveau recevoir des missions.`)}>
            <RotateCcw size={16} aria-hidden="true" />
            Réactiver
          </Bouton>
        )}
        {p.statut === 'refuse' && (
          <Bouton variante="contour" onClick={() => appliquer('attente', `La candidature de ${p.nom} est à examiner.`)}>
            <RotateCcw size={16} aria-hidden="true" />
            Réexaminer la candidature
          </Bouton>
        )}
      </div>
      {choix && decision && (
        <Modale
          icone={choix.icone}
          titre={`${choix.verbe} ${p.nom} ?`}
          onFermer={() => setDecision(null)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setDecision(null)}>
                Annuler
              </Bouton>
              <Bouton variante={decision === 'valide' ? 'succes' : 'marine'} onClick={() => appliquer(decision, `${p.nom} ${choix.fait}`)}>
                {choix.bouton}
              </Bouton>
            </>
          }
        >
          <p>{choix.texte}</p>
          <Champ
            label="Motif de la décision (optionnel)"
            placeholder="Note interne d’évaluation ou motif de décision"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
        </Modale>
      )}
    </Carte>
  )
}

/** Le prestataire n'a pas encore de compte : on le prévient sur WhatsApp. Le numéro du client n'est jamais écrit d'office. */
function MissionsWhatsapp({ p, telephone }: { p: Prestataire; telephone: string }) {
  const missions = useAdmin().dossiers.filter((d) => d.prestataire === p.id && d.statut === 'sollicite')
  const prenom = p.nom.split(' ')[0]
  return (
    <div className={styles.groupe}>
      {missions.map((d) => (
        <BoutonExterne
          key={d.code}
          href={lienWhatsappVers(
            telephone,
            `Bonjour ${prenom}, Hud Hud vous propose une mission : ${d.service}, ${d.appareil}, ${d.zone} (dossier ${d.code}).${d.instructions ? ` Instructions : ${d.instructions}.` : ''} Pouvez-vous confirmer ?`,
          )}
        >
          Proposer la mission {d.code}
        </BoutonExterne>
      ))}
      {missions.length === 0 && (
        <BoutonExterne href={lienWhatsappVers(telephone, `Bonjour ${prenom}, ici Hud Hud Business Services.`)}>
          Écrire sur WhatsApp
        </BoutonExterne>
      )}
    </div>
  )
}

/** Démonstration : fil de console.ts. Serveur : vrai fil (migration 0014), relu toutes les 15 secondes. */
function MessagerieDirecte({ p }: { p: Prestataire }) {
  const { messages } = useAdmin()
  const notifier = useNotifier()
  const [texte, setTexte] = useState('')
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const reel = useFilAdmin(p.id, serveurActif)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!texte.trim()) return
    if (serveurActif) {
      setEnvoi(true)
      const probleme = await reel.envoyer(texte.trim(), code.trim().toUpperCase())
      setEnvoi(false)
      if (probleme) return setErreur(probleme)
    } else {
      envoyerMessage({ prestataire: p.id, de: 'coordination', code: code.trim().toUpperCase() || undefined, texte: texte.trim() })
      notifier('Message envoyé', 'Votre message a bien été transmis.')
    }
    setTexte('')
  }

  const bulles: Bulle[] = serveurActif
    ? reel.messages.map((m) => ({
        cle: m.id,
        moi: m.de === 'coordination',
        qui: m.de === 'coordination' ? m.auteur || 'Coordination Hud Hud' : p.nom,
        code: m.code,
        quand: heureMessage(m.cree_le),
        texte: m.texte,
      }))
    : messages
        .filter((m) => m.prestataire === p.id)
        .map((m, i) => ({ cle: i, moi: m.de === 'coordination', qui: m.de === 'coordination' ? 'Coordination Hud Hud' : p.nom, code: m.code, texte: m.texte }))

  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <MessageSquare size={16} aria-hidden="true" />
        Messagerie directe avec {p.nom}
      </h2>
      {serveurActif && reel.etat === 'erreur' && (
        <Encart ton="erreur" rond={false}>
          Messages indisponibles pour le moment. Vérifiez votre connexion.
        </Encart>
      )}
      {serveurActif && reel.etat === 'chargement' ? (
        <p className={styles.moyen}>Chargement des messages…</p>
      ) : (
        <FilMessages bulles={bulles} vide="Aucun message pour le moment." />
      )}
      <form className={styles.envoi} data-code="compact" onSubmit={envoyer} noValidate>
        <Champ
          label="Code mission (facultatif)"
          masquerLabel
          autoComplete="off"
          placeholder="Code HH-2026-0040"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setErreur('')
          }}
        />
        <Champ
          label={`Instruction à ${p.nom}`}
          masquerLabel
          autoComplete="off"
          maxLength={2000}
          erreur={erreur}
          placeholder={`Envoyer une instruction à ${p.nom}...`}
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value)
            setErreur('')
          }}
        />
        <Bouton type="submit" disabled={!texte.trim() || envoi}>
          <Send size={16} aria-hidden="true" />
          {envoi ? 'Envoi…' : 'Envoyer'}
        </Bouton>
      </form>
    </Carte>
  )
}
