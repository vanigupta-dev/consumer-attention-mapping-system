import { useEffect, useState } from 'react'

const API_BASE = 'http://127.0.0.1:8000'

export default function ManagerInsights() {
  const [insights, setInsights] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchInsights = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/analytics/insights`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setInsights(data.insights || [])
      setError(null)
    } catch (err) {
      setError('Could not load insights.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInsights()
    const interval = setInterval(fetchInsights, 15000) // auto-refresh every 15s
    return () => clearInterval(interval)
  }, [])

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '16px 20px',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: '15px',
            fontWeight: 600,
            color: '#0f172a',
          }}
        >
          Actionable Zone Insights
        </h3>
        <button
          onClick={fetchInsights}
          style={{
            background: '#f1f5f9',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '4px 10px',
            fontSize: '12px',
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          Refresh
        </button>
      </div>

      {loading && (
        <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
          Loading insights...
        </p>
      )}
      {error && (
        <p style={{ fontSize: '13px', color: '#dc2626', margin: 0 }}>{error}</p>
      )}

      {!loading && !error && insights.length === 0 && (
        <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
          No dwell data logged yet.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {insights.map((item) => (
          <div
            key={item.zone_id}
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderLeft: '3px solid #4f46e5',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '13px',
              color: '#1e293b',
              lineHeight: 1.45,
            }}
          >
            {item.recommendation}
          </div>
        ))}
      </div>
    </div>
  )
}
