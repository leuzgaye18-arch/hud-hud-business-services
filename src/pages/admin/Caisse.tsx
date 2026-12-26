import { Lock, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, EtatVide, Zone } from '../../components/ui'
import { cloturerCaisse, useAdmin } from '../../donnees/administration'
import { caisseVide, moyensCaisse, type MontantsCaisse } from '../../donnees/caisse'
import type { CommandeConsole, DossierConsole, Versement } from '../../donnees/console'
import { moyensContrat, type Contrat } from '../../donnees/contrats'
import { dateFr, jourIso } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import type { Reprise } from '../../donnees/reprises'
import { EnTeteAdmin, useEssai } from './commun'
import { encaissementsDe } from './Encaissements'

const entier = (t: string) => Math.min(100_000_000, Number(t.replace(/\D/g, '')) || 0)
const somme = (m: MontantsCaisse) => moyensCaisse.reduce((s, k) => s + m[k], 0)
const signe = (n: number) => (n > 0 ? `+${fcfa(n)}` : fcfa(n))

/** Ce qui devrait être en caisse pour un jour : encaissements du jour moins versements aux techniciens et rachats (0029), par moyen. */
export function attenduDu(jour: string, dossiers: DossierConsole[], commandes: CommandeConsole[], contrats: Contrat[], versements: Versement[], reprises: Reprise[] = []) {
  const attendu = caisseVide()
  for (const e of encaissementsDe(dossiers, commandes, contrats)) if (jourIso(0, new Date(e.iso)) === jour && e.moyen in attendu) attendu[e.moyen as keyof MontantsCaisse] += e.montant
  for (const v of versements) if (jourIso(0, new Date(v.le)) === jour && v.moyen in attendu) attendu[v.moyen as keyof MontantsCaisse] -= v.montant
  for (const r of reprises)
    if (r.statut === 'rachetee' && r.payeLe && r.payeMoyen && jourIso(0, new Date(r.payeLe)) === jour) attendu[r.payeMoyen as keyof MontantsCaisse] -= r.offre ?? 0
  return attendu
}

