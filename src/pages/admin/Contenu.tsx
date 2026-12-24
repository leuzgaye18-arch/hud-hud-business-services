import { History } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart } from '../../components/ui'
import { publierContenu, useAdmin } from '../../donnees/administration'
import { lireZones, type Contenu as Textes } from '../../donnees/site'
import listes from '../commande/listes.module.css'
import { serveurActif } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import { AInstaller, alpha, EnTeteAdmin, Tri, useAction } from './commun'
import { HorairesAdmin } from './HorairesAdmin'

const champs: [keyof Textes, string, boolean?][] = [
  ['slogan', 'Slogan de marque'],
  ['whatsapp', 'Numéro WhatsApp officiel'],
  ['telephone', 'Téléphone accueil'],
  ['courriel', 'Courriel de contact'],
  ['adresse', 'Adresse siège / atelier'],
  ['promotion', 'Promotion bannière principale'],
  ['bandeau', 'Bandeau d’annonce en haut de page', true],
  ['zones', 'Zones desservies (séparées par virgules)', true],
]

const tris = {
  recents: 'Plus récents',
  anciens: 'Plus anciens',
  acteur: 'Acteur (A à Z)',
  action: 'Action (A à Z)',
  cible: 'Cible (A à Z)',
}

function verifier(c: Textes) {
  const vide = champs.find(([cle]) => !c[cle])
  if (vide) return `Remplissez « ${vide[1]} ».`
  if ('erreur' in lireNumero(c.whatsapp)) return 'Le numéro WhatsApp doit avoir 9 chiffres, par exemple 77 123 45 67.'
  if ('erreur' in lireNumero(c.telephone)) return 'Le téléphone doit avoir 9 chiffres, par exemple 33 809 45 44.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.courriel)) return 'Le courriel n’est pas valide.'
  if (!lireZones(c.zones).length) return 'Indiquez au moins une zone.'
  return ''
}

/** Figma : « Admin Contenu & Journal » (1325:172110). */
export function Contenu() {
  const { contenu, journal, siteInstalle } = useAdmin()
  const notifier = useNotifier()
  const agir = useAction()
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [tri, setTri] = useState<keyof typeof tris>('recents')
  // Le journal arrive déjà du plus récent au plus ancien.
  const lignes = useMemo(() => {
    if (tri === 'recents') return journal
    if (tri === 'anciens') return [...journal].reverse()
    return [...journal].sort((a, b) => alpha(a[tri], b[tri]))
  }, [journal, tri])

  async function publier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const saisie = new FormData(e.currentTarget)
    const nouveau = { ...contenu }
    for (const [cle] of champs) nouveau[cle] = String(saisie.get(cle)).trim()
    const probleme = verifier(nouveau)
    setErreur(probleme)
    if (probleme) return
    if (serveurActif) {
      for (const cle of ['whatsapp', 'telephone'] as const) {
        const lu = lireNumero(nouveau[cle])
        if ('numero' in lu) nouveau[cle] = lu.numero
      }
      nouveau.zones = lireZones(nouveau.zones).join(', ')
    }
    const changes = champs.filter(([cle]) => nouveau[cle] !== contenu[cle]).map(([, nom]) => nom)
    if (!changes.length) return notifier('Aucun changement', 'Les textes sont déjà à jour.', 'info')
    setEnvoi(true)
    await agir(
      () => publierContenu(nouveau, changes.join(', ')),
      'Modifications enregistrées',
      serveurActif ? 'Le site public est à jour.' : 'Démonstration : le site public n’est pas modifié.',
    )
    setEnvoi(false)
  }

  return (
    <PageConsole>
      <EnTeteAdmin>Contenu & Journal</EnTeteAdmin>
      {serveurActif && !siteInstalle ? (
        <AInstaller />
      ) : (
        <Carte grandTitre titre="Gestion du contenu & identité Hud Hud">
          <form className={styles.colonne} onSubmit={publier} onChange={() => setErreur('')} noValidate>
            <div className={styles.champs}>
              {champs.map(([cle, nom, large]) => (
                <Champ
                  key={cle}
                  label={nom}
                  name={cle}
                  defaultValue={contenu[cle]}
                  large={large}
                  maxLength={cle === 'zones' ? 600 : cle === 'promotion' ? 60 : 160}
                />
              ))}
            </div>
            {erreur && (
              <Encart ton="erreur" rond={false} role="alert">
                {erreur}
              </Encart>
            )}
            {!serveurActif && (
              <Encart ton="attente" rond={false}>
                Démonstration : ces textes sont gardés dans ce navigateur et ne changent pas encore le site public.
              </Encart>
            )}
            <div className={styles.groupe}>
              <Bouton type="submit" chargement={envoi}>
                Publier les modifications
              </Bouton>
            </div>
          </form>
        </Carte>
      )}
      {!(serveurActif && !siteInstalle) && <HorairesAdmin key={contenu.horaires} />}
      <Carte className={styles.carteTable}>
        <div className={`${styles.entre} ${styles.enteteTable}`}>
          <h2 className={`${styles.h3} ${styles.avecIcone}`}>
            <History size={16} aria-hidden="true" />
            Journal d’activité et traçabilité sécurité
          </h2>
          <Tri quoi="le journal" options={tris} valeur={tri} onChange={setTri} />
        </div>
        <table className={listes.tableau}>
          <thead>
            <tr>
              {['Horodatage', 'Acteur', 'Action', 'Cible', 'Détails'].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map((j, i) => (
              <tr key={i}>
                <td data-nom="Horodatage" className={styles.petit}>
                  {j.date}
                </td>
                <td data-nom="Acteur">{j.acteur}</td>
                <td data-nom="Action" className={styles.orange}>
                  {j.action}
                </td>
                <td data-nom="Cible" className={styles.etiquette}>
                  {j.cible}
                </td>
                <td data-nom="Détails">{j.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
    </PageConsole>
  )
}
