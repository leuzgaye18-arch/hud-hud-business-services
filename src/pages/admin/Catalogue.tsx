import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart, EtatVide, Modale } from '../../components/ui'
import { ecrire, journaliser, useConsole, type Service } from '../../donnees/console'
import { fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin } from './commun'

/** Figma : « Admin Catalogue services » (1325:171886) et la modale de suppression (1325:171951). */
export const Catalogue = () => (serveurActif ? <CatalogueAVenir /> : <CatalogueDemo />)

const CatalogueAVenir = () => (
  <PageConsole>
    <EnTeteAdmin>Catalogue services</EnTeteAdmin>
    <EtatVide icone={Pencil} titre="Pas encore modifiable ici">
      Les services et leurs tarifs sont écrits dans le site. Leur modification depuis l’administration sera ajoutée plus tard.
    </EtatVide>
  </PageConsole>
)

function CatalogueDemo() {
  const { services } = useConsole()
  const notifier = useNotifier()
  const formulaire = useRef<HTMLFormElement>(null)
  const [enEdition, setEnEdition] = useState<Service>()
  const [aSupprimer, setASupprimer] = useState<Service>()
  const [erreur, setErreur] = useState('')

  function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const lire = (nom: string) => String(champs.get(nom)).trim()
    const service: Service = {
      id: enEdition?.id ?? `s${Date.now()}`,
      nom: lire('nom'),
      wolof: lire('wolof') || undefined,
      tarif: Number(lire('tarif').replace(/\D/g, '')),
      delai: lire('delai') || 'À confirmer',
      garantie: lire('garantie') || 'À confirmer',
      description: lire('description'),
    }
    if (!service.nom) return setErreur('Indiquez le nom du service.')
    if (!service.tarif) return setErreur('Indiquez le tarif de départ en FCFA.')
    ecrire({ services: enEdition ? services.map((s) => (s.id === service.id ? service : s)) : [...services, service] })
    journaliser(enEdition ? 'SERVICE MODIFIÉ' : 'SERVICE CRÉÉ', service.nom, `Tarif de départ : ${fcfa(service.tarif)}.`)
    notifier(enEdition ? 'Service modifié' : 'Service créé', service.nom)
    setEnEdition(undefined)
    e.currentTarget.reset()
  }

  return (
    <PageConsole>
      <EnTeteAdmin>Catalogue services</EnTeteAdmin>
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
            <Champ label="Nom du service (Français) *" name="nom" defaultValue={enEdition?.nom} />
            <Champ label="Nom en Wolof" name="wolof" defaultValue={enEdition?.wolof} />
            <Champ label="Tarif de départ (FCFA) *" name="tarif" inputMode="numeric" placeholder="15000" defaultValue={enEdition?.tarif} />
            <Champ label="Délai" name="delai" placeholder="24h" defaultValue={enEdition?.delai} />
            <Champ label="Garantie" name="garantie" placeholder="3 mois" defaultValue={enEdition?.garantie} />
            <Champ label="Description courte" name="description" defaultValue={enEdition?.description} />
          </div>
          {erreur && (
            <Encart ton="erreur" rond={false} role="alert">
              {erreur}
            </Encart>
          )}
          <div className={styles.groupe}>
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
                    <button type="button" aria-label={`Supprimer ${s.nom}`} onClick={() => setASupprimer(s)}>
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
                  ecrire({ services: services.filter((s) => s.id !== aSupprimer.id) })
                  journaliser('SERVICE SUPPRIMÉ', aSupprimer.nom, 'Service retiré du catalogue.')
                  notifier('Service supprimé', aSupprimer.nom)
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
