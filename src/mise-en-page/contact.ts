/** Valeurs d'origine. L'administration peut les remplacer : voir donnees/site.ts. */
export const contact = {
  adresse: 'Pikine-Icotaf Texaco, Dakar, Sénégal',
  telephone: '+221 33 809 45 44',
  telephoneLien: 'tel:+221338094544',
  whatsapp: '+221 77 889 84 42',
  whatsappLien: 'https://wa.me/221778898442',
  courriel: 'contact@hudhud-services.sn',
}

/** Ouvre WhatsApp avec un message déjà rédigé ; la personne l'envoie elle-même. */
export const lienWhatsapp = (texte: string) => `${contact.whatsappLien}?text=${encodeURIComponent(texte)}`
