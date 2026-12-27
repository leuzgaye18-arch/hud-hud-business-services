/**
 * Appareils tels qu'enregistrés côté serveur (table public.appareils, mêmes identifiants et mêmes prix).
 * Le client ne les voit pas directement : il choisit un service (services.ts), et pour l'ordinateur
 * le format (portable ou de bureau) désigne l'appareil.
 */
export type Appareil = {
  id: string
  nom: string
  service: string
  fourchette: [string, string]
}

export const appareils: Appareil[] = [
  { id: 'ordinateur-portable', nom: 'Ordinateur portable', service: 'Réparation informatique', fourchette: ['22 000', '30 000'] },
  { id: 'telephone-tablette', nom: 'Téléphone / Tablette', service: 'Réparation de téléphones', fourchette: ['12 000', '18 000'] },
  { id: 'ordinateur-de-bureau', nom: 'Ordinateur de bureau', service: 'Réparation informatique', fourchette: ['14 000', '20 000'] },
  { id: 'reseau-wifi', nom: 'Réseau & Wi-Fi', service: 'Réseau et Wi-Fi', fourchette: ['27 000', '33 000'] },
  { id: 'camera', nom: 'Caméra de surveillance', service: 'Vidéosurveillance', fourchette: ['37 000', '43 000'] },
  { id: 'domotique-onduleur', nom: 'Domotique & Onduleur', service: 'Domotique et sécurité', fourchette: ['32 000', '38 000'] },
  // Migration 0017.
  { id: 'maintenance-tpe', nom: 'Maintenance informatique & TPE', service: 'Maintenance informatique', fourchette: ['15 000', '45 000'] },
  // Migration 0033.
  { id: 'imprimante', nom: 'Imprimante', service: 'Réparation d’imprimantes', fourchette: ['10 000', '25 000'] },
  { id: 'electromenager', nom: 'Électroménager', service: 'Réparation d’électroménagers', fourchette: ['15 000', '35 000'] },
]
