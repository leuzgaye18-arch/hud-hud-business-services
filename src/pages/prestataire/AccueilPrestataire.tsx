import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Wallet,
  Wrench,
} from 'lucide-react'
import moussaImg from '../../assets/portraits/moussa.webp'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Page, PastilleIcone } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { statutsMission, usePrestataire } from '../../donnees/prestataire'
import styles from './prestataire.module.css'

/** Tableau de bord du technicien / prestataire (données locales de démonstration). */
export function AccueilPrestataire() {
  const { missions, enPause, zonesActives, messages } = usePrestataire()

  const proposees = missions.filter((m) => m.statut === 'proposee').length
  const enCours = missions.filter((m) => m.statut === 'cours' || m.statut === 'acceptee').length
  const terminees = missions.filter((m) => m.statut === 'terminee')
  const revenus = terminees.reduce((s, m) => s + m.remuneration, 0)
  const actives = missions.filter((m) => m.statut !== 'terminee').slice(0, 3)

  return (
    <Page>
      <EnTetePage
        titre="Espace Prestataire"
        actions={
          <Bouton variante="primaire" taille="large" to="/prestataire/missions">
            Voir mes missions
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        }
      >
        Suivez vos interventions assignées, vos disponibilités et vos échanges avec la coordination Hud Hud.
      </EnTetePage>

      <Carte>
        <div className={styles.profil}>
          <div className={styles.identite}>
            <img src={moussaImg} alt="" />
            <div>
              <h2>Moussa Diallo</h2>
              <p>
                Technicien informatique & réseau · {zonesActives.length} zone(s) active(s)
              </p>
            </div>
          </div>
          <Badge ton={enPause ? 'attente' : 'succes'}>
            {enPause ? 'En pause' : 'Disponible'}
          </Badge>
        </div>
      </Carte>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <PastilleIcone icone={Clock} ton="attente" taille={42} />
          <div>
            <strong>{proposees}</strong>
            <span>Mission(s) proposée(s)</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Wrench} ton="orange" taille={42} />
          <div>
            <strong>{enCours}</strong>
            <span>Mission(s) en cours</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={CheckCircle2} ton="succes" taille={42} />
          <div>
            <strong>{terminees.length}</strong>
            <span>Terminée(s)</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Wallet} ton="info" taille={42} />
          <div>
            <strong>{fcfa(revenus)}</strong>
            <span>Validés (démo)</span>
          </div>
        </div>
      </div>

      <Carte titre="Prochaines interventions">
        <div className={styles.liste}>
          {actives.map((m) => {
            const st = statutsMission[m.statut]
            return (
              <Carte key={m.code}>
                <div className={styles.missionHaut}>
                  <div className={styles.missionTitre}>
                    <h3>{m.code}</h3>
                    <Badge ton={st.ton}>{st.nom}</Badge>
                  </div>
                  <strong className={styles.montant}>{fcfa(m.remuneration)}</strong>
                </div>
                <p>
                  <strong>{m.service}</strong> — {m.client}
                </p>
                <div className={styles.meta}>
                  <span>
                    <MapPin size={14} aria-hidden="true" />
                    {m.zone}
                  </span>
                  <span>
                    <Clock size={14} aria-hidden="true" />
                    {m.creneau}
                  </span>
                </div>
              </Carte>
            )
          })}
        </div>
      </Carte>

      <div className={styles.actions}>
        <Bouton variante="marine" taille="large" to="/prestataire/disponibilites">
          <CalendarCheck size={16} aria-hidden="true" />
          Gérer mes disponibilités
        </Bouton>
        <Bouton variante="contour" taille="large" to="/prestataire/messagerie">
          <MessageSquare size={16} aria-hidden="true" />
          Messagerie ({messages.length})
        </Bouton>
        <Bouton variante="contour" taille="large" to="/prestataire/candidature">
          Rejoindre le réseau Hud Hud
        </Bouton>
      </div>
    </Page>
  )
}
