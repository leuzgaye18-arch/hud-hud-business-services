import { ClipboardCheck, HandCoins, ListChecks, PackageOpen, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { PadSignature } from '../../components/PadSignature'
import { Carte, Case, Champ, Zone } from '../../components/ui'
import { lienWhatsappVers, lireSignatureRestitution, proposerOptions, relancerImpaye, restituer, useAdmin } from '../../donnees/administration'
import { nomMoisFacture } from '../../donnees/atelier'
import { type DossierConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { dateHeure, fcfa } from '../../donnees/format'
import { netDe } from '../../donnees/promo'
import { bonRestitutionRequis, JOURS_IMPAYE, MAX_OPTIONS, optionsEnAttente, type OptionDevis } from '../../donnees/restitution'
import { contact } from '../../mise-en-page/contact'
import { serveurActif } from '../../serveur'
import { useEssai } from './commun'

/** Migration 0031 : 2 ou 3 options de devis ; le client choisit en ligne, le prix devient celui de son choix. */
export function OptionsDevisAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const modifiable = d.statut !== 'terminee' && d.statut !== 'annulee' && !d.paiement && !d.retourDe
  const [ouvert, setOuvert] = useState(false)
  const [options, setOptions] = useState<{ libelle: string; texte: string }[]>(() =>
    d.devisOptions?.length
      ? d.devisOptions.map((o) => ({ libelle: o.libelle, texte: String(o.montant) }))
      : [
          { libelle: 'Pièce compatible', texte: '' },
          { libelle: 'Pièce d’origine', texte: '' },
        ],
  )
  if (!d.devisOptions?.length && !modifiable) return null
  const propres: OptionDevis[] = options.map((o) => ({ libelle: o.libelle.trim(), montant: Number(o.texte) || 0 }))
  const change = (i: number, c: Partial<{ libelle: string; texte: string }>) => setOptions(options.map((o, j) => (j === i ? { ...o, ...c } : o)))

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (
      await essai(
        () => proposerOptions(d, propres),
        'Devis à plusieurs choix envoyé',
        'Le client choisit son option sur son suivi ; le prix et l’acompte suivent son choix.',
      )
    )
      setOuvert(false)
  }

  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <ListChecks size={16} aria-hidden="true" />
        Devis à plusieurs choix
      </p>
      {d.devisOptions?.length ? (
        <>
          <ul className={styles.texteLignes}>
            {d.devisOptions.map((o, i) => (
              <li key={i}>
                {d.devisChoix === i + 1 ? '✔ ' : ''}
                {o.libelle} : <b>{fcfa(o.montant)}</b>
                {d.devisChoix === i + 1 && <span className={styles.vert}> · choisie par le client</span>}
              </li>
            ))}
          </ul>
          <p className={optionsEnAttente(d) ? styles.orange : styles.discret} role="status">
            {optionsEnAttente(d)
              ? 'En attente du choix du client (sur son suivi). Le prix affiché est celui de la 1re option.'
              : d.reponseDevis?.reponse === 'refusee'
                ? 'Le client a refusé toutes les options.'
                : 'Le prix du dossier est celui de l’option choisie.'}
          </p>
        </>
      ) : (
        <p className={styles.discret}>Proposez 2 ou 3 options (par exemple pièce compatible ou d’origine) : le client choisit en ligne.</p>
      )}
      {modifiable && !d.devisChoix && !ouvert && (
        <div className={styles.rangee}>
          <Bouton variante="contour" onClick={() => setOuvert(true)}>
            {d.devisOptions?.length ? 'Modifier les options' : 'Proposer des options'}
          </Bouton>
          {d.devisOptions?.length ? (
            <Bouton variante="contour" onClick={() => void essai(() => proposerOptions(d, []), 'Options retirées', 'Le devis redevient à prix unique.')}>
              Retirer les options
            </Bouton>
          ) : null}
        </div>
      )}
      {ouvert && (
        <form className={styles.envoi} onSubmit={envoyer} noValidate>
          {options.map((o, i) => (
            <div key={i} className={styles.ligneDevis}>
              <Champ label={`Option ${i + 1} : nom`} maxLength={60} value={o.libelle} onChange={(e) => change(i, { libelle: e.target.value })} />
              <Champ
                label={`Option ${i + 1} : prix`}
                inputMode="numeric"
                placeholder="FCFA"
                value={o.texte}
                onChange={(e) => change(i, { texte: e.target.value.replace(/\D/g, '') })}
              />
              {options.length > 2 && (
                <Bouton variante="contour" taille="petit" aria-label={`Retirer l’option ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))}>
                  <Trash2 size={14} aria-hidden="true" />
                </Bouton>
              )}
            </div>
          ))}
          <div className={styles.rangee}>
            {options.length < MAX_OPTIONS && (
              <Bouton variante="contour" taille="petit" onClick={() => setOptions([...options, { libelle: '', texte: '' }])}>
                <Plus size={14} aria-hidden="true" /> Ajouter une option
              </Bouton>
            )}
          </div>
          <div className={styles.rangee}>
            <Bouton type="submit" variante="marine">
              Envoyer les options au client
            </Bouton>
            <Bouton variante="contour" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
          </div>
        </form>
      )}
    </div>
  )
}

/** Migration 0031 : liste de contrôle cochée par le technicien avant de terminer. */
export function ControleAdmin({ d }: { d: DossierConsole }) {
  if (!d.controle?.length) return null
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <ClipboardCheck size={16} aria-hidden="true" />
        Contrôle avant restitution
      </p>
      <ul className={styles.texteLignes}>
        {d.controle.map((c) => (
          <li key={c.point}>
            {c.etat === 'ok' ? <span className={styles.vert}>✔ {c.point}</span> : <span className={styles.orange}>Non vérifiable · {c.point} : {c.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Migration 0031 : bon de restitution (appareil déposé ou livré) signé par le client, ou refus écrit. */
export function BonRestitution({ d }: { d: DossierConsole }) {
  const [ouvert, setOuvert] = useState(false)
  if (!bonRestitutionRequis(d)) return null
  if (!d.restitution && (d.restitue || (d.statut !== 'terminee' && d.statut !== 'annulee'))) return null
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <PackageOpen size={16} aria-hidden="true" />
        Bon de restitution
      </p>
      {d.restitution ? (
        <RestitutionFaite d={d} />
      ) : ouvert ? (
        <FormulaireRestitution d={d} fermer={() => setOuvert(false)} />
      ) : (
        <>
          <p className={styles.discret}>
            Au moment de rendre l’appareil, le client vérifie et signe. Sans ce bon, le dossier ne peut pas passer « rendu au client ».
          </p>
          <Bouton variante="succes" onClick={() => setOuvert(true)}>
            Rendre l’appareil au client
          </Bouton>
        </>
      )}
    </div>
  )
}

function RestitutionFaite({ d }: { d: DossierConsole }) {
  const r = d.restitution!
  const [image, setImage] = useState<string | null | undefined>(r.image ?? (r.nom !== undefined || !r.refus ? (serveurActif ? undefined : null) : null))
  useEffect(() => {
    if (image !== undefined) return
    let actif = true
    void lireSignatureRestitution(d.code).then((i) => actif && setImage(i))
    return () => {
      actif = false
    }
  }, [d.code, image])
  return (
    <>
      <p className={r.refus ? styles.orange : styles.vert} role="status">
        Rendu le {dateFr(r.le)}
        {r.refus ? ` sans signature : ${r.refus}` : ` · signé${r.nom ? ` par ${r.nom}` : ''}`}
        {r.par && ` · remis par ${r.par}`}
      </p>
      <p className={styles.petit}>Accessoires rendus : {r.accessoires.length ? r.accessoires.join(', ') : 'aucun'}</p>
      {!r.refus &&
        (image ? (
          <img src={image} alt={`Signature du bon de restitution ${d.code}`} className={styles.signature} />
        ) : image === undefined ? (
          <p className={styles.discret}>Chargement de la signature…</p>
        ) : null)}
    </>
  )
}

function FormulaireRestitution({ d, fermer }: { d: DossierConsole; fermer: () => void }) {
  const essai = useEssai()
  const prevus = d.depot?.accessoires ?? []
  const [rendus, setRendus] = useState<string[]>(prevus)
  const [signature, setSignature] = useState('')
  const [signataire, setSignataire] = useState(d.client === 'Nom non renseigné' ? '' : d.client)
  const [sans, setSans] = useState(false)
  const [raison, setRaison] = useState('')
  const [erreur, setErreur] = useState('')

  async function valider(e: FormEvent) {
    e.preventDefault()
    if (!sans && !signature) return setErreur('Faites signer le client dans le cadre, ou cochez « Le client refuse de signer ».')
    if (sans && raison.trim().length < 5) return setErreur('Écrivez pourquoi le client ne signe pas (5 caractères au moins).')
    const manque = prevus.filter((a) => !rendus.includes(a))
    if (
      await essai(
        () => restituer(d, sans ? { sansSignature: raison, accessoires: rendus } : { signature, signataire, accessoires: rendus }),
        'Appareil rendu au client',
        manque.length ? `Attention : non rendu${manque.length > 1 ? 's' : ''} : ${manque.join(', ')}.` : 'Le bon de restitution est enregistré.',
      )
    )
      fermer()
  }

  return (
    <form className={styles.envoi} onSubmit={valider} onChange={() => setErreur('')} noValidate>
      {prevus.length > 0 ? (
        <>
          <p className={styles.etiquette}>Accessoires de la fiche de dépôt rendus au client</p>
          {prevus.map((a) => (
            <Case key={a} checked={rendus.includes(a)} onChange={() => setRendus((l) => (l.includes(a) ? l.filter((x) => x !== a) : [...l, a]))}>
              {a}
            </Case>
          ))}
        </>
      ) : (
        <p className={styles.discret}>Aucun accessoire noté sur la fiche de dépôt.</p>
      )}
      {!sans && (
        <>
          <p className={styles.etiquette}>Signature du client</p>
          <PadSignature onChange={setSignature} />
          <Champ label="Nom de la personne qui récupère l’appareil" maxLength={80} value={signataire} onChange={(e) => setSignataire(e.target.value)} />
        </>
      )}
      <Case checked={sans} onChange={(e) => setSans(e.target.checked)}>
        Le client refuse de signer
      </Case>
      {sans && (
        <Zone
          label="Raison (visible par l’équipe seulement)"
          rows={2}
          maxLength={300}
          value={raison}
          onChange={(e) => setRaison(e.target.value)}
          placeholder="Client pressé, appareil vérifié devant lui."
        />
      )}
      {erreur && <p className={styles.orange}>{erreur}</p>}
      <div className={styles.rangee}>
        <Bouton type="submit" variante="succes">
          Valider la restitution
        </Bouton>
        <Bouton variante="contour" onClick={fermer}>
          Annuler
        </Bouton>
      </div>
    </form>
  )
}

/* ---------- Relance des impayés (gérant) ---------- */

type Impaye = { cle: string; titre: string; detail: string; montant: number; depuis: number; telephone: string; message: string; lien: string }

const JOUR = 24 * 3600e3

/** Réparations terminées non payées depuis 7 jours (hors facture mensuelle), factures mensuelles échues (15 jours). */
export function useImpayes(): Impaye[] {
  const { dossiers, facturesMensuelles = [] } = useAdmin()
  const maintenant = Date.now()
  const liste: Impaye[] = []
  for (const d of dossiers) {
    const fin = d.statutLe ?? d.rapportLe
    if (d.statut !== 'terminee' || d.paiement || d.factureMensuelle || !d.tarif || d.retourDe || !fin) continue
    const depuis = maintenant - new Date(fin).getTime()
    if (depuis < JOURS_IMPAYE * JOUR) continue
    const reste = netDe(d) - (d.acompte?.montant ?? 0)
    if (reste <= 0) continue
    liste.push({
      cle: `dossier:${d.code}`,
      titre: `${d.code} · ${d.client}`,
      detail: `${d.appareil} · terminé le ${new Date(fin).toLocaleDateString('fr-FR')}`,
      montant: reste,
      depuis,
      telephone: d.telephone,
      lien: `/admin/dossiers?dossier=${d.code}`,
      message: [
        `Bonjour ${d.client.split(' ')[0]},`,
        `votre ${d.appareil.toLowerCase()} (dossier *${d.code}*) est réparé depuis le ${new Date(fin).toLocaleDateString('fr-FR')}.`,
        `Il reste *${fcfa(reste)}* à régler : par Wave ou Orange Money au ${contact.whatsapp}, ou en espèces à l’atelier.`,
        '',
        'L’équipe Hud Hud Business Services',
      ].join('\n'),
    })
  }
  for (const f of facturesMensuelles) {
    if (f.paiement) continue
    const echeance = new Date(f.emiseLe).getTime() + 15 * JOUR
    if (maintenant < echeance) continue
    liste.push({
      cle: `facture:${f.numero}`,
      titre: `${f.numero} · ${f.entreprise}`,
      detail: `Facture mensuelle de ${nomMoisFacture(f.mois)} · échue le ${new Date(echeance).toLocaleDateString('fr-FR')}`,
      montant: f.montant,
      depuis: maintenant - echeance,
      telephone: f.telephone,
      lien: `/admin/factures-mensuelles/${f.numero}`,
      message: [
        'Bonjour,',
        `la facture *${f.numero}* de ${f.entreprise} (réparations de ${nomMoisFacture(f.mois)}) d’un montant de *${fcfa(f.montant)}* est arrivée à échéance.`,
        `Merci de la régler par Wave, Orange Money au ${contact.whatsapp} ou en espèces.`,
        '',
        'L’équipe Hud Hud Business Services',
      ].join('\n'),
    })
  }
  return liste.sort((a, b) => b.depuis - a.depuis)
}

/** Carte « Impayés » : tableau de bord et Encaissements, gérant seul. */
export function Impayes({ compact = false }: { compact?: boolean }) {
  const { role, relancesImpayes = [] } = useAdmin()
  const essai = useEssai()
  const notifier = useNotifier()
  const liste = useImpayes()
  if (role === 'secretaire' || (compact && !liste.length)) return null
  const total = liste.reduce((s, i) => s + i.montant, 0)
  const aujourdhui = new Date().toDateString()
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <HandCoins size={18} aria-hidden="true" /> Impayés ({liste.length}) · {fcfa(total)}
      </h2>
      <p className={styles.discret}>Réparations terminées et non payées depuis {JOURS_IMPAYE} jours ou plus, factures mensuelles échues.</p>
      {liste.length === 0 ? (
        <p className={styles.vert}>Aucun impayé en retard.</p>
      ) : (
        <ul className={styles.relances}>
          {liste.map((i) => {
            const r = relancesImpayes.find((x) => x.cle === i.cle)
            const relanceAujourdhui = r && new Date(r.le).toDateString() === aujourdhui
            return (
              <li key={i.cle} data-prevenu={relanceAujourdhui || undefined}>
                <div>
                  <Link to={i.lien} className={styles.fort}>
                    {i.titre}
                  </Link>
                  <p className={styles.discret}>
                    {i.detail} · <b>{fcfa(i.montant)}</b> · {Math.floor(i.depuis / JOUR)} j
                    {r && ` · relancé le ${dateHeure(r.le)}${r.fois > 1 ? ` (${r.fois} fois)` : ''}`}
                  </p>
                </div>
                <div className={styles.boutonsLigne}>
                  {serveurActif ? (
                    <BoutonExterne href={lienWhatsappVers(i.telephone, i.message)}>Relancer sur WhatsApp</BoutonExterne>
                  ) : (
                    <Bouton variante="succes" onClick={() => notifier('Démonstration', `Numéro fictif ${i.telephone} : la relance n’est pas envoyée.`, 'info')}>
                      Relancer sur WhatsApp
                    </Bouton>
                  )}
                  <Bouton
                    variante="contour"
                    disabled={relanceAujourdhui}
                    onClick={() => void essai(() => relancerImpaye(i.cle), 'Relance notée', 'La date de la relance s’affiche dans la liste.')}
                  >
                    {relanceAujourdhui ? 'Relancé aujourd’hui' : 'Noter la relance'}
                  </Bouton>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Carte>
  )
}
