import { Eye, EyeOff, Pencil, Plus, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Case, Champ, Encart, Liste, Zone } from '../../components/ui'
import { enregistrerMateriel, envoyerPhotoMateriel, lireMateriels, type MaterielAdmin } from '../../donnees/administration'
import { fcfa } from '../../donnees/format'
import { rubriques } from '../../donnees/rubriques'
import listes from '../commande/listes.module.css'
import { serveurActif, urlPhotoProduit } from '../../serveur'
import { EnTeteAdmin, useAction } from './commun'

const sousRubriques = rubriques.flatMap((r) => r.sousRubriques.map((s) => ({ id: s.id, libelle: `${r.nom} — ${s.nom}` })))
const libelleSousRubrique = (id: string) => sousRubriques.find((s) => s.id === id)?.libelle ?? id

/** Ajout et modification des matériels de la boutique, avec leurs photos (Supabase, migration 0007). */
export function Materiels() {
  const agir = useAction()
  const [materiels, setMateriels] = useState<MaterielAdmin[]>([])
  const [chargement, setChargement] = useState(serveurActif)
  const [enEdition, setEnEdition] = useState<MaterielAdmin>()
  const [photos, setPhotos] = useState<string[]>([])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  async function recharger() {
    try {
      setMateriels(await lireMateriels())
    } catch {
      setErreur('Les matériels n’ont pas pu être relus. Réessayez dans un instant.')
    } finally {
      setChargement(false)
    }
  }

  useEffect(() => {
    if (serveurActif) void recharger()
  }, [])

  function modifier(m: MaterielAdmin) {
    setEnEdition(m)
    setPhotos(m.photos)
    setErreur('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function ajouterPhotos(fichiers: FileList | null) {
    if (!fichiers?.length) return
    setEnvoi(true)
    setErreur('')
    try {
      const noms: string[] = []
      for (const f of Array.from(fichiers)) {
        if (f.size > 5 * 1024 * 1024) throw new Error('trop_lourd')
        noms.push(await envoyerPhotoMateriel(f))
      }
      setPhotos((p) => [...p, ...noms])
    } catch (e) {
      setErreur(
        (e as Error).message === 'trop_lourd'
          ? 'Une photo dépasse 5 Mo. Choisissez une image plus légère.'
          : 'La photo n’a pas pu être envoyée. Vérifiez qu’il s’agit d’un JPG, PNG ou WebP.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const champs = new FormData(form)
    const lire = (nom: string) => String(champs.get(nom) ?? '').trim()
    const prixSaisi = lire('prix')
    const stockSaisi = lire('stock')
    const caracteristiques = lire('caracteristiques')
      .split('\n')
      .map((ligne) => ligne.split(':'))
      .filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join(':').trim())
      .map(([cle, ...v]) => [cle.trim(), v.join(':').trim()] as [string, string])
      .slice(0, 12)
    const materiel: Omit<MaterielAdmin, 'id'> = {
      nom: lire('nom'),
      nomCourt: lire('nomCourt') || lire('nom'),
      sousRubrique: lire('sousRubrique'),
      etat: lire('etat') === 'Reconditionné' ? 'Reconditionné' : 'Neuf',
      prix: Number(prixSaisi.replace(/\D/g, '')),
      stock: Number(stockSaisi.replace(/\D/g, '') || 0),
      garantie: lire('garantie'),
      detail: lire('detail'),
      detailCourt: lire('detailCourt') || lire('detail'),
      qualite: lire('qualite'),
      caracteristiques,
      description: lire('description'),
      photos,
      actif: champs.get('actif') === 'on',
    }
    if (materiel.nom.length < 2) return setErreur('Indiquez le nom du matériel.')
    if (!materiel.sousRubrique) return setErreur('Choisissez la sous-rubrique.')
    if (prixSaisi === '' || materiel.prix > 100_000_000) return setErreur('Indiquez le prix en FCFA.')
    if (materiel.stock > 100_000) return setErreur('Le stock semble trop élevé.')
    if (materiel.garantie.length < 1) return setErreur('Indiquez la garantie.')
    const id = enEdition?.id ?? null
    const fait = await agir(
      async () => void (await enregistrerMateriel(id, materiel)),
      id ? 'Matériel modifié' : 'Matériel ajouté',
      materiel.nom,
    )
    if (!fait) return
    setEnEdition(undefined)
    setPhotos([])
    form.reset()
    await recharger()
  }

  async function basculer(m: MaterielAdmin) {
    const fait = await agir(
      async () => void (await enregistrerMateriel(m.id, { ...m, actif: !m.actif })),
      m.actif ? 'Matériel retiré de la boutique' : 'Matériel remis en vente',
      m.nom,
    )
    if (fait) await recharger()
  }

  if (!serveurActif)
    return (
      <PageConsole>
        <EnTeteAdmin>Boutique matériels</EnTeteAdmin>
        <p>Supabase n’est pas branché : les matériels ne peuvent pas être gérés depuis ici.</p>
      </PageConsole>
    )

  return (
    <PageConsole>
      <EnTeteAdmin>Boutique matériels</EnTeteAdmin>
      <Carte grandTitre titre={enEdition ? `Modifier « ${enEdition.nom} »` : 'Ajouter un matériel'}>
        <form
          key={enEdition?.id ?? 'nouveau'}
          className={styles.colonne}
          onSubmit={enregistrer}
          onChange={() => setErreur('')}
          noValidate
        >
          <div className={styles.champs}>
            <Champ label="Nom complet *" name="nom" maxLength={120} defaultValue={enEdition?.nom} />
            <Champ label="Nom court (panier et commandes)" name="nomCourt" maxLength={80} defaultValue={enEdition?.nomCourt} />
            <Liste label="Sous-rubrique *" name="sousRubrique" defaultValue={enEdition?.sousRubrique ?? ''}>
              <option value="">Choisir…</option>
              {sousRubriques.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.libelle}
                </option>
              ))}
            </Liste>
            <Liste label="État" name="etat" defaultValue={enEdition?.etat ?? 'Neuf'}>
              <option value="Neuf">Neuf</option>
              <option value="Reconditionné">Reconditionné</option>
            </Liste>
            <Champ label="Prix (FCFA) *" name="prix" inputMode="numeric" placeholder="185000" defaultValue={enEdition?.prix} />
            <Champ label="Stock" name="stock" inputMode="numeric" placeholder="5" defaultValue={enEdition?.stock} />
            <Champ label="Garantie *" name="garantie" maxLength={60} placeholder="12 mois" defaultValue={enEdition?.garantie} />
            <Champ label="Qualité (facultatif)" name="qualite" maxLength={60} placeholder="Qualité A" defaultValue={enEdition?.qualite} />
            <Champ label="Description courte" name="detail" maxLength={300} defaultValue={enEdition?.detail} />
            <Champ label="Description très courte (liste)" name="detailCourt" maxLength={160} defaultValue={enEdition?.detailCourt} />
          </div>
          <Zone
            label="Caractéristiques, une par ligne (ex. Processeur : Intel Core i7)"
            name="caracteristiques"
            rows={4}
            defaultValue={enEdition?.caracteristiques.map(([c, v]) => `${c} : ${v}`).join('\n') ?? ''}
          />
          <Zone
            label="Description de la fiche (paragraphes séparés par une ligne vide)"
            name="description"
            rows={5}
            maxLength={2000}
            defaultValue={enEdition?.description ?? ''}
          />
          <div className={styles.colonne}>
            <span className={styles.petit}>Photos (JPG, PNG ou WebP, 5 Mo max)</span>
            <div className={styles.groupe}>
              {photos.map((nom, i) => (
                <span key={nom} style={{ position: 'relative' }}>
                  <img src={urlPhotoProduit(nom)} alt="" width={72} height={72} style={{ objectFit: 'cover', borderRadius: 8 }} />
                  <button
                    type="button"
                    aria-label={`Retirer la photo ${i + 1}`}
                    onClick={() => setPhotos((p) => p.filter((x) => x !== nom))}
                    style={{ position: 'absolute', top: -6, right: -6 }}
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={envoi} onChange={(e) => void ajouterPhotos(e.currentTarget.files)} />
            {envoi && <span className={styles.petit}>Envoi des photos…</span>}
          </div>
          <Case name="actif" defaultChecked={enEdition?.actif ?? true}>
            Visible sur la boutique
          </Case>
          {erreur && (
            <Encart ton="erreur" rond={false} role="alert">
              {erreur}
            </Encart>
          )}
          <div className={styles.groupe}>
            <Bouton type="submit" disabled={envoi}>
              {!enEdition && <Plus size={16} aria-hidden="true" />}
              {enEdition ? 'Enregistrer' : 'Ajouter le matériel'}
            </Bouton>
            {enEdition && (
              <Bouton
                variante="contour"
                onClick={() => {
                  setEnEdition(undefined)
                  setPhotos([])
                }}
              >
                Annuler
              </Bouton>
            )}
          </div>
        </form>
      </Carte>
      <Carte className={listes.carte}>
        {chargement ? (
          <p>Chargement des matériels…</p>
        ) : (
          <table className={listes.tableau}>
            <thead>
              <tr>
                {['Matériel', 'Prix', 'Stock', 'Statut', 'Actions'].map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {materiels.map((m) => (
                <tr key={m.id}>
                  <td className={styles.celluleLarge}>
                    <div>
                      <b>{m.nom}</b>
                      <p className={styles.petit}>{libelleSousRubrique(m.sousRubrique)}</p>
                    </div>
                  </td>
                  <td data-nom="Prix" className={styles.orange}>
                    <b>{m.prix ? fcfa(m.prix) : 'À venir'}</b>
                  </td>
                  <td data-nom="Stock">{m.stock}</td>
                  <td data-nom="Statut">{m.actif ? 'Visible' : 'Retiré'}</td>
                  <td data-nom="Actions">
                    <span className={styles.icones}>
                      <button type="button" aria-label={`Modifier ${m.nom}`} onClick={() => modifier(m)}>
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={m.actif ? `Retirer ${m.nom} de la boutique` : `Remettre ${m.nom} en vente`}
                        onClick={() => void basculer(m)}
                      >
                        {m.actif ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Carte>
    </PageConsole>
  )
}
