import { Building2, MapPin, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Case, Champ, EnTetePage, EtatVide, Liste, Page } from '../../components/ui'
import { useMagasin } from '../../donnees/magasin'
import {
  enregistrerAdresse,
  enregistrerOrganisation,
  enregistrerTypeClient,
  messageOrganisation,
  supprimerAdresse,
  supprimerOrganisation,
  typesClient,
  useMesOrganisations,
  type AdresseClient,
  type MesOrganisations,
  type Organisation,
  type TypeClient,
} from '../../donnees/organisations'
import { zones } from '../../mise-en-page/zones'
import styles from './Organisations.module.css'

const AUTRE_ZONE = 'Autre quartier'

/** Action avec message de réussite ou d'erreur, puis relecture. */
function useAction(relire: () => Promise<void>) {
  const notifier = useNotifier()
  const [envoi, setEnvoi] = useState(false)
  return {
    envoi,
    agir: async (action: () => Promise<unknown>, titre: string, texte: string) => {
      setEnvoi(true)
      try {
        await action()
        await relire()
        notifier(titre, texte)
        return true
      } catch (e) {
        notifier('Enregistrement impossible', messageOrganisation(e), 'erreur')
        return false
      } finally {
        setEnvoi(false)
      }
    },
  }
}

/** Figma : « Phase 3 · Organisations et adresses » (bureau 1983:26947, mobile 1983:29138). */
export function OrganisationsEspace() {
  const { session } = useMagasin()
  const { reel, donnees, erreur, relire } = useMesOrganisations()
  if (!session) return <Navigate to="/client/connexion" replace />

  const entete = (
    <EnTetePage
      fil={[{ libelle: 'Mon profil', vers: '/client/espace/profil' }, { libelle: 'Organisations et adresses' }]}
      titre="Organisations et adresses"
      actions={
        <Bouton variante="contour" taille="large" to="/client/espace/profil">
          Retour au profil
        </Bouton>
      }
    >
      Pour les particuliers et les petites entreprises. Vos adresses se remplissent toutes seules dans vos demandes et vos commandes.
    </EnTetePage>
  )

  if (!reel)
    return (
      <Page>
        {entete}
        <EtatVide
          icone={Building2}
          titre="Connexion Google nécessaire"
          action={
            <Bouton variante="marine" to="/client/connexion">
              Se connecter avec Google
            </Bouton>
          }
        >
          Les organisations et les adresses sont enregistrées sur votre compte. Elles n’existent pas en compte de démonstration.
        </EtatVide>
      </Page>
    )

  return (
    <Page>
      {entete}
      {erreur && (
        <EtatVide icone={Building2} titre="Chargement impossible" action={<Bouton onClick={() => void relire()}>Réessayer</Bouton>}>
          Vérifiez votre connexion, puis réessayez.
        </EtatVide>
      )}
      {!donnees && !erreur && <p className={styles.discret}>Chargement…</p>}
      {donnees && (
        <div className={styles.colonnes}>
          <MesOrganisationsCarte d={donnees} relire={relire} />
          <MesAdressesCarte d={donnees} relire={relire} />
        </div>
      )}
    </Page>
  )
}

function MesOrganisationsCarte({ d, relire }: { d: MesOrganisations; relire: () => Promise<void> }) {
  const { envoi, agir } = useAction(relire)
  const [edition, setEdition] = useState<Organisation | 'nouvelle' | null>(null)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)

  return (
    <Carte grandTitre titre="Mes organisations">
      <ul className={styles.liste}>
        {d.organisations.map((o) =>
          edition !== 'nouvelle' && edition?.id === o.id ? (
            <li key={o.id}>
              <FormulaireOrganisation
                o={o}
                envoi={envoi}
                annuler={() => setEdition(null)}
                valider={(nom, activite) =>
                  agir(() => enregistrerOrganisation(o.id, nom, activite), 'Organisation modifiée', nom).then((ok) => ok && setEdition(null))
                }
              />
            </li>
          ) : (
            <li key={o.id} className={styles.ligne}>
              <span className={styles.icone} aria-hidden="true">
                <Building2 size={18} />
              </span>
              <div className={styles.texte}>
                <b>{o.nom}</b>
                <span>{o.activite ? `${o.activite} · ` : ''}Vous êtes responsable du compte</span>
                {o.facture_mensuelle && <Badge ton="info">Facture mensuelle</Badge>}
              </div>
              <div className={styles.actions}>
                {aSupprimer === o.id ? (
                  <>
                    <Bouton
                      variante="contour"
                      chargement={envoi}
                      onClick={() =>
                        void agir(() => supprimerOrganisation(o.id), 'Organisation supprimée', `${o.nom} ne fait plus partie de votre compte.`).then(() =>
                          setASupprimer(null),
                        )
                      }
                    >
                      Confirmer la suppression
                    </Bouton>
                    <Bouton variante="contour" onClick={() => setASupprimer(null)}>
                      Garder
                    </Bouton>
                  </>
                ) : (
                  <>
                    <Bouton variante="contour" aria-label={`Modifier ${o.nom}`} onClick={() => setEdition(o)}>
                      <Pencil size={16} aria-hidden="true" /> Modifier
                    </Bouton>
                    <Bouton variante="contour" aria-label={`Supprimer ${o.nom}`} onClick={() => setASupprimer(o.id)}>
                      <Trash2 size={16} aria-hidden="true" /> Supprimer
                    </Bouton>
                  </>
                )}
              </div>
            </li>
          ),
        )}
        <li className={styles.ligne}>
          <span className={styles.icone} aria-hidden="true">
            <UserRound size={18} />
          </span>
          <div className={styles.texte}>
            <b>Compte personnel</b>
            <span>{typesClient[d.type_client]}</span>
          </div>
        </li>
      </ul>

      {edition === 'nouvelle' ? (
        <FormulaireOrganisation
          envoi={envoi}
          annuler={() => setEdition(null)}
          valider={(nom, activite) =>
            agir(() => enregistrerOrganisation(null, nom, activite), 'Organisation ajoutée', `${nom} est rattachée à votre compte.`).then(
              (ok) => ok && setEdition(null),
            )
          }
        />
      ) : (
        d.organisations.length < 5 && (
          <Bouton variante="contour" onClick={() => setEdition('nouvelle')}>
            <Plus size={16} aria-hidden="true" /> Ajouter une organisation
          </Bouton>
        )
      )}
      <ChoixType type={d.type_client} relire={relire} />
    </Carte>
  )
}

