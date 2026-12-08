import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    guestOnly?: boolean
    requiresAuth?: boolean
    // Admin seulement (un compte connecté peut être un simple joueur).
    requiresAdmin?: boolean
    // Compte rattaché à un joueur (sinon retour à la ligue).
    requiresPlayer?: boolean
    showNav?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/tournois',
      name: 'tournaments',
      component: () => import('@/views/TournamentsView.vue'),
    },
    {
      path: '/tournois/:tournamentId',
      component: () => import('@/views/TournamentLayout.vue'),
      props: (route) => ({ tournamentId: Number(route.params.tournamentId) }),
      children: [
        {
          path: '',
          name: 'bracket',
          component: () => import('@/views/BracketView.vue'),
        },
        {
          path: 'matchs',
          name: 'games',
          component: () => import('@/views/GamesView.vue'),
        },
        {
          path: 'equipes',
          name: 'teams',
          component: () => import('@/views/TeamsView.vue'),
        },
        {
          path: 'stats',
          name: 'tournament-stats',
          component: () => import('@/views/TournamentStatsView.vue'),
        },
        {
          path: 'reglement',
          name: 'rules',
          component: () => import('@/views/RulesView.vue'),
        },
        {
          path: 'equipes/:teamId',
          name: 'team',
          component: () => import('@/views/TeamDetailView.vue'),
          props: (route) => ({ teamId: Number(route.params.teamId) }),
        },
      ],
    },
    {
      path: '/ligue',
      name: 'league',
      component: () => import('@/views/LeagueView.vue'),
    },
    {
      path: '/ligue/direct',
      name: 'league-live',
      component: () => import('@/views/LeagueLiveView.vue'),
    },
    {
      path: '/ligue/saisir',
      name: 'league-entry',
      // Saisie publique (demande du 2026-12-08) : sans compte, le match est
      // anonyme et attend la confirmation d'un des 4 joueurs.
      component: () => import('@/views/LeagueEntryView.vue'),
    },
    {
      path: '/joueurs',
      name: 'players',
      component: () => import('@/views/PlayersView.vue'),
    },
    {
      path: '/joueurs/:playerId',
      name: 'player',
      component: () => import('@/views/PlayerDetailView.vue'),
      props: (route) => ({ playerId: Number(route.params.playerId) }),
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/admin/AdminTournamentsView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/joueurs',
      name: 'admin-players',
      component: () => import('@/views/admin/AdminPlayersView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/tournois/:tournamentId',
      name: 'admin-tournament',
      component: () => import('@/views/admin/AdminTournamentView.vue'),
      props: (route) => ({ tournamentId: Number(route.params.tournamentId) }),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/ligue',
      name: 'admin-league',
      component: () => import('@/views/admin/AdminLeagueView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    // Ancien écran Comptes, fusionné dans Joueurs (2026-12-03).
    { path: '/admin/comptes', redirect: { name: 'admin-players' } },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { guestOnly: true, showNav: false },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'home' },
    },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.meta.guestOnly && auth.user) {
    return { name: auth.isAdmin ? 'admin' : 'league' }
  }
  if (to.meta.requiresAuth && !auth.user) {
    return { name: 'login' }
  }
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return { name: 'league' }
  }
  // Un admin peut saisir pour les autres sans être lui-même joueur.
  // Compte sans joueur (rattaché par l'admin) : pas de saisie.
  if (to.meta.requiresPlayer && !auth.user?.player && !auth.isAdmin) {
    return { name: 'league' }
  }
})

export default router
