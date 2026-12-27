import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import logoBlanc from '../../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../../assets/logo/horizontal-couleur.svg'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Page, type Ton } from '../../components/ui'
import { dateLongue, fcfa, milliers } from '../../donnees/format'
import { dateFr } from '../../donnees/dates'
import { Chargement } from '../../components/Chargement'
import { factureEnRetard, moyensContrat, periodeFr, rythmes, type FactureContrat, type Rythme } from '../../donnees/contrats'
import { useCommandesClient, useEspaceClient } from '../../donnees/espaceClient'
import { fraisDe, libelles, lieuDe, nomMoyen, sousTotal, totalCommandeClient } from '../../donnees/magasin'
import { contact } from '../../mise-en-page/contact'
import { ImageTheme } from '../../theme/ImageTheme'
import { dossiers, libelleRemise, moyensRecu, phraseSignature, totalLignes, typesLigne, type Dossier } from '../../donnees/dossiers'
import { consulterDossier, serveurActif } from '../../serveur'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'
import { NoteDemo } from './NoteDemo'

/** Figma : « Client Facture » (1325:170123) et ses variantes retrait, installation, à la remise. */
export function FactureCommande() {
  const { numero = '' } = useParams()
  const { commandes, chargement } = useCommandesClient()
  const c = commandes.find((x) => x.numero === numero)
  if (!c) return chargement ? <Chargement /> : <PageIntrouvable />

  const { livraison: l, articles } = c
  const { nom, frais, total: nomTotal } = libelles[l.mode]
  const remise = c.moyen === 'remise'
  const installation = l.mode === 'installation'
  const [etat, ton] = c.statut === 'annulee' ? ['Annulée', 'neutre'] : remise ? ['À régler', 'attente'] : ['Payée', 'succes']

  return (
    <DocumentFacture
      numero={c.facture}
      demo={!c.transmise}
      fictive={!c.transmise}
      fil={[{ libelle: 'Commandes', vers: '/client/commandes' }]}
      date={c.date}
      etat={etat}
      ton={ton as Ton}
      client={[l.nom, l.telephone, l.mode === 'retrait' ? 'Dakar' : `${l.zone}, Dakar`].join('\n')}
      origine={['Commande', [c.numero, nom, l.creneau.replace(' · ', ' ')].join('\n')]}
      paiement={[nomMoyen(c), remise ? 'À régler à la remise' : `Réglé le ${dateLongue(c.date)}`].join('\n')}
      lignes={[
        ...articles.map((a) => ({
          nom: a.nom,
          detail: a.detail,
          qte: a.qte,
          prix: milliers(a.prix),
          total: milliers(a.prix * a.qte),
        })),
        ...(c.remise
          ? [{ nom: `Code ${c.remise.code}`, detail: 'Remise sur les articles', qte: 1, prix: `−${milliers(c.remise.montant)}`, total: `−${milliers(c.remise.montant)}` }]
          : []),
        {
          nom,
          detail: lieuDe(l),
          qte: 1,
          prix: installation ? frais : milliers(fraisDe(l.mode)),
          total: installation ? frais : milliers(fraisDe(l.mode)),
        },
      ]}
      sommes={[
        ['Sous-total', fcfa(sousTotal(articles))],
        ...(c.remise ? [[`Code ${c.remise.code}`, `− ${fcfa(c.remise.montant)}`] as [string, string]] : []),
        [l.mode === 'domicile' ? 'Livraison' : nom, frais],
      ]}
      total={[nomTotal, fcfa(totalCommandeClient(c))]}
    />
  )
}

/** Facture du dossier HH-2026-0036, présente dans la maquette « Mes factures ». */
export function FactureDossier() {
  return (
    <DocumentFacture
      numero="FAC-2026-0102"
      fictive
      fil={[{ libelle: 'Factures', vers: '/client/factures' }]}
      date="2026-11-20T10:00:00"
      etat="Payée"
      ton="succes"
      client={'Awa Mbaye\n+221 77 410 33 90\nPlateau, Dakar'}
      origine={['Dossier', 'HH-2026-0036\nRéparation de téléphones']}
      paiement={'Réglé le 20 novembre 2026'}
      lignes={[
        {
          nom: 'Réparation de téléphone',
          detail: 'Remplacement bloc écran complet, pièce et main-d’œuvre',
          qte: 1,
          prix: '28 000',
          total: '28 000',
        },
      ]}
      sommes={[]}
      total={['Total TTC', '28 000 FCFA']}
    />
  )
}

