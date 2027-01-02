import { Eye, EyeOff, ImagePlus, Package, PackagePlus, Pencil, Plus, Search, Trash2, WandSparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Case, Champ, Encart, EtatVide, Liste, Modale, Zone } from '../../components/ui'
import { aRacheter, enregistrerMateriel, envoyerPhotoMateriel, lireMateriels, reglerSeuil, supprimerMateriel, useAdmin, type MaterielAdmin } from '../../donnees/administration'
import { lienRecherchePhoto, mettreSurFondBlanc } from '../../donnees/fondBlanc'
import { fcfa } from '../../donnees/format'
import { modeleMateriel } from '../../donnees/modelesFiches'
import { rubriques } from '../../donnees/rubriques'
import { serveurActif, urlPhotoProduit } from '../../serveur'
import { EnTeteAdmin, useAction } from './commun'
import { PrixAValider } from './PrixAValider'

const sousRubriques = rubriques.flatMap((r) => r.sousRubriques.map((s) => ({ id: s.id, libelle: `${r.nom} — ${s.nom}` })))

type Statut = 'tous' | 'visibles' | 'retires' | 'rupture' | 'racheter'
const statuts: Record<Statut, string> = {
  tous: 'Tous les statuts',
  visibles: 'Visibles sur la boutique',
  retires: 'Retirés de la boutique',
  rupture: 'En rupture de stock',
  racheter: 'À racheter (stock au seuil)',
}