function FormulaireOrganisation({
  o,
  envoi,
  annuler,
  valider,
}: {
  o?: Organisation
  envoi: boolean
  annuler: () => void
  valider: (nom: string, activite: string) => void
}) {
  const [nom, setNom] = useState(o?.nom ?? '')
  const [activite, setActivite] = useState(o?.activite ?? '')
  const envoyer = (e: FormEvent) => {
    e.preventDefault()
    valider(nom, activite)
  }
  return (
    <form className={styles.formulaire} onSubmit={envoyer} aria-label={o ? `Modifier ${o.nom}` : 'Nouvelle organisation'}>
      <Champ label="Nom de l’organisation" maxLength={120} required value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. : Boutique Ndiaye" />
      <Champ
        label="Activité (facultatif)"
        maxLength={80}
        value={activite}
        onChange={(e) => setActivite(e.target.value)}
        placeholder="Ex. : quincaillerie, cabinet, école"
      />
      <div className={styles.boutons}>
        <Bouton type="submit" variante="marine" chargement={envoi} disabled={nom.trim().length < 2}>
          Enregistrer l’organisation
        </Bouton>
        <Bouton variante="contour" onClick={annuler}>
          Annuler
        </Bouton>
      </div>
    </form>
  )
}

/** Particulier ou entreprise : préremplit le profil (« Particulier ou entreprise » dans la maquette). */
function ChoixType({ type, relire }: { type: TypeClient; relire: () => Promise<void> }) {
  const { envoi, agir } = useAction(relire)
  return (
    <fieldset className={styles.type} disabled={envoi}>
      <legend>Vous êtes</legend>
      {(Object.keys(typesClient) as TypeClient[]).map((t) => (
        <label key={t} className={styles.option}>
          <input
            type="radio"
            name="type-client"
            checked={type === t}
            onChange={() => void agir(() => enregistrerTypeClient(t), 'Profil enregistré', `Compte ${typesClient[t].toLowerCase()}.`)}
          />
          {typesClient[t]}
        </label>
      ))}
    </fieldset>
  )
}

const vide = (organisation: string | null): Omit<AdresseClient, 'id'> => ({ libelle: '', zone: '', repere: '', organisation, principale: false })

function MesAdressesCarte({ d, relire }: { d: MesOrganisations; relire: () => Promise<void> }) {
  const { envoi, agir } = useAction(relire)
  const [edition, setEdition] = useState<AdresseClient | 'nouvelle' | null>(null)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const nomOrganisation = (id: string | null) => d.organisations.find((o) => o.id === id)?.nom

  return (
    <Carte grandTitre titre="Mes adresses">
      {d.adresses.length === 0 && edition !== 'nouvelle' && (
        <p className={styles.discret}>Aucune adresse pour l’instant. Ajoutez votre maison, votre boutique ou votre bureau.</p>
      )}
      <ul className={styles.liste}>
        {d.adresses.map((a) =>
          edition !== 'nouvelle' && edition?.id === a.id ? (
            <li key={a.id}>
              <FormulaireAdresse
                a={a}
                organisations={d.organisations}
                envoi={envoi}
                annuler={() => setEdition(null)}
                valider={(v) => agir(() => enregistrerAdresse(a.id, v), 'Adresse modifiée', v.libelle).then((ok) => ok && setEdition(null))}
              />
            </li>
          ) : (
            <li key={a.id} className={styles.ligne}>
              <span className={styles.icone} aria-hidden="true">
                <MapPin size={18} />
              </span>
              <div className={styles.texte}>
                <b>{a.libelle}</b>
                <span>
                  {a.zone} · Dakar{a.repere ? ` · ${a.repere}` : ''}
                </span>
                <span className={styles.badges}>
                  {a.principale && <Badge ton="orange">Adresse principale</Badge>}
                  {nomOrganisation(a.organisation) && <Badge ton="neutre">{nomOrganisation(a.organisation)}</Badge>}
                </span>
              </div>
              <div className={styles.actions}>
                {aSupprimer === a.id ? (
                  <>
                    <Bouton
                      variante="contour"
                      chargement={envoi}
                      onClick={() => void agir(() => supprimerAdresse(a.id), 'Adresse supprimée', a.libelle).then(() => setASupprimer(null))}
                    >
                      Confirmer la suppression
                    </Bouton>
                    <Bouton variante="contour" onClick={() => setASupprimer(null)}>
                      Garder
                    </Bouton>
                  </>
                ) : (
                  <>
                    {!a.principale && (
                      <Bouton
                        variante="contour"
                        chargement={envoi}
                        onClick={() =>
                          void agir(() => enregistrerAdresse(a.id, { ...a, principale: true }), 'Adresse principale', `${a.libelle} sera proposée en premier.`)
                        }
                      >
                        Mettre en principale
                      </Bouton>
                    )}
                    <Bouton variante="contour" aria-label={`Modifier ${a.libelle}`} onClick={() => setEdition(a)}>
                      <Pencil size={16} aria-hidden="true" /> Modifier
                    </Bouton>
                    <Bouton variante="contour" aria-label={`Supprimer ${a.libelle}`} onClick={() => setASupprimer(a.id)}>
                      <Trash2 size={16} aria-hidden="true" /> Supprimer
                    </Bouton>
                  </>
                )}
              </div>
            </li>
          ),
        )}
      </ul>
      {edition === 'nouvelle' ? (
        <FormulaireAdresse
          organisations={d.organisations}
          envoi={envoi}
          annuler={() => setEdition(null)}
          valider={(v) => agir(() => enregistrerAdresse(null, v), 'Adresse ajoutée', ligneDe(v)).then((ok) => ok && setEdition(null))}
        />
      ) : (
        d.adresses.length < 10 && (
          <Bouton variante="contour" onClick={() => setEdition('nouvelle')}>
            <Plus size={16} aria-hidden="true" /> Ajouter une adresse
          </Bouton>
        )
      )}
    </Carte>
  )
}

const ligneDe = (a: Omit<AdresseClient, 'id'>) => [a.libelle, a.zone].filter(Boolean).join(' · ')

function FormulaireAdresse({
  a,
  organisations,
  envoi,
  annuler,
  valider,
}: {
  a?: AdresseClient
  organisations: Organisation[]
  envoi: boolean
  annuler: () => void
  valider: (v: Omit<AdresseClient, 'id'>) => void
}) {
  const [v, setV] = useState<Omit<AdresseClient, 'id'>>(a ?? vide(organisations.length === 1 ? organisations[0].id : null))
  const maj = (suite: Partial<Omit<AdresseClient, 'id'>>) => setV({ ...v, ...suite })
  const envoyer = (e: FormEvent) => {
    e.preventDefault()
    valider(v)
  }
  const listeZones = zones.includes(v.zone) || !v.zone ? [...zones, AUTRE_ZONE] : [...zones, v.zone, AUTRE_ZONE]
  return (
    <form className={styles.formulaire} onSubmit={envoyer} aria-label={a ? `Modifier ${a.libelle}` : 'Nouvelle adresse'}>
      <Champ
        label="Nom de l’adresse"
        maxLength={60}
        required
        value={v.libelle}
        onChange={(e) => maj({ libelle: e.target.value })}
        placeholder="Ex. : Maison, Boutique, Bureau"
      />
      <Liste label="Zone" required value={v.zone} onChange={(e) => maj({ zone: e.target.value })}>
        <option value="" disabled>
          Choisissez la zone
        </option>
        {listeZones.map((z) => (
          <option key={z}>{z}</option>
        ))}
      </Liste>
      <Champ
        label="Point de repère (facultatif)"
        maxLength={200}
        value={v.repere}
        onChange={(e) => maj({ repere: e.target.value })}
        placeholder="Ex. : près de la pharmacie, villa n°12"
        autoComplete="street-address"
      />
      {organisations.length > 0 && (
        <Liste label="Organisation (facultatif)" value={v.organisation ?? ''} onChange={(e) => maj({ organisation: e.target.value || null })}>
          <option value="">Adresse personnelle</option>
          {organisations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nom}
            </option>
          ))}
        </Liste>
      )}
      {!a?.principale && (
        <Case checked={v.principale} onChange={(e) => maj({ principale: e.target.checked })}>
          En faire mon adresse principale
        </Case>
      )}
      <div className={styles.boutons}>
        <Bouton type="submit" variante="marine" chargement={envoi} disabled={v.libelle.trim().length < 2 || !v.zone}>
          Enregistrer l’adresse
        </Bouton>
        <Bouton variante="contour" onClick={annuler}>
          Annuler
        </Bouton>
      </div>
    </form>
  )
}