/** Reçu d'une intervention encaissée (migration 0022), ouvert depuis la page de suivi avec le code du dossier. */
export function RecuIntervention() {
  const { code = '' } = useParams()
  const demande = code.toUpperCase()
  const demo = dossiers.find((d) => d.code === demande)
  const [serveur, setServeur] = useState<Dossier | null | undefined>(demo || !serveurActif ? null : undefined)
  useEffect(() => {
    if (demo || !serveurActif) return
    let actif = true
    consulterDossier(demande)
      .then((r) => actif && setServeur(r?.dossier ?? null))
      .catch(() => actif && setServeur(null))
    return () => {
      actif = false
    }
  }, [demande, demo])
  const d = demo ?? serveur
  if (d === undefined) return <Chargement />
  const r = d?.recu
  if (!d || !r) return <PageIntrouvable />

  const f = r.fraisLivraison
  const total = r.montant + (f?.montant ?? 0)
  // Migration 0026 : r.montant est déjà le montant payé, remise déduite.
  const remise = d.remise && d.remise.montant > 0 ? d.remise : undefined
  const brut = r.montant + (remise?.montant ?? 0)
  const zone = d.lieu.split(' · ')[0]
  return (
    <DocumentFacture
      genre="Reçu"
      numero={r.numero}
      demo={Boolean(demo)}
      fil={[{ libelle: 'Suivi', vers: `/client/suivi/${d.code}` }]}
      date={r.le}
      etat="Payé"
      ton="succes"
      client={`Client Hud Hud\n${zone}, Dakar`}
      origine={['Dossier', [d.code, d.objet, ...(d.signature ? [`Bon d’intervention : ${phraseSignature(d.signature, (iso) => dateLongue(iso))}`] : [])].join('\n')]}
      paiement={[
        // Migration 0030 : l'acompte versé avant la réparation fait partie du total payé.
        ...(d.acompte?.le
          ? [
              `Acompte ${fcfa(d.acompte.montant)} : ${d.acompte.moyen ? moyensRecu[d.acompte.moyen] : 'reçu'}, le ${dateLongue(d.acompte.le)}`,
              `Solde ${fcfa(r.montant - d.acompte.montant)} : ${moyensRecu[r.moyen]}, le ${dateLongue(r.le)}`,
            ]
          : [`Intervention : ${moyensRecu[r.moyen]}, le ${dateLongue(r.le)}`]),
        ...(f ? [`Livraison aller : ${moyensRecu[f.moyen]}, le ${dateLongue(f.le)}`] : []),
      ].join('\n')}
      lignes={[
        // Migration 0029 : le devis détaillé remplace la ligne unique quand il existe.
        ...(d.lignes?.length && totalLignes(d.lignes) === brut
          ? d.lignes.map((l) => ({ nom: l.libelle, detail: `${typesLigne[l.type]} · ${d.objet}`, qte: 1, prix: milliers(l.montant), total: milliers(l.montant) }))
          : [{ nom: d.objet, detail: 'Intervention, pièces et main-d’œuvre (montant confirmé)', qte: 1, prix: milliers(brut), total: milliers(brut) }]),
        ...(remise
          ? [{ nom: libelleRemise(remise), detail: 'Remise déduite du montant confirmé', qte: 1, prix: `−${milliers(remise.montant)}`, total: `−${milliers(remise.montant)}` }]
          : []),
        ...(f
          ? [{ nom: 'Livraison aller', detail: 'Récupération de l’appareil par le livreur', qte: 1, prix: milliers(f.montant), total: milliers(f.montant) }]
          : []),
        ...(d.mode === 'livraison'
          ? [{ nom: 'Retour à domicile', detail: 'Offert par Hud Hud', qte: 1, prix: 'Offert', total: '0' }]
          : []),
      ]}
      sommes={[
        ...(remise ? ([['Montant confirmé', fcfa(brut)], [libelleRemise(remise), `− ${fcfa(remise.montant)}`]] as [string, string][]) : []),
        ...(f ? ([['Intervention', fcfa(r.montant)], ['Livraison aller', fcfa(f.montant)]] as [string, string][]) : []),
      ]}
      total={['Total payé', fcfa(total)]}
      mention={`Merci de votre confiance. ${
        d.garantie?.mois
          ? `Garantie jusqu’au ${dateFr(d.garantie.jusquAu, false).replace(/^\w/, (c) => c.toLowerCase())} (${d.garantie.mois} mois) : en cas de problème, signalez-le depuis votre suivi, sans frais.`
          : 'L’intervention est couverte par la garantie Hud Hud indiquée dans votre rapport.'
      } Une question sur ce reçu ? Écrivez-nous sur WhatsApp au ${contact.whatsapp}.`}
    />
  )
}

