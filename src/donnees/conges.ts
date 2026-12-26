/** Migration 0029 : congés des techniciens, demandés dans leur espace, validés par le gérant ou la secrétaire. */
export type StatutConge = 'demande' | 'acceptee' | 'refusee' | 'annulee'
export type Conge = { id: string; prestataire: string; du: string; au: string; motif: string; statut: StatutConge; note: string; decidePar?: string }

export const statutsConge: Record<StatutConge, { nom: string; ton: 'attente' | 'succes' | 'erreur' | 'neutre' }> = {
  demande: { nom: 'En attente', ton: 'attente' },
  acceptee: { nom: 'Accepté', ton: 'succes' },
  refusee: { nom: 'Refusé', ton: 'erreur' },
  annulee: { nom: 'Annulé', ton: 'neutre' },
}

export const messagesConge: Record<string, string> = {
  conge_invalide: 'Choisissez des dates à venir, la fin après le début (60 jours au plus).',
  conge_chevauche: 'Vous avez déjà un congé demandé ou accepté sur ces dates.',
  conge_introuvable: 'Ce congé n’existe plus.',
  conge_clos: 'Ce congé ne peut plus changer.',
}

/** Congé accepté du technicien qui couvre ce jour (AAAA-MM-JJ). */
export const enConge = (conges: Conge[], prestataire: string | undefined, jour: string) =>
  prestataire ? conges.find((c) => c.prestataire === prestataire && c.statut === 'acceptee' && c.du <= jour && c.au >= jour) : undefined

export const periodeConge = (c: Pick<Conge, 'du' | 'au'>) => {
  const f = (iso: string) => iso.split('-').reverse().join('/')
  return c.du === c.au ? `le ${f(c.du)}` : `du ${f(c.du)} au ${f(c.au)}`
}

export const congesMaquette = (): Conge[] => {
  const jour = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  return [
    { id: 'cg-demo-1', prestataire: 'cheikh', du: jour(6), au: jour(9), motif: 'Baptême familial à Thiès', statut: 'demande', note: '' },
    { id: 'cg-demo-2', prestataire: 'moussa', du: jour(20), au: jour(22), motif: 'Repos', statut: 'acceptee', note: '', decidePar: 'Administration Hud Hud' },
  ]
}
