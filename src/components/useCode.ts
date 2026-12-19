import { useEffect, useState } from 'react'

/** Code fixe affiché à l'écran : aucun SMS n'est envoyé tant que le serveur n'est pas branché. */
export const CODE_DEMO = '482719'
const VALIDITE = 5 * 60_000
const ATTENTE = 42

export function useCode() {
  const [envoyeA, setEnvoyeA] = useState(() => Date.now())
  const [maintenant, setMaintenant] = useState(() => Date.now())
  const [essais, setEssais] = useState(3)
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const ecoule = Math.max(0, maintenant - envoyeA)
  const reste = Math.max(0, ATTENTE - Math.floor(ecoule / 1000))

  return {
    code,
    erreur,
    expire: ecoule >= VALIDITE,
    bloque: essais === 0,
    reste,
    compteur: `00:${String(reste).padStart(2, '0')}`,
    heureEnvoi: new Date(envoyeA).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    saisir(valeur: string) {
      setCode(valeur)
      setErreur('')
    },
    renvoyer() {
      setEnvoyeA(Date.now())
      setMaintenant(Date.now())
      setEssais(3)
      setCode('')
      setErreur('')
    },
    verifier() {
      if (essais === 0) return false
      if (code.length < 6) {
        setErreur('Saisissez les 6 chiffres du code.')
        return false
      }
      if (code === CODE_DEMO) return true
      const restants = essais - 1
      setEssais(restants)
      setCode('')
      setErreur(
        restants
          ? `Code incorrect. Il vous reste ${restants} tentative${restants > 1 ? 's' : ''} avant blocage temporaire.`
          : 'Trop de tentatives. Demandez un nouveau code.',
      )
      return false
    },
  }
}
