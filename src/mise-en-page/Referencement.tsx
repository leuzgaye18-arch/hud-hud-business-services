import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Titre et description de chaque page publique, pour Google et les aperçus de partage (WhatsApp, Facebook).
 * Les espaces privés (administration, prestataire, compte client) ne sont pas indexés.
 */

export const SITE = 'https://hud-hud-business.vercel.app'
const MARQUE = 'Hud Hud Business Services'

const pages: Record<string, [titre: string, description: string]> = {
  '/': [
    `${MARQUE} — La tech, en toute confiance`,
    'Réparation informatique et téléphones, réseau Wi-Fi, caméras de surveillance, maintenance TPE et matériel garanti à Dakar et sa région.',
  ],
  '/client': [
    `Réparation informatique et téléphones à Dakar · ${MARQUE}`,
    'Devis transparent en FCFA, livreur à 2 500 FCFA ou dépôt à l’atelier de Pikine-Icotaf, suivi en 4 étapes et garantie écrite. Dakar et banlieue.',
  ],
  '/client/devis': [
    `Devis gratuit en ligne · Réparation à Dakar · ${MARQUE}`,
    'Choisissez votre appareil, décrivez la panne, ajoutez une photo : estimation immédiate en FCFA et code de suivi. Ordinateur, téléphone, réseau, caméras.',
  ],
  '/client/boutique': [
    `Boutique matériel informatique garanti à Dakar · ${MARQUE}`,
    'Ordinateurs reconditionnés, routeurs Wi-Fi, caméras, onduleurs et accessoires garantis. Livraison à Dakar ou retrait à Pikine-Icotaf.',
  ],
  '/client/suivi': [
    `Suivre ma réparation · ${MARQUE}`,
    'Entrez votre code de suivi pour voir l’avancement de votre intervention en 4 étapes, le rendez-vous, le reçu et la garantie.',
  ],
  '/client/abonnements': [
    `Maintenance informatique pour TPE et PME à Dakar · ${MARQUE}`,
    'Contrats de maintenance préventive pour commerces et entreprises : visites planifiées, assistance prioritaire et suivi du parc.',
  ],
  '/client/reprise': [
    `Vendre mon ancien téléphone ou ordinateur à Dakar · ${MARQUE}`,
    'Envoyez une photo de votre appareil et recevez une offre de rachat en argent, payée en espèces, Wave ou Orange Money.',
  ],
  '/client/aide': [`Aide et questions fréquentes · ${MARQUE}`, 'Devis, livraison, dépôt à l’atelier, paiement Wave et Orange Money, garantie : toutes les réponses.'],
  '/client/zones': [
    `Zones d’intervention à Dakar et banlieue · ${MARQUE}`,
    'Plateau, Mermoz, Almadies, Ouakam, Yoff, Parcelles Assainies, Pikine, Guédiawaye, Rufisque et environs.',
  ],
  '/client/garantie': [`Garantie des réparations et du matériel · ${MARQUE}`, 'Durée et conditions de la garantie Hud Hud sur les interventions et le matériel vendu.'],
  '/client/conditions': [`Conditions générales · ${MARQUE}`, 'Conditions générales de service et de vente de Hud Hud Business Services.'],
  '/client/confidentialite': [`Confidentialité · ${MARQUE}`, 'Comment Hud Hud protège vos données personnelles.'],
  '/client/reclamations': [`Réclamations · ${MARQUE}`, 'Un souci avec une intervention ou une commande ? Écrivez-nous, nous vous répondons rapidement.'],
  '/prestataire/devenir': [
    `Devenir technicien partenaire à Dakar · ${MARQUE}`,
    'Techniciens en informatique, téléphonie, réseau ou vidéosurveillance : rejoignez Hud Hud et recevez des missions près de chez vous.',
  ],
}

const prive = /^\/(admin|prestataire(?!\/devenir|\/candidature)|client\/(espace|commandes|factures|connexion|inscription|verification|google|mot-de-passe|recu|panier|commande|favoris))/

function balise(selecteur: string, creer: () => HTMLElement) {
  return (document.head.querySelector(selecteur) as HTMLElement | null) ?? document.head.appendChild(creer())
}
const meta = (attribut: 'name' | 'property', cle: string, valeur: string) => {
  const m = balise(`meta[${attribut}="${cle}"]`, () => {
    const e = document.createElement('meta')
    e.setAttribute(attribut, cle)
    return e
  })
  m.setAttribute('content', valeur)
}

export function Referencement() {
  const { pathname } = useLocation()
  useEffect(() => {
    const chemin = pathname.replace(/\/+$/, '') || '/'
    // Page sans fiche (suivi d'un dossier, fiche produit…) : celle de sa rubrique.
    const cle = Object.keys(pages)
      .filter((p) => chemin === p || (p !== '/' && p !== '/client' && chemin.startsWith(`${p}/`)))
      .sort((a, b) => b.length - a.length)[0]
    const [titre, description] = pages[cle ?? (chemin.startsWith('/client') ? '/client' : '/')]
    document.title = chemin.startsWith('/admin')
      ? 'Administration · Hud Hud'
      : chemin.startsWith('/prestataire') && !cle
        ? 'Espace prestataire · Hud Hud'
        : titre
    meta('name', 'description', description)
    meta('property', 'og:title', titre)
    meta('property', 'og:description', description)
    meta('property', 'og:url', `${SITE}${chemin === '/' ? '/' : chemin}`)
    meta('name', 'robots', prive.test(chemin) ? 'noindex, nofollow' : 'index, follow')
    const lien = balise('link[rel="canonical"]', () => {
      const e = document.createElement('link')
      e.setAttribute('rel', 'canonical')
      return e
    })
    lien.setAttribute('href', `${SITE}${chemin}`)
  }, [pathname])
  return null
}
