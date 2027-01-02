import { Pencil, Plus, Trash2, WandSparkles } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Champ, Encart, Modale } from '../../components/ui'
import { enregistrerService, supprimerService, useAdmin } from '../../donnees/administration'
import type { Service } from '../../donnees/console'
import { fcfa } from '../../donnees/format'
import { modeleService } from '../../donnees/modelesFiches'
import listes from '../commande/listes.module.css'
import { serveurActif } from '../../serveur'
import { AInstaller, EnTeteAdmin, useAction } from './commun'
import { PrixAValider } from './PrixAValider'

/** Figma : « Admin Catalogue services » (1325:171886) et la modale de suppression (1325:171951). */
export function Catalogue() {
  const { services, siteInstalle, role } = useAdmin()
  const secretaire = role === 'secretaire'
  const agir = useAction()
  const formulaire = useRef<HTMLFormElement>(null)
  const [enEdition, setEnEdition] = useState<Service>()
  const [aSupprimer, setASupprimer] = useState<Service>()
  const [erreur, setErreur] = useState('')

  if (serveurActif && !siteInstalle)
    return (
      <PageConsole>
        <EnTeteAdmin>Catalogue services</EnTeteAdmin>
        <AInstaller />
      </PageConsole>
    )

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const champs = new FormData(form)
    const lire = (nom: string) => String(champs.get(nom)).trim()
    const service: Service = {
      id: enEdition?.id ?? `s${Date.now()}`,
      nom: lire('nom'),
      wolof: lire('wolof'),
      tarif: Number(lire('tarif').replace(/\D/g, '')),
      delai: lire('delai') || 'À confirmer',
      garantie: lire('garantie') || 'À confirmer',
      description: lire('description'),
    }
    if (service.nom.length < 2) return setErreur('Indiquez le nom du service.')
    if (services.some((s) => s.id !== service.id && s.nom.toLowerCase() === service.nom.toLowerCase()))
      return setErreur('Un service porte déjà ce nom.')
    if (!service.tarif || service.tarif > 100_000_000) return setErreur('Indiquez le tarif de départ en FCFA.')
    // Migration 0042 : le prix saisi par la secrétaire attend le gérant.
    const propose = secretaire && (!enEdition || service.tarif !== enEdition.tarif)
    const fait = await agir(
      () => enregistrerService(service, !enEdition),
      propose ? 'Prix proposé au gérant' : enEdition ? 'Service modifié' : 'Service créé',
      propose
        ? enEdition
          ? `${service.nom} : ${fcfa(service.tarif)} s’appliquera quand le gérant l’acceptera.`
          : `${service.nom} apparaîtra sur le site quand le gérant acceptera son tarif.`
        : service.nom,
    )
    if (!fait) return
    setEnEdition(undefined)
    form.reset()
  }

  return (
    <PageConsole>
      <EnTeteAdmin>Catalogue services</EnTeteAdmin>
      <PrixAValider genre="service" />
      <Carte grandTitre titre={enEdition ? `Modifier « ${enEdition.nom} »` : 'Ajouter un nouveau service'}>
        <form
          key={enEdition?.id ?? 'nouveau'}
          ref={formulaire}
          className={styles.colonne}
          onSubmit={enregistrer}
          onChange={() => setErreur('')}
          noValidate
        >
          <div className={styles.champs}>
            <Champ label="Nom du service (Français) *" name="nom" maxLength={80} defaultValue={enEdition?.nom} />
            <Champ label="Nom en Wolof" name="wolof" maxLength={80} defaultValue={enEdition?.wolof} />
            <Champ label="Tarif de départ (FCFA) *" name="tarif" inputMode="numeric" placeholder="15000" defaultValue={enEdition?.tarif} />
            <Champ label="Délai" name="delai" maxLength={60} placeholder="24h" defaultValue={enEdition?.delai} />
            <Champ label="Garantie" name="garantie" maxLength={60} placeholder="3 mois" defaultValue={enEdition?.garantie} />
            <Champ label="Description courte" name="description" maxLength={300} defaultValue={enEdition?.description} />
          </div>
          {secretaire && <p className={styles.petit}>Un nouveau tarif est proposé au gérant : il s’applique quand il l’accepte.</p>}
          {erreur && (
            <Encart ton="erreur" rond={false} role="alert">
              {erreur}
            </Encart>
          )}
          <div className={styles.groupe}>
            <Bouton
              variante="contour"
              onClick={() => {
                // Migration 0033 : texte type pour un nouveau service ; seuls les champs vides sont remplis.
                const f = formulaire.current
                const champ = (n: string) => f?.elements.namedItem(n) as HTMLInputElement | null
                const nom = champ('nom')?.value.trim() ?? ''
                if (nom.length < 2) return setErreur('Indiquez d’abord le nom du service, puis remplissez avec le modèle.')
                for (const [n, v] of Object.entries(modeleService(nom))) {
                  const c = champ(n)
                  if (c && !c.value.trim()) c.value = v
                }
              }}
            >
              <WandSparkles size={16} aria-hidden="true" /> Remplir avec le modèle
            </Bouton>
            <Bouton type="submit">
              {!enEdition && <Plus size={16} aria-hidden="true" />}
              {enEdition ? 'Enregistrer' : 'Créer le service'}
            </Bouton>
            {enEdition && (
              <Bouton variante="contour" onClick={() => setEnEdition(undefined)}>
                Annuler
              </Bouton>
            )}
          </div>
        </form>
      </Carte>
      <Carte className={listes.carte}>
        <table className={listes.tableau}>
          <thead>
            <tr>
              {['Service', 'Tarif départ', 'Délai', 'Garantie', 'Actions'].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.id}>
                <td className={styles.celluleLarge}>
                  <div>
                    <b>{s.nom}</b>
                    <p className={styles.petit}>{s.description}</p>
                  </div>
                </td>
                <td data-nom="Tarif départ" className={styles.orange}>
                  <b>{fcfa(s.tarif)}</b>
                </td>
                <td data-nom="Délai">{s.delai}</td>
                <td data-nom="Garantie">{s.garantie}</td>
                <td data-nom="Actions">
                  <span className={styles.icones}>
                    <button
                      type="button"
                      aria-label={`Modifier ${s.nom}`}
                      onClick={() => {
                        setEnEdition(s)
                        setErreur('')
                        formulaire.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer ${s.nom}`}
                      disabled={services.length === 1}
                      onClick={() => setASupprimer(s)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
      {aSupprimer && (
        <Modale
          icone={Trash2}
          titre="Supprimer ce service ?"
          onFermer={() => setASupprimer(undefined)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setASupprimer(undefined)}>
                Annuler
              </Bouton>
              <Bouton
                variante="marine"
                onClick={() => {
                  void agir(() => supprimerService(aSupprimer), 'Service supprimé', aSupprimer.nom)
                  if (enEdition?.id === aSupprimer.id) setEnEdition(undefined)
                  setASupprimer(undefined)
                }}
              >
                Supprimer le service
              </Bouton>
            </>
          }
        >
          <p>
            Le service « {aSupprimer.nom} » sera retiré du catalogue public. Les dossiers déjà ouverts ne sont pas modifiés. Cette
            action est définitive.
          </p>
        </Modale>
      )}
    </PageConsole>
  )
}
