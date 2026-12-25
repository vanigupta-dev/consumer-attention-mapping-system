import React, { createContext, useContext, useState } from 'react';
import axios from 'axios';

const API_BASE = 'http://127.0.0.1:8000'
const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('cams_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  const login = async (email, password) => {
    try {
      const response = await axios.post(`${API_BASE}/api/auth/login`, {
        email,
        password,
      })

      const loggedInUser = response.data.user || response.data
      setUser(loggedInUser)
      localStorage.setItem('cams_user', JSON.stringify(loggedInUser))
      return loggedInUser
    } catch (err) {
      const detail = err.response?.data?.detail
      let errorMsg = 'Authentication failed'

      if (Array.isArray(detail)) {
        errorMsg = detail
          .map((e) => `${e.loc?.[1] ?? 'field'}: ${e.msg}`)
          .join(', ')
      } else if (typeof detail === 'string') {
        errorMsg = detail
      } else if (err.message) {
        errorMsg = err.message
      }

      throw new Error(errorMsg)
    }
  }

  const logout = () => {
    setUser(null)
    localStorage.removeItem('cams_user')
  }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext);