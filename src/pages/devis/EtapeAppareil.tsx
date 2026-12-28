import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import volume from '../../assets/icones/volume.svg'
import { useDevis } from './Devis'
import styles from './EtapeAppareil.module.css'
import { LecteurAudio } from './LecteurAudio'
import { serviceDe, services, type ServiceDevis } from './services'

/**
 * Étape 1 : le service. Figma : « Client Devis Appareil » (1325:169348).
 * Depuis l'accueil, /client/devis?service=… choisit directement le service et ouvre l'étape 2
 * (avec &modele=…&panne=… : le modèle et le problème sont déjà cochés, ex. nettoyage de clim).
 */
export function EtapeAppareil() {
  const { demande, modifier } = useDevis()
  const naviguer = useNavigate()
  const [parametres] = useSearchParams()
  const [ecoute, setEcoute] = useState<ServiceDevis>()

  function choisir(id: string, modele?: string, panne?: string) {
    // Autre service : le modèle, les problèmes et la photo choisis avant ne valent plus.
    if (demande.service !== id || modele)
      modifier({ service: id, modele, format: undefined, pannes: panne ? [panne] : [], autrePanne: '', photo: undefined })
    naviguer('/client/devis/panne')
  }

  const direct = serviceDe(parametres.get('service') ?? undefined)
  useEffect(() => {
    if (!direct) return
    const modele = direct.modeles.find((m) => m.id === parametres.get('modele'))?.id
    const panne = direct.pannes.find((p) => p.id === parametres.get('panne') && (!p.modeles || (modele && p.modeles.includes(modele))))?.id
    choisir(direct.id, modele, panne)
  }, [direct])

  return (
    <section className={styles.champ}>
      <p className={styles.numero}>Étape 1 sur 3</p>
      <h2>De quel service avez-vous besoin ?</h2>
      <ul className={styles.cartes}>
        {services.map((service) => (
          <li key={service.id}>
            <button type="button" className={styles.carte} onClick={() => choisir(service.id)}>
              <img src={service.photo} alt="" />
              <span className={styles.infos}>
                <span className={styles.nom}>{service.carte}</span>
                <span>{service.detail}</span>
                <span className={styles.prix}>Dès {service.aPartirDe} FCFA</span>
              </span>
            </button>
            <button
              type="button"
              className={styles.ecouter}
              aria-label={`Écouter : ${service.carte}`}
              onClick={() => setEcoute(service)}
            >
              <img src={volume} alt="" />
            </button>
          </li>
        ))}
      </ul>
      {ecoute && (
        <LecteurAudio
          key={ecoute.id}
          texte={`${ecoute.carte}. ${ecoute.detail}. À partir de ${ecoute.aPartirDe.replace(' ', '')} francs CFA.`}
          onFermer={() => setEcoute(undefined)}
        />
      )}
    </section>
  )
}
