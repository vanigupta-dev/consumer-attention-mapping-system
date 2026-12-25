import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Eye, EyeOff, Mail, Lock, UserCheck, AlertCircle } from 'lucide-react'
import axios from 'axios'

const API_BASE = 'http://127.0.0.1:8000'

export default function AuthModal() {
  const [isRegister, setIsRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState('Store Manager')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const { login } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (isRegister) {
        await axios.post(`${API_BASE}/api/auth/register`, {
          email,
          password,
          role,
        })
      }
      await login(email, password)
    } catch (err) {
      const detail = err?.response?.data?.detail
      const msg =
        typeof detail === 'string'
          ? detail
          : err?.message || 'An unexpected error occurred.'
      setError(String(msg))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-brand-canvas flex items-center justify-center p-4 font-sans">
      <div className="bg-brand-surface border border-brand-border rounded-2xl w-full max-w-md overflow-hidden shadow-card">
        {/* Header — matches Paces slate-indigo sidebar gradient */}
        <div
          className="px-6 py-7 text-center text-white"
          style={{
            background: 'linear-gradient(135deg, #2A304C 0%, #49527A 100%)',
          }}
        >
          <div className="inline-flex w-12 h-12 items-center justify-center bg-brand-teal/20 border border-brand-teal/30 rounded-2xl text-brand-teal mb-3">
            <Eye className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold tracking-tight">
            Consumer Attention Mapping
          </h2>
          <p className="text-xs text-brand-sidebarText mt-1">
            {isRegister
              ? 'Create your analytics account'
              : 'Sign in to Retail Analytics Portal'}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 bg-brand-coral/10 border border-brand-coral/20 border-l-4 border-l-brand-coral text-brand-coral text-xs rounded-xl break-words">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-brand-muted uppercase tracking-wide mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-brand-muted absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="analyst@retail.com"
                className="w-full bg-brand-canvas border border-brand-border rounded-xl pl-9 pr-3 py-2 text-xs text-brand-heading placeholder-brand-muted/70 focus:outline-none focus:border-brand-accent focus:bg-brand-surface transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-brand-muted uppercase tracking-wide mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-brand-muted absolute left-3 top-2.5" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-brand-canvas border border-brand-border rounded-xl pl-9 pr-9 py-2 text-xs text-brand-heading placeholder-brand-muted/70 focus:outline-none focus:border-brand-accent focus:bg-brand-surface transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 text-brand-muted hover:text-brand-heading transition cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isRegister && (
            <div>
              <label className="block text-[11px] font-semibold text-brand-muted uppercase tracking-wide mb-1.5">
                Assigned Role
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-brand-muted absolute left-3 top-2.5" />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-brand-canvas border border-brand-border rounded-xl pl-9 pr-3 py-2 text-xs text-brand-heading focus:outline-none focus:border-brand-accent focus:bg-brand-surface transition cursor-pointer"
                >
                  <option value="Store Manager">Store Manager</option>
                  <option value="Retail Analyst">Retail Analyst</option>
                  <option value="Marketing Manager">Marketing Manager</option>
                </select>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-accent hover:bg-brand-accent/90 text-white font-semibold text-xs py-2.5 rounded-xl transition shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Processing...'
              : isRegister
                ? 'Register Account'
                : 'Sign In to Portal'}
          </button>
        </form>
      </div>
    </div>
  )
}