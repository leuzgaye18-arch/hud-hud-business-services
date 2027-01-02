import { ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import './experience.css'

/**
 * Couche d'expérience commune à tout le site (public, espace client, consoles).
 * - Apparition au défilement et cartes inclinables : seulement dans les zones marquées data-experience
 *   (site public et espace client), jamais dans les consoles de travail.
 * - Projecteur (mode sombre) et repère de curseur : souris uniquement, jamais sur écran tactile.
 * - Tout s'arrête avec « Réduire les animations » du système ; le contenu reste visible sans JavaScript.
 */

const CLE_CURSEUR = 'hh-curseur'
const SOURIS = '(hover: hover) and (pointer: fine)'
const CALME = '(prefers-reduced-motion: reduce)'
const INTERACTIF = 'a[href], button, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="option"], summary, label, select, [tabindex]:not([tabindex="-1"])'
const SAISIE = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"]), textarea, [contenteditable="true"]'

const calme = () => matchMedia(CALME).matches
const souris = () => matchMedia(SOURIS).matches

/** Préférence du repère de curseur, gardée dans ce navigateur (activé par défaut). */
export function useRepereCurseur() {
  const [actif, setActif] = useState(() => localStorage.getItem(CLE_CURSEUR) !== 'non')
  useEffect(() => {
    const maj = () => setActif(localStorage.getItem(CLE_CURSEUR) !== 'non')
    addEventListener('hh-curseur', maj)
    return () => removeEventListener('hh-curseur', maj)
  }, [])
  const basculer = () => {
    localStorage.setItem(CLE_CURSEUR, actif ? 'non' : 'oui')
    dispatchEvent(new Event('hh-curseur'))
  }
  return [actif, basculer] as const
}

function useApparition() {
  useEffect(() => {
    if (calme() || !('IntersectionObserver' in window)) return
    const cibles = 'section, article, [data-revele]'
    const vus = new WeakSet<Element>()
    const observateur = new IntersectionObserver(
      (entrees) => {
        for (const e of entrees) {
          if (!e.isIntersecting) continue
          e.target.setAttribute('data-revele', 'oui')
          observateur.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    const preparer = () => {
      for (const el of document.querySelectorAll(`[data-experience] :is(${cibles})`)) {
        if (vus.has(el) || el.closest('[data-revele="non"], dialog, [role="dialog"]')) continue
        vus.add(el)
        // Déjà à l'écran : on ne le cache jamais (pas de clignotement à l'arrivée sur la page).
        if (el.getBoundingClientRect().top < innerHeight * 0.92) continue
        // Un parent qui apparaît déjà suffit : pas d'animations imbriquées.
        if (el.parentElement?.closest('[data-revele="attente"]')) continue
        el.setAttribute('data-revele', 'attente')
        observateur.observe(el)
      }
    }
    preparer()
    const mutation = new MutationObserver(() => requestAnimationFrame(preparer))
    mutation.observe(document.body, { childList: true, subtree: true })
    return () => {
      mutation.disconnect()
      observateur.disconnect()
      for (const el of document.querySelectorAll('[data-revele="attente"]')) el.removeAttribute('data-revele')
    }
  }, [])
}

function useInclinaison() {
  useEffect(() => {
    if (calme() || !souris()) return
    let active: HTMLElement | null = null
    let image = 0
    const relacher = () => {
      if (!active) return
      active.style.removeProperty('--incl-x')
      active.style.removeProperty('--incl-y')
      active.removeAttribute('data-incline')
      active = null
    }
    const bouger = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const carte = (e.target as Element).closest?.<HTMLElement>('[data-experience] :is(article, [data-tilt])')
      if (carte !== active) relacher()
      // Les cartes qui contiennent un formulaire ne bougent pas : on ne veut pas faire rater un champ.
      if (!carte || carte.querySelector('input, textarea, select')) return
      active = carte
      cancelAnimationFrame(image)
      image = requestAnimationFrame(() => {
        const r = carte.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width - 0.5
        const y = (e.clientY - r.top) / r.height - 0.5
        carte.setAttribute('data-incline', '')
        carte.style.setProperty('--incl-x', `${(-y * 5).toFixed(2)}deg`)
        carte.style.setProperty('--incl-y', `${(x * 5).toFixed(2)}deg`)
        carte.style.setProperty('--reflet-x', `${((x + 0.5) * 100).toFixed(1)}%`)
        carte.style.setProperty('--reflet-y', `${((y + 0.5) * 100).toFixed(1)}%`)
      })
    }
    addEventListener('pointermove', bouger, { passive: true })
    document.documentElement.addEventListener('pointerleave', relacher)
    return () => {
      relacher()
      removeEventListener('pointermove', bouger)
      document.documentElement.removeEventListener('pointerleave', relacher)
    }
  }, [])
}

/** Projecteur du mode sombre et repère de curseur : suivent la souris, sans délai. */
function usePointeur(repere: boolean) {
  useEffect(() => {
    if (!souris()) return
    const racine = document.documentElement
    const anneau = document.createElement('div')
    anneau.className = 'hh-repere'
    anneau.setAttribute('aria-hidden', 'true')
    if (repere) document.body.append(anneau)
    racine.toggleAttribute('data-repere', repere)
    let image = 0
    const bouger = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      cancelAnimationFrame(image)
      image = requestAnimationFrame(() => {
        racine.style.setProperty('--souris-x', `${e.clientX}px`)
        racine.style.setProperty('--souris-y', `${e.clientY}px`)
        if (!repere) return
        const cible = e.target as Element
        anneau.dataset.forme = cible.closest?.(SAISIE) ? 'saisie' : cible.closest?.(INTERACTIF) ? 'lien' : 'libre'
        anneau.dataset.visible = 'oui'
      })
    }
    const sortir = () => (anneau.dataset.visible = 'non')
    const appui = () => (anneau.dataset.appui = 'oui')
    const relache = () => (anneau.dataset.appui = 'non')
    addEventListener('pointermove', bouger, { passive: true })
    addEventListener('pointerdown', appui)
    addEventListener('pointerup', relache)
    racine.addEventListener('pointerleave', sortir)
    return () => {
      removeEventListener('pointermove', bouger)
      removeEventListener('pointerdown', appui)
      removeEventListener('pointerup', relache)
      racine.removeEventListener('pointerleave', sortir)
      racine.removeAttribute('data-repere')
      anneau.remove()
    }
  }, [repere])
}

/** Barre collante : une ombre dès qu'on défile ; liens d'ancre animés doucement (sauf « Réduire les animations »). */
function useDefilement() {
  const [haut, setHaut] = useState(false)
  useEffect(() => {
    const racine = document.documentElement
    const maj = () => {
      racine.toggleAttribute('data-defile', scrollY > 8)
      setHaut(scrollY > Math.max(600, innerHeight * 1.2))
    }
    const ancre = (e: MouseEvent) => {
      const lien = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]')
      const id = lien?.getAttribute('href')?.slice(1)
      const cible = id && document.getElementById(decodeURIComponent(id))
      if (!cible || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return
      e.preventDefault()
      cible.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth', block: 'start' })
      history.replaceState(null, '', `#${id}`)
      if (!cible.matches(INTERACTIF)) cible.setAttribute('tabindex', '-1')
      cible.focus({ preventScroll: true })
    }
    maj()
    addEventListener('scroll', maj, { passive: true })
    document.addEventListener('click', ancre)
    return () => {
      removeEventListener('scroll', maj)
      document.removeEventListener('click', ancre)
    }
  }, [])
  return haut
}

export function Experience() {
  const [repere] = useRepereCurseur()
  useApparition()
  useInclinaison()
  usePointeur(repere)
  const haut = useDefilement()

  const remonter = () => {
    scrollTo({ top: 0, behavior: calme() ? 'auto' : 'smooth' })
    // Le focus revient au début de la page, pour le clavier et les lecteurs d'écran.
    const debut = document.querySelector<HTMLElement>('main h1, main')
    if (debut) {
      if (!debut.hasAttribute('tabindex')) debut.setAttribute('tabindex', '-1')
      debut.focus({ preventScroll: true })
    }
  }

  return (
    <>
      <div className="hh-projecteur" aria-hidden="true" />
      <button type="button" className="hh-haut" data-visible={haut ? 'oui' : 'non'} tabIndex={haut ? 0 : -1} aria-hidden={!haut} onClick={remonter}>
        <ArrowUp size={20} aria-hidden="true" />
        <span className="visuellement-cache">Revenir en haut de la page</span>
      </button>
    </>
  )
}
