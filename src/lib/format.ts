export function percent(rate: number): string {
  return `${Math.round(rate * 100)} %`
}

export function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'
}

export function plural(n: number, word: string, pluralWord = `${word}s`): string {
  return `${n} ${n > 1 ? pluralWord : word}`
}

/** Nombre à une décimale, à la française : 4,8. */
export function decimal(n: number): string {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** Initiales d'une personne : "Romain Fontaine" ou "romain.fontaine" → "RF". */
export function initialsOf(name: string): string {
  const words = name.split(/[\s.\-_]+/).filter(Boolean)
  const first = words[0]?.[0] ?? '?'
  const last = words.length > 1 ? words[words.length - 1]![0]! : ''
  return (first + last).toUpperCase()
}

/** Dernière connexion d'un compte : "aujourd'hui à 13:45", "hier à 09:12", "12 déc. 2026". */
export function formatLastSeen(value: string | null): string {
  if (!value) return 'jamais'
  const date = new Date(value)
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (date.toDateString() === new Date().toDateString()) return `aujourd'hui à ${time}`
  if (date.toDateString() === yesterday.toDateString()) return `hier à ${time}`
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}
