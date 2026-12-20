import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchCurrentUser, fetchSession, login as apiLogin, logout as apiLogout } from '@/api/auth'
import type { User } from '@/types'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const isChecking = ref(true)
  // Formulaire email + mot de passe proposé sur la page de connexion.
  const passwordLogin = ref(false)
  const isAdmin = computed(() => !!user.value?.is_admin)

  async function checkSession() {
    isChecking.value = true
    try {
      const session = await fetchSession()
      user.value = session.data
      passwordLogin.value = session.password_login
    } catch {
      user.value = null
    } finally {
      isChecking.value = false
    }
  }

  async function login(email: string, password: string) {
    await apiLogin(email, password)
    user.value = await fetchCurrentUser()
  }

  async function logout() {
    await apiLogout()
    user.value = null
  }

  return { user, isChecking, passwordLogin, isAdmin, checkSession, login, logout }
})