/** Minuscules sans accents : « electromenager » trouve « Électroménager ». */
const simplifier = (texte: string) =>
  texte
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Matériels de la boutique, en cartes rangées par catégorie et sous-catégorie (Supabase, migrations 0007 et 0016). */
export function Materiels() {
  const agir = useAction()
  const notifier = useNotifier()
  const [materiels, setMateriels] = useState<MaterielAdmin[]>([])
  const [chargement, setChargement] = useState(serveurActif)
  const [lecture, setLecture] = useState('')
  // Fenêtre du formulaire : fermée, nouveau matériel, ou matériel à modifier.
  const [formulaire, setFormulaire] = useState<'ferme' | 'nouveau' | MaterielAdmin>('ferme')
  const [aSupprimer, setASupprimer] = useState<MaterielAdmin>()
  const [suppression, setSuppression] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [rubrique, setRubrique] = useState('')
  const [sousRubrique, setSousRubrique] = useState('')
  const [statut, setStatut] = useState<Statut>('tous')

  async function recharger() {
    try {
      setMateriels(await lireMateriels())
      setLecture('')
    } catch {
      setLecture('Les matériels n’ont pas pu être relus. Réessayez dans un instant.')
    } finally {
      setChargement(false)
    }
  }

  useEffect(() => {
    if (serveurActif) void recharger()
  }, [])

  async function basculer(m: MaterielAdmin) {
    const fait = await agir(
      async () => void (await enregistrerMateriel(m.id, { ...m, actif: !m.actif })),
      m.actif ? 'Matériel retiré de la boutique' : 'Matériel remis en vente',
      m.nom,
    )
    if (fait) await recharger()
  }

  async function supprimer(m: MaterielAdmin) {
    setSuppression(true)
    const probleme = await supprimerMateriel(m.id)
    setSuppression(false)
    setASupprimer(undefined)
    if (probleme) return notifier('Suppression refusée', probleme, 'erreur')
    notifier('Matériel supprimé', m.nom)
    await recharger()
  }

  if (!serveurActif)
    return (
      <PageConsole>
        <EnTeteAdmin>Boutique matériels</EnTeteAdmin>
        <p>Supabase n’est pas branché : les matériels ne peuvent pas être gérés depuis ici.</p>
      </PageConsole>
    )

  const mots = simplifier(recherche).split(/\s+/).filter(Boolean)
  const choixRubrique = rubriques.find((r) => r.id === rubrique)
  const filtres = mots.length > 0 || Boolean(rubrique) || Boolean(sousRubrique) || statut !== 'tous'
  const trouves = materiels.filter((m) => {
    if (sousRubrique && m.sousRubrique !== sousRubrique) return false
    if (choixRubrique && !choixRubrique.sousRubriques.some((s) => s.id === m.sousRubrique)) return false
    if (statut === 'visibles' && !m.actif) return false
    if (statut === 'retires' && m.actif) return false
    if (statut === 'rupture' && m.stock > 0) return false
    if (statut === 'racheter' && !aRacheter(m)) return false
    const fiche = simplifier([m.nom, m.nomCourt, m.detail, m.etat, m.qualite, m.id].join(' '))
    return mots.every((mot) => fiche.includes(mot))
  })

  // Rangement : catégorie, puis sous-catégorie, dans l'ordre de la boutique. Les autres à la fin.
  const groupes = [
    ...rubriques.map((r) => ({
      id: r.id,
      nom: r.nom,
      sous: r.sousRubriques
        .map((s) => ({ id: s.id, nom: s.nom, materiels: trouves.filter((m) => m.sousRubrique === s.id) }))
        .filter((s) => s.materiels.length),
    })),
    {
      id: 'autres',
      nom: 'Sans catégorie',
      sous: [
        {
          id: 'autres',
          nom: 'À ranger',
          materiels: trouves.filter((m) => !sousRubriques.some((s) => s.id === m.sousRubrique)),
        },
      ].filter((s) => s.materiels.length),
    },
  ].filter((g) => g.sous.length)

  const reinitialiser = () => {
    setRecherche('')
    setRubrique('')
    setSousRubrique('')
    setStatut('tous')
  }

  return (
    <PageConsole>
      <EnTeteAdmin>Boutique matériels</EnTeteAdmin>
      <PrixAValider genre="produit" />
      <div className={styles.entre}>
        <p className={styles.moyen}>
          {chargement
            ? 'Chargement des matériels…'
            : filtres
              ? `${trouves.length} matériel${trouves.length > 1 ? 's' : ''} sur ${materiels.length}`
              : `${materiels.length} matériel${materiels.length > 1 ? 's' : ''} · ${materiels.filter((m) => m.actif).length} visibles`}
        </p>
        <Bouton onClick={() => setFormulaire('nouveau')}>
          <Plus size={16} aria-hidden="true" />
          Ajouter un matériel
        </Bouton>
      </div>

      <div className={styles.filtresBoutique} role="search">
        <Champ
          label="Rechercher un matériel"
          masquerLabel
          type="search"
          icone={Search}
          autoComplete="off"
          placeholder="Rechercher par nom, marque, état…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
        <Liste
          label="Catégorie"
          masquerLabel
          value={rubrique}
          onChange={(e) => {
            setRubrique(e.target.value)
            setSousRubrique('')
          }}
        >
          <option value="">Toutes les catégories</option>
          {rubriques.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nom}
            </option>
          ))}
        </Liste>
        <Liste label="Sous-catégorie" masquerLabel value={sousRubrique} onChange={(e) => setSousRubrique(e.target.value)}>
          <option value="">Toutes les sous-catégories</option>
          {(choixRubrique ? [choixRubrique] : rubriques).flatMap((r) =>
            r.sousRubriques.map((s) => (
              <option key={s.id} value={s.id}>
                {choixRubrique ? s.nom : `${r.nom} — ${s.nom}`}
              </option>
            )),
          )}
        </Liste>
        <Liste label="Statut" masquerLabel value={statut} onChange={(e) => setStatut(e.target.value as Statut)}>
          {Object.entries(statuts).map(([v, nom]) => (
            <option key={v} value={v}>
              {nom}
            </option>
          ))}
        </Liste>
        {filtres && (
          <Bouton variante="contour" onClick={reinitialiser}>
            <X size={16} aria-hidden="true" />
            Effacer les filtres
          </Bouton>
        )}
      </div>

      {lecture && (
        <Encart ton="erreur" rond={false} role="alert">
          {lecture}
        </Encart>
      )}

      {!chargement && !groupes.length && (
        <EtatVide icone={Package} titre={filtres ? 'Aucun résultat' : 'Aucun matériel'}>
          {filtres
            ? 'Aucun matériel ne correspond à ces filtres. Modifiez la recherche ou effacez les filtres.'
            : 'Ajoutez votre premier matériel avec le bouton « Ajouter un matériel ».'}
        </EtatVide>
      )}

      {groupes.map((g) => (
        <details key={g.id} className={styles.categorie} open>
          <summary>
            <h2 className={styles.h3}>{g.nom}</h2>
            <span className={styles.petit}>
              {g.sous.reduce((n, s) => n + s.materiels.length, 0)} matériel
              {g.sous.reduce((n, s) => n + s.materiels.length, 0) > 1 ? 's' : ''}
            </span>
          </summary>
          {g.sous.map((s) => (
            <section key={s.id} className={styles.colonne} aria-label={s.nom}>
              <h3 className={styles.fort}>
                {s.nom} <span className={styles.petit}>({s.materiels.length})</span>
              </h3>
              <div className={styles.grilleMateriels}>
                {s.materiels.map((m) => (
                  <CarteMateriel
                    key={m.id}
                    m={m}
                    onModifier={() => setFormulaire(m)}
                    onBasculer={() => void basculer(m)}
                    onSupprimer={() => setASupprimer(m)}
                  />
                ))}
              </div>
            </section>
          ))}
        </details>
      ))}

      {formulaire !== 'ferme' && (
        <FormulaireMateriel
          key={formulaire === 'nouveau' ? 'nouveau' : formulaire.id}
          enEdition={formulaire === 'nouveau' ? undefined : formulaire}
          onFermer={() => setFormulaire('ferme')}
          onEnregistre={async () => {
            setFormulaire('ferme')
            await recharger()
          }}
        />
      )}

      {aSupprimer && (
        <Modale
          icone={Trash2}
          titre={`Supprimer « ${aSupprimer.nomCourt || aSupprimer.nom} » ?`}
          onFermer={() => setASupprimer(undefined)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setASupprimer(undefined)}>
                Annuler
              </Bouton>
              <Bouton variante="marine" className={styles.danger} chargement={suppression} onClick={() => void supprimer(aSupprimer)}>
                <Trash2 size={16} aria-hidden="true" />
                Supprimer définitivement
              </Bouton>
            </>
          }
        >
          <p>Le matériel disparaît de la boutique et de cette liste. Cette action ne peut pas être annulée.</p>
          <p className={styles.petit}>
            Pour le cacher seulement quelque temps (rupture, arrivage), utilisez plutôt « Retirer de la boutique ».
          </p>
        </Modale>
      )}
    </PageConsole>
  )
}

