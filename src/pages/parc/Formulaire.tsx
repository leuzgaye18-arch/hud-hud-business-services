import { useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { Champ, Encart, Liste, Zone } from '../../components/ui'
import { categories, messageErreur, statuts, type Equipement } from '../../donnees/equipements'
import { Options } from './Details'
import styles from './Parc.module.css'

type Props = {
  equipement?: Equipement
  /** Saisie par l’équipe : tous les champs, dont le client et la garantie Hud Hud. */
  admin?: boolean
  comptes?: { id: string; nom: string; telephone: string }[]
  contrats?: { id: string; formule: string }[]
  enregistrer: (valeurs: Record<string, string>) => Promise<void>
  annuler: () => void
}

/** Ajout et modification d’un équipement. Seul le nom et la catégorie sont obligatoires. */
export function Formulaire({ equipement: e, admin, comptes, contrats, enregistrer, annuler }: Props) {
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  // Ce qu’Hud Hud a établi reste en lecture seule pour le client.
  const achatLibre = admin || !e || e.origine === 'ailleurs'
  const garantieLibre = admin || !e || e.garantie_source === 'client'

  async function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const valeurs = Object.fromEntries(new FormData(evenement.currentTarget)) as Record<string, string>
    setEnvoi(true)
    setErreur('')
    try {
      await enregistrer(valeurs)
    } catch (x) {
      setErreur(messageErreur(x))
      setEnvoi(false)
    }
  }

  const champ = (name: keyof Equipement, label: string, props: Record<string, unknown> = {}) => (
    <Champ label={label} name={name} defaultValue={(e?.[name] as string | number | null | undefined) ?? ''} {...props} />
  )

  return (
    <form className={styles.formulaire} onSubmit={envoyer}>
      {admin && (
        <Liste label="Client" name="compte_id" defaultValue={e?.compte_id ?? ''} large>
          <option value="">Aucun compte pour l’instant</option>
          {comptes?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom} · {c.telephone}
            </option>
          ))}
        </Liste>
      )}
      <fieldset>
        <legend>L’équipement</legend>
        {champ('nom', 'Nom (obligatoire)', { required: true, minLength: 2, maxLength: 120, placeholder: 'Ordinateur de la caisse' })}
        <Liste label="Catégorie (obligatoire)" name="categorie" defaultValue={e?.categorie ?? 'informatique'}>
          <Options libelles={categories} />
        </Liste>
        {champ('marque', 'Marque', { maxLength: 80 })}
        {champ('modele', 'Modèle', { maxLength: 120 })}
        {champ('numero_serie', 'Numéro de série', { maxLength: 80 })}
        {champ('site', 'Site (boutique, bureau, maison)', { maxLength: 80 })}
        {champ('emplacement', 'Emplacement ou adresse', { maxLength: 160 })}
      </fieldset>
      <fieldset>
        <legend>Achat et installation</legend>
        {admin && (
          <Liste label="Origine" name="origine" defaultValue={e?.origine ?? 'hudhud'}>
            <option value="hudhud">Acheté ou installé par Hud Hud</option>
            <option value="ailleurs">Acheté ailleurs</option>
          </Liste>
        )}
        {champ('acquis_le', 'Date d’acquisition', { type: 'date' })}
        {achatLibre && champ('fournisseur', 'Acheté chez', { maxLength: 120 })}
        {achatLibre && champ('prix_achat', 'Prix d’achat (FCFA)', { type: 'number', min: 0, inputMode: 'numeric' })}
        {achatLibre && champ('reference_achat', 'Numéro de facture ou de commande', { maxLength: 80 })}
        {champ('installe_le', 'Date d’installation', { type: 'date' })}
        {admin && champ('technicien', 'Technicien responsable', { maxLength: 120 })}
        <Zone label="Configuration effectuée" name="configuration" defaultValue={e?.configuration} maxLength={1000} large />
        <Zone label="Accessoires associés" name="accessoires" defaultValue={e?.accessoires} maxLength={500} large />
      </fieldset>
      {garantieLibre && (
        <fieldset>
          <legend>Garantie</legend>
          {champ('garantie_debut', 'Début de garantie', { type: 'date' })}
          {champ('garantie_fin', 'Fin de garantie', { type: 'date' })}
          <Zone label="Conditions de garantie" name="garantie_conditions" defaultValue={e?.garantie_conditions} maxLength={1000} large />
          {!admin && <p className={styles.note}>Une garantie que vous saisissez est affichée « déclarée » : elle n’engage pas Hud Hud.</p>}
        </fieldset>
      )}
      <fieldset>
        <legend>Suivi</legend>
        {(admin ? e?.statut !== 'a_verifier' : e && e.statut !== 'a_verifier' && e.statut !== 'en_reparation') && (
          <Liste label="État" name="statut" defaultValue={e?.statut ?? 'actif'}>
            {Object.entries(statuts)
              .filter(([v]) => v !== 'a_verifier' && (admin || v !== 'en_reparation'))
              .map(([v, nom]) => (
                <option key={v} value={v}>
                  {nom}
                </option>
              ))}
          </Liste>
        )}
        {admin && champ('prochaine_maintenance', 'Prochaine maintenance', { type: 'date' })}
        {!admin && !!contrats?.length && (
          <Liste label="Contrat de maintenance" name="abonnement_id" defaultValue={e?.abonnement_id ?? ''}>
            <option value="">Aucun</option>
            {contrats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.formule}
              </option>
            ))}
          </Liste>
        )}
      </fieldset>
      {erreur && (
        <Encart ton="erreur" rond={false} role="alert">
          {erreur}
        </Encart>
      )}
      <div className={styles.actions}>
        <Bouton type="submit" taille="large" chargement={envoi}>
          Enregistrer
        </Bouton>
        <Bouton variante="contour" taille="large" onClick={annuler}>
          Annuler
        </Bouton>
      </div>
    </form>
  )
}
