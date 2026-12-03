<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { formatDate } from '@/lib/tournament'

// Courbe de l'Elo général d'un joueur sur une saison : un point par match
// (espacés régulièrement, l'axe = les matchs joués), départ à `start`
// (ligne pointillée), record marqué. Survol : Elo après chaque match.
const props = defineProps<{
  history: { played_on: string; elo: number }[]
  start: number
  peak: number
}>()

const HEIGHT = 200
const PAD = { top: 16, right: 48, bottom: 24, left: 8 }

const root = ref<HTMLElement | null>(null)
const width = ref(600)
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(([entry]) => (width.value = entry!.contentRect.width))
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

// Point 0 = départ de la saison, puis l'Elo après chaque match.
const points = computed(() => [
  { elo: props.start, played_on: null as string | null, game: 0 },
  ...props.history.map((h, i) => ({ ...h, game: i + 1 })),
])

// Échelle verticale arrondie à 50, qui inclut toujours le départ.
const domain = computed(() => {
  const elos = points.value.map((p) => p.elo)
  const lo = Math.floor((Math.min(...elos) - 10) / 50) * 50
  const hi = Math.ceil((Math.max(...elos) + 10) / 50) * 50
  return { lo, hi: hi === lo ? lo + 50 : hi }
})
const ticks = computed(() => {
  const { lo, hi } = domain.value
  const step = hi - lo > 300 ? 100 : 50
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v)
  return out
})

const x = (game: number) =>
  PAD.left + (game / Math.max(points.value.length - 1, 1)) * (width.value - PAD.left - PAD.right)
const y = (elo: number) =>
  PAD.top +
  (1 - (elo - domain.value.lo) / (domain.value.hi - domain.value.lo)) *
    (HEIGHT - PAD.top - PAD.bottom)

const path = computed(() =>
  points.value.map((p, i) => `${i ? 'L' : 'M'}${x(p.game)},${y(p.elo)}`).join(' '),
)
const last = computed(() => points.value[points.value.length - 1]!)
const peakPoint = computed(() =>
  props.peak > props.start ? points.value.find((p) => p.elo === props.peak) : undefined,
)

// Survol : point le plus proche en abscisse.
const hover = ref<(typeof points.value)[number] | null>(null)
function onMove(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  const ratio = (event.clientX - box.left - PAD.left) / (width.value - PAD.left - PAD.right)
  const game = Math.round(ratio * (points.value.length - 1))
  hover.value = points.value[Math.min(Math.max(game, 0), points.value.length - 1)] ?? null
}
const tooltipLeft = computed(() =>
  hover.value ? Math.min(Math.max(x(hover.value.game), 70), width.value - 70) : 0,
)
</script>

<template>
  <div ref="root" class="relative">
    <svg
      :width="width"
      :height="HEIGHT"
      class="block touch-none overflow-visible"
      role="img"
      :aria-label="`Elo de ${start} à ${last.elo} en ${history.length} matchs, record ${peak}`"
      @pointermove="onMove"
      @pointerdown="onMove"
      @pointerleave="hover = null"
    >
      <!-- Grille horizontale discrète et graduations à droite. -->
      <g v-for="t in ticks" :key="t">
        <line
          :x1="PAD.left"
          :x2="width - PAD.right"
          :y1="y(t)"
          :y2="y(t)"
          class="stroke-line"
          stroke-width="1"
        />
        <text
          :x="width - PAD.right + 8"
          :y="y(t)"
          dominant-baseline="middle"
          class="fill-muted text-[11px] tabular-nums"
        >
          {{ t }}
        </text>
      </g>
      <!-- Départ de la saison. -->
      <line
        :x1="PAD.left"
        :x2="width - PAD.right"
        :y1="y(start)"
        :y2="y(start)"
        class="stroke-muted"
        stroke-width="1"
        stroke-dasharray="4 4"
      />

      <path
        :d="path"
        fill="none"
        class="stroke-primary"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
      />

      <!-- Record de la saison (s'il dépasse le départ). -->
      <g v-if="peakPoint && peakPoint !== last">
        <circle
          :cx="x(peakPoint.game)"
          :cy="y(peakPoint.elo)"
          r="4"
          class="fill-primary stroke-background"
          stroke-width="2"
        />
        <text
          :x="x(peakPoint.game)"
          :y="y(peakPoint.elo) - 10"
          text-anchor="middle"
          class="fill-text text-[11px] font-semibold"
        >
          Record {{ peak }}
        </text>
      </g>
      <!-- Elo actuel. -->
      <circle
        :cx="x(last.game)"
        :cy="y(last.elo)"
        r="5"
        class="fill-primary stroke-background"
        stroke-width="2"
      />

      <!-- Axe des matchs : premier et dernier. -->
      <text :x="PAD.left" :y="HEIGHT - 4" class="fill-muted text-[11px]">Départ</text>
      <text :x="width - PAD.right" :y="HEIGHT - 4" text-anchor="end" class="fill-muted text-[11px]">
        {{ history.length }}e match
      </text>

      <!-- Survol : repère vertical + point. -->
      <g v-if="hover">
        <line
          :x1="x(hover.game)"
          :x2="x(hover.game)"
          :y1="PAD.top"
          :y2="HEIGHT - PAD.bottom"
          class="stroke-muted"
          stroke-width="1"
        />
        <circle
          :cx="x(hover.game)"
          :cy="y(hover.elo)"
          r="5"
          class="fill-primary stroke-background"
          stroke-width="2"
        />
      </g>
    </svg>

    <div
      v-if="hover"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl bg-surface-alt px-3 py-1.5 text-center text-xs shadow-lg"
      :style="{ left: `${tooltipLeft}px` }"
    >
      <p class="display text-lg tabular-nums">{{ hover.elo }}</p>
      <p class="text-muted">
        {{
          hover.game === 0
            ? 'Départ de la saison'
            : `${hover.game}e match · ${formatDate(hover.played_on)}`
        }}
      </p>
    </div>
  </div>
</template>
