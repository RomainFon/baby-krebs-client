<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { SeasonDetail } from '@/types'
import { rankingFor } from '@/lib/league'
import { formatDate } from '@/lib/tournament'
import { percent, plural, signed } from '@/lib/format'
import { playerSeasons, recapHeadline, seasonAwards } from '@/lib/seasonRecap'
import type { GameMoment, Versus } from '@/lib/seasonRecap'
import LeaguePodium from '@/components/LeaguePodium.vue'
import StatTile from '@/components/StatTile.vue'

// Onglet « Bilan » d'une saison terminée (masqué avant) : podium final, bilan perso (le mien par
// défaut, ou celui de n'importe qui) et trophées de la saison.
const props = defineProps<{ season: SeasonDetail; me?: number; canPrepareNext?: boolean }>()

const lines = computed(() => playerSeasons(props.season))
const awards = computed(() => seasonAwards(props.season, lines.value))
const podium = computed(() =>
  rankingFor(props.season, 'overall')
    .filter((r) => r.count >= props.season.rules.min_games)
    .slice(0, 3),
)

// Joueur dont on affiche le bilan : moi si j'ai joué, sinon le n° 1.
const players = computed(() =>
  [...lines.value.values()].map((l) => l.player).sort((x, y) => x.name.localeCompare(y.name, 'fr')),
)
const selectedId = ref<number | null>(null)
watch(
  [() => props.me, () => props.season.id],
  () => {
    selectedId.value =
      props.me && lines.value.has(props.me) ? props.me : (podium.value[0]?.player.id ?? null)
  },
  { immediate: true },
)
const line = computed(() =>
  selectedId.value !== null ? (lines.value.get(selectedId.value) ?? null) : null,
)
const isMe = computed(() => selectedId.value === props.me)
const myAwards = computed(() =>
  awards.value.filter((a) => a.winners.some((w) => w.id === selectedId.value)),
)

const versusTiles = computed(() => {
  const l = line.value
  if (!l) return []
  const tile = (emoji: string, label: string, v: Versus | null, hint: string) =>
    v && {
      emoji,
      label,
      value: v.player.name,
      detail: `${v.wins} V / ${plural(v.games, 'match', 'matchs')} ${hint}`,
      to: { name: 'player', params: { playerId: v.player.id } },
    }
  return [
    tile('🤝', 'Partenaire préféré', l.favouritePartner, 'ensemble'),
    tile('💚', 'Meilleur partenaire', l.bestPartner, 'ensemble'),
    tile('😤', 'Bête noire', l.nemesis, 'contre'),
    tile('🎯', 'Victime préférée', l.favouriteVictim, 'contre'),
  ].filter((t) => !!t)
})

