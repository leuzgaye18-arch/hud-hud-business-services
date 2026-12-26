import { Plus, TicketPercent, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Case, Champ, EtatVide, Liste } from '../../components/ui'
import { enregistrerCode, supprimerCode, useAdmin, type ValeursCode } from '../../donnees/administration'
import { dateFr, jourIso } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import { ciblesCode, PARRAINAGE, reductionDe, valeurCode, type CibleCode, type CodePromo } from '../../donnees/promo'
import { EnTeteAdmin, useEssai } from './commun'

const etatDe = (c: CodePromo): [string, 'succes' | 'neutre' | 'orange'] =>
  !c.actif
    ? ['Désactivé', 'neutre']
    : c.fin && c.fin < jourIso()
      ? ['Expiré', 'neutre']
      : c.max !== undefined && c.utilisations >= c.max
        ? ['Épuisé', 'orange']
        : ['Actif', 'succes']

/** Migration 0026 : codes promo (gérant) et bilan du parrainage. */
export function CodesPromo() {
  const { codes = [], dossiers, commandes } = useAdmin()
  const [params, setParams] = useSearchParams()
  const nouveau = params.get('code') === 'nouveau'
  const choisi = nouveau ? undefined : (codes.find((c) => c.id === params.get('code')) ?? codes[0])
  const parraines = dossiers.filter((d) => d.reduction?.parrainage)
  const remises = dossiers.filter((d) => d.paiement).reduce((s, d) => s + reductionDe(d), 0)
  const remisesBoutique = commandes.reduce((s, c) => s + c.lignes.filter(([, m]) => m < 0).reduce((t, [, m]) => t - m, 0), 0)

  return (
    <PageConsole>
      <EnTeteAdmin>Codes promo et parrainage</EnTeteAdmin>
      <div className={styles.stats} data-n="4">
        <p className={styles.stat} data-ton="succes">
          Codes actifs
          <b>{codes.filter((c) => etatDe(c)[0] === 'Actif').length}</b>
        </p>
        <p className={styles.stat}>
          Clients parrainés
          <b>{parraines.length}</b>
        </p>
        <p className={styles.stat}>
          Remises sur réparations payées
          <b>{fcfa(remises)}</b>
        </p>
        <p className={styles.stat}>
          Remises boutique
          <b>{fcfa(remisesBoutique)}</b>
        </p>
      </div>
      <Carte>
        <div className={styles.entre}>
          <p className={styles.discret}>
            Le client tape le code au devis ou au panier. Parrainage : chaque client inscrit a son code AMI-… dans Mon Espace. Son ami
            a {fcfa(PARRAINAGE)} de remise sur sa première réparation, et lui {fcfa(PARRAINAGE)} sur sa prochaine, une fois la
            réparation de l’ami payée. La part du technicien est calculée avant la remise.
          </p>
          <Bouton onClick={() => setParams({ code: 'nouveau' }, { replace: true })}>
            <Plus size={14} aria-hidden="true" /> Nouveau code
          </Bouton>
        </div>
      </Carte>
      <div className={styles.partage}>
        <div className={styles.liste}>
          {codes.length === 0 && (
            <EtatVide icone={TicketPercent} titre="Aucun code">
              Créez un premier code avec « Nouveau code » : flyers, fêtes, clients fidèles…
            </EtatVide>
          )}
          {codes.map((c) => {
            const [etat, ton] = etatDe(c)
            return (
              <button
                key={c.id}
                type="button"
                className={styles.selection}
                aria-pressed={c === choisi}
                onClick={() => setParams({ code: c.id }, { replace: true })}
              >
                <span className={styles.entre}>
                  <span className={styles.code}>{c.code}</span>
                  <Badge ton={ton}>{etat}</Badge>
                </span>
                <span>
                  {valeurCode(c)} · {ciblesCode[c.cible]} · {c.utilisations}
                  {c.max !== undefined ? ` / ${c.max}` : ''} utilisation{c.utilisations > 1 && 's'}
                  {c.fin && ` · jusqu’au ${dateFr(c.fin, false).toLowerCase()}`}
                </span>
              </button>
            )
          })}
        </div>
        {nouveau ? (
          <FicheCode key="nouveau" onFait={() => setParams({}, { replace: true })} />
        ) : (
          choisi && <FicheCode key={choisi.id} c={choisi} onFait={() => setParams({}, { replace: true })} />
        )}
      </div>
      {parraines.length > 0 && (
        <Carte>
          <h2 className={styles.fort}>Parrainages</h2>
          <ul className={styles.relances}>
            {parraines.map((d) => (
              <li key={d.code}>
                <div>
                  <p className={styles.fort}>
                    {d.client} · {d.code}
                  </p>
                  <p className={styles.discret}>
                    Code {d.reduction!.code} · {d.paiement ? 'réparation payée : le parrain a reçu son avoir' : 'en attente du paiement de la réparation'}
                  </p>
                </div>
                <Badge ton={d.paiement ? 'succes' : 'attente'}>{d.paiement ? 'Avoir donné' : 'En cours'}</Badge>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </PageConsole>
  )
}

function FicheCode({ c, onFait }: { c?: CodePromo; onFait: () => void }) {
  const essai = useEssai()
  const [v, setV] = useState<ValeursCode>(c ?? { code: '', type: 'montant', valeur: 2000, cible: 'tous', actif: true, note: '' })
  const nombre = (t: string) => Math.min(1_000_000, Number(t.replace(/\D/g, '')) || 0)

  return (
    <div id="detail" className={styles.detail}>
      <Carte>
        <h2 className={styles.h3}>{c ? c.code : 'Nouveau code'}</h2>
        {c && (
          <p className={styles.discret}>
            Utilisé {c.utilisations} fois{c.max !== undefined && ` sur ${c.max} possibles`}.
          </p>
        )}
        <div className={styles.champs}>
          <Champ
            label="Code (lettres et chiffres)"
            maxLength={20}
            value={v.code}
            onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
            placeholder="NOEL2026"
          />
          <Liste label="Où il s’applique" value={v.cible} onChange={(e) => setV({ ...v, cible: e.target.value as CibleCode })}>
            {Object.entries(ciblesCode).map(([k, nom]) => (
              <option key={k} value={k}>
                {nom}
              </option>
            ))}
          </Liste>
          <Liste label="Type de remise" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as ValeursCode['type'] })}>
            <option value="montant">Montant en FCFA</option>
            <option value="pourcent">Pourcentage</option>
          </Liste>
          <Champ
            label={v.type === 'pourcent' ? 'Remise (%)' : 'Remise (FCFA)'}
            inputMode="numeric"
            value={String(v.valeur)}
            onChange={(e) => setV({ ...v, valeur: nombre(e.target.value) })}
          />
          <Champ label="Date de fin (facultatif)" type="date" value={v.fin ?? ''} onChange={(e) => setV({ ...v, fin: e.target.value || undefined })} />
          <Champ
            label="Utilisations maximum (facultatif)"
            inputMode="numeric"
            value={v.max === undefined ? '' : String(v.max)}
            onChange={(e) => setV({ ...v, max: e.target.value.replace(/\D/g, '') ? nombre(e.target.value) || undefined : undefined })}
            placeholder="Illimité"
          />
          <Champ label="Note interne (facultatif)" large maxLength={200} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Ex : flyers du marché" />
          {c && (
            <Case checked={!v.actif} onChange={(e) => setV({ ...v, actif: !e.target.checked })}>
              Désactiver ce code
            </Case>
          )}
        </div>
        <div className={styles.rangee}>
          <Bouton
            variante="marine"
            disabled={v.code.length < 3 || !v.valeur}
            onClick={() =>
              void essai(() => enregistrerCode(c?.id ?? null, v), c ? 'Code modifié' : 'Code créé', `${v.code} : ${valeurCode(v)}.`).then(
                (ok) => ok && !c && onFait(),
              )
            }
          >
            {c ? 'Enregistrer le code' : 'Créer le code'}
          </Bouton>
          {c ? (
            <Bouton
              variante="contour"
              onClick={() => void essai(() => supprimerCode(c), 'Code supprimé', `${c.code} n’existe plus.`).then((ok) => ok && onFait())}
            >
              <Trash2 size={14} aria-hidden="true" /> Supprimer
            </Bouton>
          ) : (
            <Bouton variante="contour" onClick={onFait}>
              Annuler
            </Bouton>
          )}
        </div>
      </Carte>
    </div>
  )
}