function CarteMateriel({
  m,
  onModifier,
  onBasculer,
  onSupprimer,
}: {
  m: MaterielAdmin
  onModifier: () => void
  onBasculer: () => void
  onSupprimer: () => void
}) {
  return (
    <article className={`${styles.carteMateriel} ${m.actif ? '' : styles.carteRetiree}`}>
      <button type="button" className={styles.carteMaterielPhoto} onClick={onModifier} aria-label={`Modifier ${m.nom}`}>
        {m.photos[0] ? <img src={urlPhotoProduit(m.photos[0])} alt="" loading="lazy" /> : <Package size={32} aria-hidden="true" />}
      </button>
      <div className={styles.carteMaterielCorps}>
        <div className={styles.groupe}>
          <Badge ton={m.actif ? 'succes' : 'neutre'}>{m.actif ? 'Visible' : 'Retiré'}</Badge>
          <Badge ton={m.etat === 'Neuf' ? 'info' : 'attente'}>{m.etat}</Badge>
          {m.stock === 0 && <Badge ton="erreur">Rupture</Badge>}
          {m.stock > 0 && aRacheter(m) && <Badge ton="orange">À racheter</Badge>}
        </div>
        <p className={styles.fort}>{m.nom}</p>
        <p className={styles.orange}>
          <b>{m.prix ? fcfa(m.prix) : 'Prix à venir'}</b>
        </p>
        <p className={styles.petit}>
          Stock : {m.stock} (alerte à {m.seuil ?? 2}) · Garantie : {m.garantie}
          {m.photos.length > 0 && ` · ${m.photos.length} photo${m.photos.length > 1 ? 's' : ''}`}
        </p>
      </div>
      <div className={styles.carteMaterielActions}>
        <Bouton variante="contour" taille="petit" onClick={onModifier}>
          <Pencil size={14} aria-hidden="true" />
          Modifier
        </Bouton>
        <span className={styles.icones}>
          <button
            type="button"
            onClick={onBasculer}
            aria-label={m.actif ? `Retirer ${m.nom} de la boutique` : `Remettre ${m.nom} en vente`}
            title={m.actif ? 'Retirer de la boutique' : 'Remettre en vente'}
          >
            {m.actif ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button type="button" onClick={onSupprimer} aria-label={`Supprimer ${m.nom}`} title="Supprimer">
            <Trash2 size={16} />
          </button>
        </span>
      </div>
    </article>
  )
}

/** Ajout ou modification d'un matériel, dans une fenêtre. */
function FormulaireMateriel({
  enEdition,
  onFermer,
  onEnregistre,
}: {
  enEdition?: MaterielAdmin
  onFermer: () => void
  onEnregistre: () => Promise<void>
}) {
  const agir = useAction()
  const secretaire = useAdmin().role === 'secretaire'
  const [photos, setPhotos] = useState<string[]>(enEdition?.photos ?? [])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [fondBlanc, setFondBlanc] = useState(true)
  const formulaire = useRef<HTMLFormElement>(null)
  const champ = (nom: string) => formulaire.current?.elements.namedItem(nom) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null

  /** Ouvre une recherche d'images avec le nom saisi (nouvel onglet). */
  function chercherPhoto() {
    const nom = champ('nom')?.value.trim() ?? ''
    if (nom.length < 2) return setErreur('Indiquez d’abord le nom du matériel, puis cherchez sa photo.')
    window.open(lienRecherchePhoto(nom), '_blank', 'noopener')
  }

  /** Remplit les champs encore vides avec le modèle de la sous-rubrique. */
  function remplirModele() {
    const nom = champ('nom')?.value.trim() ?? ''
    const sousRubrique = champ('sousRubrique')?.value ?? ''
    if (nom.length < 2 || !sousRubrique) return setErreur('Indiquez le nom et la sous-rubrique, puis remplissez avec le modèle.')
    const m = modeleMateriel(nom, sousRubrique, champ('etat')?.value === 'Reconditionné' ? 'Reconditionné' : 'Neuf')
    let remplis = 0
    for (const [nomChamp, valeur] of Object.entries(m)) {
      const c = champ(nomChamp)
      if (c && !c.value.trim() && valeur) {
        c.value = valeur
        remplis++
      }
    }
    setErreur('')
    setInfo(remplis ? `${remplis} champ${remplis > 1 ? 's' : ''} rempli${remplis > 1 ? 's' : ''} avec le modèle : relisez et complétez les caractéristiques.` : 'Les champs sont déjà remplis : rien n’a été remplacé.')
  }

  async function ajouterPhotos(fichiers: FileList | File[] | null) {
    if (!fichiers?.length) return
    setEnvoi(true)
    setErreur('')
    setInfo('')
    try {
      const noms: string[] = []
      let nonUni = 0
      for (const f of Array.from(fichiers)) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) throw new Error('format')
        if (f.size > 15 * 1024 * 1024) throw new Error('trop_lourd')
        // Migration 0033 : photo détourée sur fond blanc dans le navigateur avant l'envoi (version gratuite).
        let envoye = f
        if (fondBlanc) {
          const r = await mettreSurFondBlanc(f)
          envoye = r.fichier
          if (r.fondNonUni) nonUni++
        }
        if (envoye.size > 5 * 1024 * 1024) throw new Error('trop_lourd')
        noms.push(await envoyerPhotoMateriel(envoye))
      }
      setPhotos((p) => [...p, ...noms])
      if (nonUni)
        setInfo(
          `${nonUni > 1 ? `${nonUni} photos avaient` : 'La photo avait'} un fond chargé (photo en situation) : vérifiez l’aperçu, ou choisissez une photo du produit seul sur fond uni.`,
        )
    } catch (e) {
      setErreur(
        (e as Error).message === 'trop_lourd'
          ? 'Une photo est trop lourde. Choisissez une image plus légère.'
          : (e as Error).message === 'format'
            ? 'Ce fichier n’est pas une photo JPG, PNG ou WebP.'
          : 'La photo n’a pas pu être envoyée. Vérifiez qu’il s’agit d’un JPG, PNG ou WebP.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const lire = (nom: string) => String(champs.get(nom) ?? '').trim()
    const prixSaisi = lire('prix')
    const stockSaisi = lire('stock')
    const seuil = Number(lire('seuil').replace(/\D/g, '') || 2)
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
    if (seuil > 1000) return setErreur('Le seuil d’alerte va de 0 à 1 000.')
    if (materiel.garantie.length < 1) return setErreur('Indiquez la garantie.')
    const id = enEdition?.id ?? null
    // Migration 0042 : le prix saisi par la secrétaire attend le gérant.
    const propose = secretaire && (!id || materiel.prix !== enEdition?.prix)
    const fait = await agir(
      async () => {
        const nouvelId = await enregistrerMateriel(id, materiel)
        if (seuil !== (enEdition?.seuil ?? 2)) {
          const refus = await reglerSeuil(nouvelId ?? id!, seuil)
          if (refus) throw new Error(refus)
        }
      },
      propose ? 'Prix proposé au gérant' : id ? 'Matériel modifié' : 'Matériel ajouté',
      propose
        ? id
          ? `${materiel.nom} : ${fcfa(materiel.prix)} s’appliquera quand le gérant l’acceptera.`
          : `${materiel.nom} sera mis en vente quand le gérant acceptera son prix.`
        : materiel.nom,
    )
    if (fait) await onEnregistre()
  }

  return (
    <Modale large icone={enEdition ? Pencil : PackagePlus} titre={enEdition ? `Modifier « ${enEdition.nom} »` : 'Ajouter un matériel'} onFermer={onFermer}>
      <Carte>
        <form ref={formulaire} className={styles.colonne} onSubmit={enregistrer} onChange={() => setErreur('')} noValidate>
          <div className={styles.groupe}>
            <Bouton variante="contour" onClick={remplirModele}>
              <WandSparkles size={16} aria-hidden="true" /> Remplir avec le modèle
            </Bouton>
            <Bouton variante="contour" onClick={chercherPhoto}>
              <ImagePlus size={16} aria-hidden="true" /> Chercher une photo sur le web
            </Bouton>
          </div>
          <p className={styles.petit}>
            Saisissez le nom et la sous-rubrique : le modèle remplit les champs vides (description, caractéristiques à compléter, garantie).
            La recherche ouvre des photos du produit sur fond blanc : enregistrez-en une, ou copiez-la et collez-la dans la zone des photos.
          </p>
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
            <Champ
              label="Prix (FCFA) *"
              name="prix"
              inputMode="numeric"
              placeholder="185000"
              defaultValue={enEdition?.prix}
            />
            <Champ label="Stock" name="stock" inputMode="numeric" placeholder="5" defaultValue={enEdition?.stock} />
            <Champ label="Alerte de rachat à (stock)" name="seuil" inputMode="numeric" placeholder="2" defaultValue={enEdition?.seuil ?? 2} />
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
          <div
            className={styles.colonne}
            onPaste={(e: ClipboardEvent<HTMLDivElement>) => {
              const images = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'))
              if (images.length) {
                e.preventDefault()
                void ajouterPhotos(images)
              }
            }}
          >
            <span className={styles.petit}>Photos (JPG, PNG ou WebP). Vous pouvez aussi coller une image copiée (Ctrl+V) ici.</span>
            <div className={styles.groupe}>
              {photos.map((nom, i) => (
                <span key={nom} style={{ position: 'relative' }}>
                  <img src={urlPhotoProduit(nom)} alt="" width={72} height={72} style={{ objectFit: 'contain', borderRadius: 8, background: '#fff' }} />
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
            <textarea
              aria-label="Coller une photo"
              placeholder="Cliquez ici puis Ctrl+V pour coller une photo copiée"
              rows={1}
              value=""
              onChange={() => {}}
              disabled={envoi}
              style={{ resize: 'none', padding: 8, borderRadius: 8 }}
            />
            <label className={styles.petit} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={fondBlanc} onChange={(e) => setFondBlanc(e.currentTarget.checked)} />
              Mettre la photo sur fond blanc et la centrer automatiquement
            </label>
            {envoi && <span className={styles.petit}>{fondBlanc ? 'Mise sur fond blanc et envoi des photos…' : 'Envoi des photos…'}</span>}
            {info && (
              <Encart ton="info" rond={false}>
                {info}
              </Encart>
            )}
          </div>
          <Case name="actif" defaultChecked={enEdition?.actif ?? true}>
            Visible sur la boutique
          </Case>
          {secretaire && (
            <p className={styles.petit}>
              Un nouveau prix est proposé au gérant : il s’applique quand il l’accepte. Un nouveau matériel reste hors vente jusque-là.
            </p>
          )}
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
            <Bouton variante="contour" onClick={onFermer}>
              Annuler
            </Bouton>
          </div>
        </form>
      </Carte>
    </Modale>
  )
}
