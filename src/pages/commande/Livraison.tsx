import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Carte, Champ, EnTetePage, EtapesCommande, Liste, Page, Zone } from '../../components/ui'
import { articlesDuPanier, creneaux, modifierLivraison, useMagasin, type Mode } from '../../donnees/magasin'
import { useSite } from '../../donnees/site'
import { zones } from '../../mise-en-page/zones'
import { ChoixAdresse } from '../espace/ChoixAdresse'
import type { AdresseClient } from '../../donnees/organisations'
import { lireNumero } from '../devis/telephone'
import styles from './commande.module.css'
import { Recapitulatif } from './Recapitulatif'

const modes: { mode: Mode; nom: string; texte: string; prix: string }[] = [
  { mode: 'domicile', nom: 'Livraison à domicile', texte: 'Dakar et banlieue · délai indicatif 24 h à 48 h', prix: '2 500 FCFA' },
  { mode: 'retrait', nom: 'Retrait en boutique', texte: 'Pikine-Icotaf Texaco · prêt sous 24 h', prix: 'Gratuit' },
  {
    mode: 'installation',
    nom: 'Livraison avec installation',
    texte: 'Un technicien Hud Hud installe et configure sur place',
    prix: 'Tarif confirmé avant intervention',
  },
]

/** Figma : « Client Livraison ou retrait » (1325:170042), retrait (1558:99502), installation (1558:99528), erreurs (1325:194641). */
export function Livraison() {
  useSite()
  const { panier, livraison: l } = useMagasin()
  const naviguer = useNavigate()
  const [erreurs, setErreurs] = useState<{ nom?: string; telephone?: string }>({})
  if (!panier.length) return <Navigate to="/client/panier" replace />
  // Migration 0038 : une adresse enregistrée remplit la zone et le point de repère.
  const prendreAdresse = (a: AdresseClient) =>
    modifierLivraison({ ...(zones.includes(a.zone) && { zone: a.zone }), adresse: [a.libelle, a.repere].filter(Boolean).join(' · ') })

  const retrait = l.mode === 'retrait'

  function continuer(e: FormEvent) {
    e.preventDefault()
    const numero = lireNumero(l.telephone)
    const suivantes = {
      nom: l.nom.trim() ? undefined : `Indiquez votre nom pour ${retrait ? 'le retrait' : 'la livraison'}.`,
      telephone: 'erreur' in numero ? numero.erreur : undefined,
    }
    setErreurs(suivantes)
    if (suivantes.nom || 'erreur' in numero) {
      document.getElementById(suivantes.nom ? 'nom' : 'telephone')?.focus()
      return
    }
    modifierLivraison({ nom: l.nom.trim(), telephone: numero.numero })
    naviguer('/client/commande/paiement')
  }

  return (
    <Page serre>
      <EnTetePage
        fil={[{ libelle: 'Boutiques', vers: '/client/boutique' }, { libelle: 'Panier', vers: '/client/panier' }, { libelle: 'Livraison' }]}
        titre="Livraison ou retrait"
      >
        Choisissez comment recevoir votre matériel à Dakar et dans sa région.
      </EnTetePage>
      <EtapesCommande courante={2} />

      <form className={styles.colonnes} onSubmit={continuer} noValidate>
        <div className={styles.principal}>
          <Carte titre="Mode de réception" grandTitre>
            <div role="radiogroup" aria-label="Mode de réception" className={styles.options}>
              {modes.map(({ mode, nom, texte, prix }) => (
                <label key={mode} className={styles.option}>
                  <input type="radio" name="mode" checked={l.mode === mode} onChange={() => modifierLivraison({ mode })} />
                  <span>
                    <b>{nom}</b>
                    {texte}
                  </span>
                  <strong>{prix}</strong>
                </label>
              ))}
            </div>
          </Carte>

          <Carte titre="Vos coordonnées" grandTitre>
            <div className={styles.grille}>
              <Champ
                id="nom"
                label="Nom complet"
                placeholder="Prénom et nom"
                autoComplete="name"
                required
                value={l.nom}
                erreur={erreurs.nom}
                onChange={(e) => {
                  modifierLivraison({ nom: e.target.value })
                  setErreurs({ ...erreurs, nom: undefined })
                }}
              />
              <Champ
                id="telephone"
                label="Téléphone (WhatsApp)"
                type="tel"
                autoComplete="tel"
                placeholder="+221 77 410 33 90"
                required
                value={l.telephone}
                erreur={erreurs.telephone}
                onChange={(e) => {
                  modifierLivraison({ telephone: e.target.value })
                  setErreurs({ ...erreurs, telephone: undefined })
                }}
              />
              {!retrait && (
                <>
                  <ChoixAdresse id="mes-adresses" vide={!l.adresse.trim()} choisir={prendreAdresse} />
                  <Liste label="Zone de livraison" value={l.zone} onChange={(e) => modifierLivraison({ zone: e.target.value })}>
                    {zones.map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </Liste>
                  <Champ
                    label="Adresse ou point de repère"
                    placeholder="Ex. : près de la pharmacie, villa n°…"
                    autoComplete="street-address"
                    value={l.adresse}
                    onChange={(e) => modifierLivraison({ adresse: e.target.value })}
                  />
                </>
              )}
            </div>
            <fieldset className={styles.creneaux}>
              <legend>Créneau souhaité</legend>
              {creneaux.map((c) => (
                <label key={c} className={styles.option}>
                  <input type="radio" name="creneau" checked={l.creneau === c} onChange={() => modifierLivraison({ creneau: c })} />
                  <b>{c}</b>
                </label>
              ))}
            </fieldset>
            <Zone
              label={retrait ? 'Note pour la boutique (facultatif)' : 'Note pour le livreur (facultatif)'}
              value={l.note}
              onChange={(e) => modifierLivraison({ note: e.target.value })}
            />
          </Carte>

          <div className={styles.suite}>
            <Bouton variante="contour" taille="large" to="/client/panier">
              <ArrowLeft size={16} aria-hidden="true" />
              Retour au panier
            </Bouton>
            <Bouton type="submit" taille="large">
              Continuer vers le paiement
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
          </div>
        </div>
        <Recapitulatif articles={articlesDuPanier(panier)} mode={l.mode} />
      </form>
    </Page>
  )
}
