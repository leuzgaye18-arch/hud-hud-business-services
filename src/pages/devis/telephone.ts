export const EXEMPLE_NUMERO = '+221 77 410 33 90'

type Resultat = { numero: string } | { erreur: string }

/** Numéro sénégalais : 9 chiffres, avec ou sans l'indicatif 221. */
export function lireNumero(saisie: string): Resultat {
  let chiffres = saisie.replace(/\D/g, '').replace(/^00/, '')
  if (chiffres.startsWith('221')) chiffres = chiffres.slice(3)

  if (chiffres.length < 9)
    return { erreur: 'Numéro incomplet. Saisissez les 9 chiffres, par exemple 77 123 45 67.' }
  if (!/^(7[05-8]|3[03])\d{7}$/.test(chiffres))
    return { erreur: 'Numéro non reconnu. Saisissez les 9 chiffres, par exemple 77 123 45 67.' }

  return { numero: chiffres.replace(/(..)(...)(..)(..)/, '+221 $1 $2 $3 $4') }
}