/** Migration 0024 : facture d'une échéance de contrat d'entretien (espace client et administration). */
export function DocumentFactureContrat({
  c,
  f,
  fil,
  console: depuisConsole = true,
}: {
  c: { formule: string; entreprise?: string | null; nom: string; telephone: string; adresse: string; rythme: Rythme }
  f: Omit<FactureContrat, 'id'>
  fil: { libelle: string; vers?: string }[]
  /** Ouverte depuis l'administration : pas de lien « Mon Espace ». */
  console?: boolean
}) {
  const prix = f.mois === 12 ? Math.round(f.montant / 11) : Math.round(f.montant / f.mois)
  const echeance = new Date(`${f.debut}T12:00:00`)
  echeance.setDate(echeance.getDate() + 10)
  const [etat, ton]: [string, Ton] = f.paiement ? ['Payée', 'succes'] : factureEnRetard(f) ? ['En retard', 'erreur'] : ['À régler', 'attente']
  return (
    <DocumentFacture
      numero={f.numero}
      racine={!depuisConsole}
      fil={fil}
      date={f.emiseLe}
      etat={etat}
      ton={ton}
      client={[c.entreprise, c.nom, c.telephone, c.adresse || 'Dakar'].filter(Boolean).join('\n')}
      origine={['Contrat d’entretien', `${c.formule}\n${periodeFr(f)}`]}
      paiement={
        f.paiement
          ? `${moyensContrat[f.paiement.moyen]}, le ${dateLongue(f.paiement.le)}`
          : `À régler avant le ${dateLongue(echeance.toISOString())}\nWave, Orange Money, espèces ou virement`
      }
      lignes={[
        {
          nom: `Contrat d’entretien ${c.formule}`,
          detail: `Visites préventives et interventions prioritaires · ${periodeFr(f)}`,
          qte: f.mois,
          prix: milliers(prix),
          total: milliers(prix * f.mois),
        },
        ...(f.mois === 12 ? [{ nom: 'Mois offert', detail: 'Paiement annuel : 12 mois pour le prix de 11', qte: 1, prix: `-${milliers(prix)}`, total: `-${milliers(prix)}` }] : []),
      ]}
      sommes={f.mois === 12 ? [['12 mois', fcfa(prix * 12)], ['Mois offert', `-${fcfa(prix)}`]] : []}
      total={[f.paiement ? 'Total payé' : 'Total à payer', fcfa(f.montant)]}
      mention={`Merci de votre confiance. Paiement ${rythmes[c.rythme].nom.toLowerCase()} (${rythmes[c.rythme].detail}). Une question sur cette facture ? Écrivez-nous sur WhatsApp au ${contact.whatsapp}.`}
    />
  )
}

