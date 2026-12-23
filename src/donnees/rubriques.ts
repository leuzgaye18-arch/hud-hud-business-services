export type SousRubrique = { id: string; nom: string }

export type Rubrique = { id: string; nom: string; sousRubriques: SousRubrique[] }

export const rubriques: Rubrique[] = [
  {
    id: 'informatique',
    nom: 'Matériels informatiques',
    sousRubriques: [
      { id: 'telephones', nom: 'Téléphones & accessoires' },
      { id: 'ordinateurs-portables', nom: 'Ordinateurs portables' },
      { id: 'ordinateurs-bureau', nom: 'Ordinateurs de bureau' },
      { id: 'accessoires-informatiques', nom: 'Accessoires informatiques' },
    ],
  },
  {
    id: 'electromenager',
    nom: 'Électroménager',
    sousRubriques: [
      { id: 'petit-electromenager', nom: 'Petit électroménager' },
      { id: 'gros-electromenager', nom: 'Gros électroménager' },
      { id: 'accessoires-electromenager', nom: 'Accessoires électroménager' },
    ],
  },
  {
    id: 'reseaux-securite',
    nom: 'Réseaux et sécurité',
    sousRubriques: [
      { id: 'box-routeurs', nom: 'Box, routeurs & Wi-Fi' },
      { id: 'switches-cablage', nom: 'Switches, câblage & accessoires réseau' },
      { id: 'kits-videosurveillance', nom: 'Caméras & kits vidéosurveillance' },
      { id: 'alarmes', nom: "Alarmes, contrôle d'accès & accessoires sécurité" },
    ],
  },
  {
    id: 'domotique',
    nom: 'Domotique & objets connectés',
    sousRubriques: [
      { id: 'ampoules-prises', nom: 'Ampoules & prises connectées' },
      { id: 'thermostats-capteurs', nom: 'Thermostats & capteurs' },
      { id: 'assistants-vocaux', nom: 'Assistants vocaux' },
      { id: 'accessoires-domotique', nom: 'Accessoires domotique' },
    ],
  },
]

export const trouverSousRubrique = (id: string) => {
  for (const r of rubriques) {
    const sous = r.sousRubriques.find((s) => s.id === id)
    if (sous) return { rubrique: r, sousRubrique: sous }
  }
  return undefined
}
