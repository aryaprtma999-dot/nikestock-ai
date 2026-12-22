import { createContext, useContext, useMemo, useState } from 'react'
import api from '../api/client.js'

const AuthContext = createContext(null)

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('nikestock_user') || 'null')
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser)

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem('nikestock_token', data.access_token)
    localStorage.setItem('nikestock_user', JSON.stringify(data.user))
    setUser(data.user)
    return data.user
  }

  const logout = () => {
    localStorage.removeItem('nikestock_token')
    localStorage.removeItem('nikestock_user')
    setUser(null)
  }

  const value = useMemo(
    () => ({
      user,
      isAdmin: user?.role === 'admin',
      isManager: user?.role === 'manager',
      login,
      logout,
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
