import { UserMinus, UserPlus, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, EtatVide, Liste } from '../../components/ui'
import { enregistrerMembre, retirerMembre, useAdmin } from '../../donnees/administration'
import { dateLongue } from '../../donnees/format'
import { roles, type RoleAdmin } from '../../donnees/equipe'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin, useEssai } from './commun'

/** Migration 0026 : membres de l'administration (gérant seulement). */
export function Equipe() {
  const { equipe = [], moiAdmin } = useAdmin()
  const essai = useEssai()
  const [courriel, setCourriel] = useState('')
  const [nom, setNom] = useState('')
  const [role, setRole] = useState<RoleAdmin>('secretaire')

  return (
    <PageConsole>
      <EnTeteAdmin>Équipe de l’administration</EnTeteAdmin>
      <Carte>
        <h2 className={styles.fort}>Les deux rôles</h2>
        <ul className={styles.relances}>
          {Object.entries(roles).map(([k, r]) => (
            <li key={k}>
              <div>
                <p className={styles.fort}>{r.nom}</p>
                <p className={styles.discret}>{r.texte}</p>
              </div>
            </li>
          ))}
        </ul>
      </Carte>
      <Carte>
        <h2 className={styles.fort}>Ajouter un membre ou changer son rôle</h2>
        <p className={styles.discret}>
          {serveurActif
            ? '1. Créez d’abord son compte dans Supabase : Authentication → Users → Add user (courriel et mot de passe). 2. Indiquez ici le même courriel, son nom et son rôle. Il se connecte ensuite sur la page de connexion de l’administration.'
            : 'Démonstration : le membre est ajouté à la liste, sans vrai compte.'}
        </p>
        <div className={styles.champs}>
          <Champ label="Courriel du compte" type="email" value={courriel} onChange={(e) => setCourriel(e.target.value)} placeholder="khady@hudhud-services.sn" />
          <Champ label="Nom affiché" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Khady Fall" />
          <Liste label="Rôle" value={role} onChange={(e) => setRole(e.target.value as RoleAdmin)}>
            {Object.entries(roles).map(([k, r]) => (
              <option key={k} value={k}>
                {r.nom}
              </option>
            ))}
          </Liste>
        </div>
        <div className={styles.rangee}>
          <Bouton
            variante="marine"
            disabled={!courriel.trim() || nom.trim().length < 2}
            onClick={() =>
              void essai(() => enregistrerMembre(courriel, nom, role), 'Membre enregistré', `${nom.trim()} : ${roles[role].nom.toLowerCase()}.`).then((ok) => {
                if (!ok) return
                setCourriel('')
                setNom('')
              })
            }
          >
            <UserPlus size={14} aria-hidden="true" /> Enregistrer le membre
          </Bouton>
        </div>
      </Carte>
      {equipe.length === 0 ? (
        <EtatVide icone={UsersRound} titre="Équipe à charger">
          La liste apparaît une fois la migration 0026 exécutée.
        </EtatVide>
      ) : (
        <Carte>
          <h2 className={styles.fort}>Membres ({equipe.length})</h2>
          <ul className={styles.relances}>
            {equipe.map((m) => (
              <li key={m.id}>
                <div>
                  <p className={styles.groupe}>
                    <span className={styles.fort}>{m.nom}</span>
                    <Badge ton={m.role === 'gerant' ? 'orange' : 'neutre'}>{roles[m.role].nom}</Badge>
                    {m.id === moiAdmin && <Badge ton="succes">Vous</Badge>}
                  </p>
                  <p className={styles.discret}>
                    {m.courriel} · depuis le {dateLongue(m.ajouteLe)}
                  </p>
                </div>
                <div className={styles.rangee}>
                  <Bouton
                    variante="contour"
                    taille="petit"
                    onClick={() => {
                      setCourriel(m.courriel)
                      setNom(m.nom)
                      setRole(m.role === 'gerant' ? 'secretaire' : 'gerant')
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    Changer le rôle
                  </Bouton>
                  {m.id !== moiAdmin && (
                    <Bouton
                      variante="contour"
                      taille="petit"
                      onClick={() => void essai(() => retirerMembre(m), 'Membre retiré', `${m.nom} n’a plus accès à l’administration.`)}
                    >
                      <UserMinus size={14} aria-hidden="true" /> Retirer
                    </Bouton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </PageConsole>
  )
}
