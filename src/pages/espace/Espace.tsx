import {
  ArrowRight,
  FileText,
  LogOut,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  UserCheck,
  Wrench,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import awaImg from '../../assets/portraits/awa.webp'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import {
  Badge,
  Carte,
  Champ,
  Encart,
  EnTetePage,
  Filtres,
  Page,
  PastilleIcone,
} from '../../components/ui'
import { dossiers } from '../../donnees/dossiers'
import { dateLongue, fcfa } from '../../donnees/format'
import { connecter, statuts, totalDe, useMagasin } from '../../donnees/magasin'
import styles from './Espace.module.css'

type Vue = 'apercu' | 'dossiers' | 'commandes'

const tonDossier = { attente: 'attente', cours: 'orange', termine: 'succes' } as const

/** Espace personnel client (session locale de démonstration). */
export function Espace() {
  const { session, commandes, panier } = useMagasin()
  const notifier = useNotifier()
  const [nom, setNom] = useState('')
  const [contact, setContact] = useState('')
  const [erreur, setErreur] = useState<string | undefined>()
  const [vue, setVue] = useState<Vue>('apercu')

  const nbPanier = panier.reduce((s, l) => s + l.qte, 0)
  const dossiersActifs = dossiers.filter((d) => d.statut !== 'termine').length

  function ouvrirSession(e: FormEvent) {
    e.preventDefault()
    if (nom.trim().length < 2 || contact.trim().length < 5) {
      setErreur('Saisissez votre nom et votre numéro WhatsApp ou adresse e-mail.')
      return
    }
    setErreur(undefined)
    connecter({ nom: nom.trim(), contact: contact.trim() })
    notifier('Connecté', `Bienvenue ${nom.trim()}`)
  }

  function entrerDemo() {
    connecter({ nom: 'Awa Mbaye', contact: '+221 77 410 33 90' })
    notifier('Mode démonstration actif', 'Connecté en tant que Awa Mbaye')
  }

  if (!session) {
    return (
      <Page>
        <EnTetePage
          fil={[
            { libelle: 'Accueil', vers: '/client' },
            { libelle: 'Mon Espace' },
          ]}
          titre="Mon Espace client"
        >
          Centralisez vos demandes d’intervention, vos commandes matériel, vos reçus et vos factures.
        </EnTetePage>

        <div className={styles.connexion}>
          <Carte titre="Se connecter (démonstration locale)">
            <Encart ton="info">
              Les comptes serveur ne sont pas encore branchés : cette connexion est mémorisée uniquement dans votre navigateur.
            </Encart>
            <form className={styles.formulaire} onSubmit={ouvrirSession} noValidate>
              <Champ
                label="Nom complet"
                placeholder="Ex. Awa Mbaye"
                autoComplete="name"
                value={nom}
                onChange={(e) => {
                  setNom(e.target.value)
                  setErreur(undefined)
                }}
              />
              <Champ
                label="Téléphone (WhatsApp) ou e-mail"
                placeholder="+221 77 410 33 90"
                value={contact}
                onChange={(e) => {
                  setContact(e.target.value)
                  setErreur(undefined)
                }}
              />
              {erreur && <Encart ton="erreur" role="alert">{erreur}</Encart>}
              <Bouton type="submit" taille="large">
                Accéder à mon espace
                <ArrowRight size={16} aria-hidden="true" />
              </Bouton>
              <Bouton variante="contour" taille="large" onClick={entrerDemo}>
                <UserCheck size={16} aria-hidden="true" />
                Essayer avec le profil démo (Awa Mbaye)
              </Bouton>
            </form>
          </Carte>

          <Carte titre="Accès rapide sans compte">
            <div className={styles.liste}>
              <div className={styles.ligne}>
                <div>
                  <h3>Suivre un dossier</h3>
                  <p>Avec votre code HH-2026-0000</p>
                </div>
                <Bouton variante="contour" taille="petit" to="/client/suivi">
                  Ouvrir
                </Bouton>
              </div>
              <div className={styles.ligne}>
                <div>
                  <h3>Demander un devis</h3>
                  <p>Estimation claire en FCFA</p>
                </div>
                <Bouton variante="contour" taille="petit" to="/client/devis">
                  Ouvrir
                </Bouton>
              </div>
              <div className={styles.ligne}>
                <div>
                  <h3>Mes commandes locales</h3>
                  <p>{commandes.length} commande(s) enregistrée(s)</p>
                </div>
                <Bouton variante="contour" taille="petit" to="/client/commandes">
                  Ouvrir
                </Bouton>
              </div>
            </div>
          </Carte>
        </div>
      </Page>
    )
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Mon Espace' },
        ]}
        titre={`Bonjour, ${session.nom}`}
        actions={
          <Bouton
            variante="contour"
            taille="large"
            onClick={() => {
              connecter(null)
              notifier('Déconnecté', 'Votre session locale a été fermée.', 'info')
            }}
          >
            <LogOut size={16} aria-hidden="true" />
            Se déconnecter
          </Bouton>
        }
      >
        Retrouvez vos dossiers d’intervention, vos commandes et vos documents en un seul endroit.
      </EnTetePage>

      <Carte>
        <div className={styles.profil}>
          <div className={styles.identite}>
            <img src={awaImg} alt="" />
            <div>
              <h2>{session.nom}</h2>
              <p>{session.contact} · Client Hud Hud (session locale)</p>
            </div>
          </div>
          <Badge ton="succes">Profil actif</Badge>
        </div>
      </Carte>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <PastilleIcone icone={Wrench} ton="orange" taille={42} />
          <div>
            <strong>{dossiersActifs}</strong>
            <span>Dossier(s) en cours</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Package} ton="info" taille={42} />
          <div>
            <strong>{commandes.length}</strong>
            <span>Commande(s) enregistrée(s)</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={ShoppingCart} ton="succes" taille={42} />
          <div>
            <strong>{nbPanier}</strong>
            <span>Article(s) dans le panier</span>
          </div>
        </div>
      </div>

      <Filtres
        label="Sections de Mon Espace"
        options={[
          { valeur: 'apercu', libelle: 'Aperçu' },
          { valeur: 'dossiers', libelle: `Dossiers (${dossiers.length})` },
          { valeur: 'commandes', libelle: `Commandes (${commandes.length})` },
        ]}
        valeur={vue}
        onChange={setVue}
      />

      {(vue === 'apercu' || vue === 'dossiers') && (
        <Carte titre="Dossiers d’intervention récents">
          <div className={styles.liste}>
            {(vue === 'apercu' ? dossiers.slice(0, 2) : dossiers).map((d) => (
              <div key={d.code} className={styles.ligne}>
                <div>
                  <h3>
                    {d.code}
                    <Badge ton={tonDossier[d.statut]}>{d.badge}</Badge>
                  </h3>
                  <p>{d.objet}</p>
                  <p>{d.resume}</p>
                </div>
                <Bouton variante="marine" taille="petit" to={`/client/suivi/${d.code}`}>
                  <Search size={14} aria-hidden="true" />
                  Suivre
                </Bouton>
              </div>
            ))}
          </div>
        </Carte>
      )}

      {(vue === 'apercu' || vue === 'commandes') && (
        <Carte titre="Commandes matériel">
          <div className={styles.liste}>
            {(vue === 'apercu' ? commandes.slice(0, 2) : commandes).map((c) => {
              const s = statuts[c.statut]
              return (
                <div key={c.numero} className={styles.ligne}>
                  <div>
                    <h3>
                      {c.numero}
                      <Badge ton={s.ton}>{s.nom}</Badge>
                    </h3>
                    <p>
                      {dateLongue(c.date)} · {fcfa(totalDe(c.articles, c.livraison.mode))}
                    </p>
                  </div>
                  <div className={styles.actionsLigne}>
                    <Bouton variante="contour" taille="petit" to={`/client/commandes/${c.numero}/recu`}>
                      Reçu
                    </Bouton>
                    <Bouton variante="contour" taille="petit" to={`/client/commandes/${c.numero}/facture`}>
                      <FileText size={14} aria-hidden="true" />
                      Facture
                    </Bouton>
                  </div>
                </div>
              )
            })}
          </div>
        </Carte>
      )}

      <div className={styles.raccourcis}>
        <Bouton variante="primaire" taille="large" to="/client/devis">
          <Wrench size={16} aria-hidden="true" />
          Nouveau devis
        </Bouton>
        <Bouton variante="marine" taille="large" to="/client/materiel">
          <ShoppingCart size={16} aria-hidden="true" />
          Boutique matériel
        </Bouton>
        <Bouton variante="contour" taille="large" to="/client/abonnements">
          <ShieldCheck size={16} aria-hidden="true" />
          Abonnements TPE
        </Bouton>
      </div>
    </Page>
  )
}
