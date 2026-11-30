import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchSeason, fetchSeasons } from '@/api/league'
import { extractErrorMessage } from '@/lib/apiError'
import type { Season, SeasonDetail } from '@/types'

export const useLeagueStore = defineStore('league', () => {
  const seasons = ref<Season[]>([])
  const current = ref<SeasonDetail | null>(null)
  const error = ref<string | null>(null)

  async function loadSeasons() {
    seasons.value = await fetchSeasons()
  }

  /** Saison affichée par défaut : celle en cours, sinon la plus récente. */
  function defaultSeasonId(): number | null {
    return (seasons.value.find((s) => s.status === 'current') ?? seasons.value[0])?.id ?? null
  }

  async function load(id: number) {
    error.value = null
    try {
      current.value = await fetchSeason(id)
    } catch (e) {
      error.value = extractErrorMessage(e, 'Impossible de charger la saison.')
    }
  }

  // Les routes d'écriture renvoient la saison complète : on remplace l'état.
  function replace(detail: SeasonDetail) {
    current.value = detail
    const { id, name, starts_on, ends_on, target_score, status, games_count } = detail
    const summary = { id, name, starts_on, ends_on, target_score, status, games_count }
    const index = seasons.value.findIndex((s) => s.id === id)
    if (index === -1) seasons.value.unshift(summary)
    else seasons.value[index] = summary
  }

  return { seasons, current, error, loadSeasons, defaultSeasonId, load, replace }
})