function momentText(m: GameMoment): string {
  return `${m.scoreFor}-${m.scoreAgainst} avec ${m.partner.name} contre ${m.opponents
    .map((p) => p.name)
    .join(' & ')} · ${formatDate(m.game.played_on)}`
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <!-- En-tête : saison, statut, podium final. -->
    <section class="flex flex-col gap-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="section-title">Bilan final</h2>
          <p class="text-sm text-muted">
            {{
              plural(season.games.filter((g) => g.counted).length, 'match validé', 'matchs validés')
            }}
            · du {{ formatDate(season.starts_on) }} au {{ formatDate(season.ends_on) }}
          </p>
        </div>
        <RouterLink
          v-if="canPrepareNext"
          :to="{ name: 'admin-league', query: { suite: season.id } }"
          class="btn-ghost"
        >
          + Préparer la saison suivante
        </RouterLink>
      </div>
      <LeaguePodium v-if="podium.length === 3" :rows="podium" :me="me" />
    </section>

    <!-- Bilan perso. -->
    <section v-if="line" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="section-title">{{ isMe ? 'Ta saison' : `La saison de ${line.player.name}` }}</h2>
        <label class="flex items-center gap-2 text-sm text-muted">
          Voir le bilan de
          <select v-model="selectedId" class="field w-44 py-1.5 text-sm">
            <option v-for="p in players" :key="p.id" :value="p.id">
              {{ p.name }}{{ p.id === me ? ' (moi)' : '' }}
            </option>
          </select>
        </label>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="flex flex-col gap-1 rounded-3xl bg-primary p-5 text-primary-text">
          <p class="text-sm font-semibold opacity-60">Place finale</p>
          <p class="display pt-[0.15em] text-6xl tabular-nums">
            <template v-if="line.rank"
              >{{ line.rank
              }}<span class="text-3xl normal-case">{{
                line.rank === 1 ? 'er' : 'e'
              }}</span></template
            >
            <template v-else>–</template>
          </p>
          <p class="text-sm opacity-70">
            {{ line.rank ? `sur ${line.rankedCount} classés` : 'en placement' }}
          </p>
        </div>
        <div class="flex flex-col gap-1 rounded-3xl bg-paper p-5 text-ink">
          <p class="text-sm font-semibold opacity-60">Elo final</p>
          <p class="display pt-[0.15em] text-6xl tabular-nums">{{ line.elo }}</p>
          <p class="text-sm opacity-60">record {{ line.peak }} · plus bas {{ line.lowest }}</p>
        </div>
        <div class="flex flex-col gap-1 rounded-3xl bg-surface p-5">
          <p class="text-sm text-muted">Matchs</p>
          <p class="display pt-[0.15em] text-6xl tabular-nums">{{ line.games }}</p>
          <p class="text-sm text-muted">
            {{ line.wins }} V · {{ line.losses }} D · {{ percent(line.wins / line.games) }}
          </p>
        </div>
      </div>

      <p class="flex items-start gap-3 rounded-3xl bg-paper px-5 py-4 font-medium text-ink">
        <span class="text-2xl leading-none" aria-hidden="true">💬</span>
        <span>{{ recapHeadline(line, season.rules.start) }}</span>
      </p>

      <!-- Trophées gagnés par ce joueur. -->
      <div v-if="myAwards.length" class="flex flex-wrap gap-2">
        <span
          v-for="a in myAwards"
          :key="a.key"
          class="rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-text"
        >
          {{ a.emoji }} {{ a.label }}
        </span>
      </div>

      <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-3xl bg-surface p-4">
          <dt class="text-xs text-muted">🔥 Meilleure série</dt>
          <dd class="display pt-[0.15em] text-3xl tabular-nums">{{ line.bestStreak }}</dd>
          <p class="text-xs text-muted">victoires d'affilée</p>
        </div>
        <div class="rounded-3xl bg-surface p-4">
          <dt class="text-xs text-muted">⚽ Buts</dt>
          <dd class="display pt-[0.15em] text-3xl tabular-nums">{{ line.goals }}</dd>
          <p class="text-xs text-muted">
            {{
              line.gamesWithGoals
                ? `${(line.goals / line.gamesWithGoals).toFixed(1)} par match`
                : 'buteurs non saisis'
            }}
          </p>
        </div>
        <div class="rounded-3xl bg-surface p-4">
          <dt class="text-xs text-muted">🍑 Fannys</dt>
          <dd class="display pt-[0.15em] text-3xl tabular-nums">
            {{ line.fannysGiven }}<span class="text-muted"> / </span>{{ line.fannysTaken }}
          </dd>
          <p class="text-xs text-muted">données / prises</p>
        </div>
        <div class="rounded-3xl bg-surface p-4">
          <dt class="text-xs text-muted">⚡ En attaque</dt>
          <dd class="display pt-[0.15em] text-3xl tabular-nums">
            {{ percent(line.gamesAsAttacker / line.games) }}
          </dd>
          <p class="text-xs text-muted">des matchs ({{ line.gamesAsKeeper }} en défense)</p>
        </div>
      </dl>

      <div v-if="versusTiles.length" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile v-for="t in versusTiles" :key="t.label" v-bind="t" />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div v-if="line.bestGame && line.bestGame.delta > 0" class="card flex flex-col gap-1 p-5">
          <p class="text-sm text-muted">🌟 Le match de la saison</p>
          <p class="display pt-[0.15em] text-3xl text-primary tabular-nums">
            {{ signed(line.bestGame.delta) }} d'Elo
          </p>
          <p class="text-sm">{{ momentText(line.bestGame) }}</p>
        </div>
        <div v-if="line.worstGame && line.worstGame.delta < 0" class="card flex flex-col gap-1 p-5">
          <p class="text-sm text-muted">🫣 Le match à oublier</p>
          <p class="display pt-[0.15em] text-3xl tabular-nums">
            {{ signed(line.worstGame.delta) }} d'Elo
          </p>
          <p class="text-sm">{{ momentText(line.worstGame) }}</p>
        </div>
      </div>
    </section>

    <!-- Trophées de la saison. -->
    <section v-if="awards.length" class="flex flex-col gap-4">
      <h2 class="section-title">Les trophées de la saison</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          v-for="(a, i) in awards"
          :key="a.key"
          :emoji="a.emoji"
          :label="a.label"
          :value="a.winners.map((w) => w.name).join(' & ')"
          :detail="a.detail"
          :variant="i === 0 ? 'lime' : i === 1 ? 'paper' : undefined"
          :to="
            a.winners.length === 1
              ? { name: 'player', params: { playerId: a.winners[0]!.id } }
              : undefined
          "
        />
      </div>
    </section>

    <p v-if="!line && !awards.length" class="card p-6 text-center text-sm text-muted">
      Pas encore de match validé : le bilan se remplira au fil de la saison.
    </p>
  </div>
</template>
