import { ArrowRight, Phone, Search, ShieldCheck, ShoppingCart, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bouton } from '../components/Bouton'
import styles from './PageIntrouvable.module.css'

const liens = [
  [Wrench, 'Nos services', '/client'],
  [Search, 'Suivre un dossier', '/client/suivi'],
  [ShoppingCart, 'Boutiques et commandes', '/client/boutique'],
  [ShieldCheck, 'Abonnements TPE', '/client/abonnements'],
  [Phone, 'Nous contacter', '/client/aide'],
] as const

/** Figma : « Client Page 405 » (1325:172550). */
export function PageIntrouvable() {
  return (
    <section className={styles.page}>
      <p className={styles.code} aria-label="Erreur 404">
        4
        <span aria-hidden="true">
          <Search strokeWidth={2} />
        </span>
        4
      </p>
      <h1>Page introuvable</h1>
      <p>
        La page que vous cherchez n’existe pas ou a été déplacée. Utilisez un lien ci-dessous ou retournez à l’accueil.
      </p>
      <div className={styles.actions}>
        <Bouton variante="marine" taille="large" to="/client">
          Retour à l’accueil
          <ArrowRight size={16} aria-hidden="true" />
        </Bouton>
        <Bouton taille="large" to="/client/devis">
          Demander un devis
        </Bouton>
      </div>
      <nav aria-label="Pages utiles" className={styles.liens}>
        {liens.map(([Icone, libelle, vers]) => (
          <Link key={vers} to={vers}>
            <Icone size={16} aria-hidden="true" />
            {libelle}
          </Link>
        ))}
      </nav>
    </section>
  )
}