/** Migration 0030 : facture mensuelle d'une entreprise (réparations terminées dans le mois), imprimée par le gérant. */
export function DocumentFactureMensuelle({
  f,
  lignes,
  fil,
}: {
  f: { numero: string; entreprise: string; telephone: string; mois: string; montant: number; emiseLe: string; paiement?: { moyen: keyof typeof moyensRecu; le: string } }
  lignes: { code: string; objet: string; montant: number; fin?: string }[]
  fil: { libelle: string; vers?: string }[]
}) {
  const mois = new Date(`${f.mois.slice(0, 7)}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  const echeance = new Date(f.emiseLe)
  echeance.setDate(echeance.getDate() + 15)
  return (
    <DocumentFacture
      numero={f.numero}
      racine={false}
      fil={fil}
      date={f.emiseLe}
      etat={f.paiement ? 'Payée' : 'À régler'}
      ton={f.paiement ? 'succes' : 'attente'}
      client={[f.entreprise, f.telephone].join('\n')}
      origine={['Facture mensuelle', `Réparations terminées en ${mois}\n${lignes.length} dossier(s)`]}
      paiement={
        f.paiement
          ? `${moyensRecu[f.paiement.moyen]}, le ${dateLongue(f.paiement.le)}`
          : `À régler avant le ${dateLongue(echeance.toISOString())}\nWave, Orange Money ou espèces`
      }
      lignes={lignes.map((l) => ({
        nom: `${l.code} · ${l.objet}`,
        detail: l.fin ? `Terminé le ${dateLongue(l.fin)}` : 'Réparation terminée',
        qte: 1,
        prix: milliers(l.montant),
        total: milliers(l.montant),
      }))}
      sommes={[]}
      total={[f.paiement ? 'Total payé' : 'Total à payer', fcfa(f.montant)]}
      mention={`Merci de votre confiance. Chaque dossier garde sa garantie et son rapport d’intervention. Une question sur cette facture ? Écrivez-nous sur WhatsApp au ${contact.whatsapp}.`}
    />
  )
}

/** Facture de contrat dans l'espace du client connecté. */
export function FactureContratClient() {
  const { numero = '' } = useParams()
  const espace = useEspaceClient()
  if (espace?.etat === 'chargement') return <Chargement />
  const b = espace?.etat === 'pret' ? espace.espace.abonnements.find((x) => x.contrat?.factures.some((f) => f.numero === numero)) : undefined
  const f = b?.contrat?.factures.find((x) => x.numero === numero)
  if (!b?.contrat || !f) return <PageIntrouvable />
  return (
    <DocumentFactureContrat
      console={false}
      c={{ ...b.contrat, formule: b.formule, entreprise: b.entreprise }}
      f={f}
      fil={[{ libelle: 'Factures', vers: '/client/factures' }]}
    />
  )
}

type Props = {
  /** Reçu d'intervention : mêmes rubriques, autres intitulés, ouvert depuis le suivi. */
  genre?: 'Facture' | 'Reçu'
  /** Faux : pas de lien « Mon Espace » en tête (administration). */
  racine?: boolean
  mention?: string
  numero: string
  /** Commande simulée : l'avertissement figure aussi sur la facture imprimée. */
  demo?: boolean
  /** Facture d’exemple : seule à porter les numéros d’entreprise de la maquette. */
  fictive?: boolean
  fil: { libelle: string; vers?: string }[]
  date: string
  etat: string
  ton: Ton
  client: string
  origine: [string, string]
  paiement: string
  lignes: { nom: string; detail: string; qte: number; prix: string; total: string }[]
  sommes: [string, string][]
  total: [string, string]
}

function DocumentFacture({ genre = 'Facture', racine = true, mention, numero, demo, fictive, fil, date, etat, ton, client, origine, paiement, lignes, sommes, total }: Props) {
  const recu = genre === 'Reçu'
  const courriel = `mailto:?subject=${encodeURIComponent(`${genre} ${numero} · Hud Hud Business Services`)}&body=${encodeURIComponent(
    `${genre} ${numero} du ${dateLongue(date)}\n${total[0]} : ${total[1]}\nStatut : ${etat}`,
  )}`
  return (
    <Page serre>
      <EnTetePage
        fil={[...(recu || !racine ? [] : [{ libelle: 'Mon Espace', vers: '/client/espace' }]), ...fil, { libelle: genre }]}
        titre={`${genre} ${numero}`}
        actions={
          <>
            <Bouton variante="contour" taille="large" onClick={() => print()}>
              Imprimer
            </Bouton>
            <a className={styles.courriel} href={courriel}>
              Envoyer par e-mail
            </a>
            <Bouton taille="large" onClick={() => print()}>
              Télécharger le PDF
            </Bouton>
          </>
        }
      />
      <Carte className={styles.facture}>
        {demo && <NoteDemo />}
        <div className={styles.factureHaut}>
          <div>
            <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="" />
            <b>Hud Hud Business Services</b>
            <p>{contact.adresse}</p>
            <p>
              {contact.telephone} · {contact.courriel}
            </p>
            {/* Numéros fictifs de la maquette : à remplacer par les vrais, puis à afficher sur toutes les factures. */}
            {fictive && <p>NINEA : 008 547 132 1 · RCCM : SN-DKR-2025-A-0932</p>}
          </div>
          <div>
            <p className={styles.surtitre}>{recu ? 'Reçu de paiement' : 'Facture'}</p>
            <p className={styles.numero}>{numero}</p>
            <p>
              {recu ? 'Émis' : 'Émise'} le {dateLongue(date)}
            </p>
            <Badge ton={ton}>{etat}</Badge>
          </div>
        </div>
        <hr />
        <dl className={styles.parties}>
          <div>
            <dt>{recu ? 'Client' : 'Facturé à'}</dt>
            <dd>{client}</dd>
          </div>
          <div>
            <dt>{origine[0]}</dt>
            <dd>{origine[1]}</dd>
          </div>
          <div>
            <dt>Paiement</dt>
            <dd>{paiement}</dd>
          </div>
        </dl>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Désignation</th>
              <th>Qté</th>
              <th>Prix unitaire</th>
              <th>Total (FCFA)</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((x) => (
              <tr key={x.nom}>
                <td>
                  <b>{x.nom}</b>
                  <p>{x.detail}</p>
                </td>
                <td>{x.qte}</td>
                <td>{x.prix}</td>
                <td>
                  <b>{x.total}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className={styles.sommes}>
          {sommes.map(([nom, valeur]) => (
            <p key={nom} className={styles.somme}>
              {nom} <b>{valeur}</b>
            </p>
          ))}
          <p className={styles.sommeTotal}>
            {total[0]} <strong>{total[1]}</strong>
          </p>
        </div>
        <hr />
        <p className={styles.mention}>
          {mention ??
            `Merci de votre confiance. Garantie écrite sur chaque produit : conditions détaillées dans les conditions générales de vente. Une question sur cette facture ? Écrivez-nous sur WhatsApp au ${contact.whatsapp}.`}
        </p>
      </Carte>
    </Page>
  )
}