/** Migration 0028 : caisse du jour (gérant). Le gérant compte, le site compare et garde la clôture. */
export function Caisse() {
  const { dossiers, commandes, contrats = [], versements, caisses = [], reprises = [] } = useAdmin()
  const essai = useEssai()
  const [jour, setJour] = useState(jourIso())
  const [compte, setCompte] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const cloture = caisses.find((c) => c.jour === jour)
  const attendu = attenduDu(jour, dossiers, commandes, contrats, versements, reprises)
  const compteN = Object.fromEntries(moyensCaisse.map((k) => [k, entier(compte[k] ?? '')])) as MontantsCaisse
  const ecart = somme(compteN) - somme(attendu)
  const toutSaisi = moyensCaisse.every((k) => (compte[k] ?? '') !== '' || attendu[k] === 0)
  const mois = jourIso().slice(0, 7)
  const ecartMois = caisses.filter((c) => c.jour.startsWith(mois)).reduce((s, c) => s + c.ecart, 0)

  const valider = async () => {
    const ok = await essai(() => cloturerCaisse(jour, attendu, compteN, note), 'Caisse clôturée', `Écart du jour : ${signe(ecart)}.`)
    if (ok) {
      setCompte({})
      setNote('')
    }
  }

  return (
    <PageConsole>
      <EnTeteAdmin>Caisse du jour</EnTeteAdmin>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          Attendu le {dateFr(jour, false).toLowerCase()}
          <b>{fcfa(cloture ? somme(cloture.attendu) : somme(attendu))}</b>
        </p>
        <p className={styles.stat}>
          Journées clôturées ce mois
          <b>{caisses.filter((c) => c.jour.startsWith(mois)).length}</b>
        </p>
        <p className={styles.stat} data-ton={ecartMois < 0 ? 'orange' : undefined}>
          Écart cumulé du mois
          <b>{signe(ecartMois)}</b>
        </p>
      </div>

      <Carte>
        <div className={styles.entre}>
          <p className={styles.discret}>
            Le soir, comptez l’argent de chaque moyen de paiement. L’attendu reprend les paiements notés ce jour, moins les versements faits aux
            techniciens et les appareils rachetés. Une fois validée, la clôture ne change plus.
          </p>
          <Champ
            label="Jour"
            type="date"
            value={jour}
            min={jourIso(-60)}
            max={jourIso()}
            onChange={(e) => {
              setJour(e.target.value || jourIso())
              setCompte({})
            }}
          />
        </div>
        {cloture ? (
          <>
            <p className={`${styles.fort} ${styles.avecIcone}`}>
              <Lock size={16} aria-hidden="true" /> Clôturée par {cloture.par} · {dateFr(cloture.le)}
            </p>
            <TableauCaisse attendu={cloture.attendu} compte={cloture.compte} />
            <p className={styles.fort}>
              Écart : <Badge ton={cloture.ecart === 0 ? 'succes' : cloture.ecart < 0 ? 'erreur' : 'info'}>{signe(cloture.ecart)}</Badge>
            </p>
            {cloture.note && <p className={styles.discret}>Note : {cloture.note}</p>}
          </>
        ) : (
          <>
            <ul className={styles.relances}>
              {moyensCaisse.map((k) => (
                <li key={k}>
                  <div>
                    <p className={styles.fort}>{moyensContrat[k]}</p>
                    <p className={styles.discret}>Attendu : {fcfa(attendu[k])}</p>
                  </div>
                  <Champ
                    label={`${moyensContrat[k]} : compté`}
                    inputMode="numeric"
                    placeholder="0"
                    value={compte[k] ?? ''}
                    onChange={(e) => setCompte({ ...compte, [k]: e.target.value.replace(/\D/g, '') })}
                  />
                </li>
              ))}
            </ul>
            <p className={styles.fort}>
              Compté : {fcfa(somme(compteN))} · écart{' '}
              <Badge ton={ecart === 0 ? 'succes' : ecart < 0 ? 'erreur' : 'info'}>{signe(ecart)}</Badge>
            </p>
            <Zone label="Note (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Monnaie rendue, retrait pour une course…" />
            <div className={styles.actions}>
              <Bouton onClick={valider} disabled={!toutSaisi}>
                <Lock size={14} aria-hidden="true" /> Clôturer la caisse
              </Bouton>
            </div>
          </>
        )}
      </Carte>

      <Carte titre="Clôtures précédentes">
        {caisses.length === 0 ? (
          <EtatVide icone={Wallet} titre="Aucune clôture">
            La première apparaîtra ici dès que vous aurez compté la caisse.
          </EtatVide>
        ) : (
          <ul className={styles.relances}>
            {caisses.slice(0, 31).map((c) => (
              <li key={c.jour}>
                <div>
                  <p className={styles.fort}>{dateFr(c.jour, false)}</p>
                  <p className={styles.discret}>
                    Attendu {fcfa(somme(c.attendu))} · compté {fcfa(somme(c.compte))}
                    {c.note && ` · ${c.note}`}
                  </p>
                </div>
                <Badge ton={c.ecart === 0 ? 'succes' : c.ecart < 0 ? 'erreur' : 'info'}>{signe(c.ecart)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Carte>
    </PageConsole>
  )
}

function TableauCaisse({ attendu, compte }: { attendu: MontantsCaisse; compte: MontantsCaisse }) {
  return (
    <ul className={styles.relances}>
      {moyensCaisse
        .filter((k) => attendu[k] || compte[k])
        .map((k) => (
          <li key={k}>
            <p className={styles.fort}>{moyensContrat[k]}</p>
            <p className={styles.discret}>
              Attendu {fcfa(attendu[k])} · compté {fcfa(compte[k])}
            </p>
          </li>
        ))}
    </ul>
  )
}
