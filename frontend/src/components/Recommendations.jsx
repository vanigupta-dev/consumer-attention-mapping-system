import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Lightbulb, CheckCircle2, RefreshCw } from 'lucide-react'

const API_BASE = 'http://127.0.0.1:8000'

const Recommendations = () => {
  const [recommendations, setRecommendations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchRecommendations = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await axios.get(
        `${API_BASE}/api/analytics/recommendations`,
      )
      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.recommendations || []
      setRecommendations(data)
    } catch (err) {
      console.error('Failed to load recommendations:', err)
      setError('Could not load optimization insights.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchRecommendations()
  }, [])

  return (
    <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-amber/15 text-brand-amber flex items-center justify-center">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-brand-heading">
              Optimization & Action Engine
            </h3>
            <p className="text-[11px] text-brand-muted">
              Automated merchandising & placement insights
            </p>
          </div>
        </div>

        <button
          onClick={fetchRecommendations}
          className="p-1.5 rounded-lg bg-brand-canvas hover:bg-brand-border/60 border border-brand-border text-brand-muted hover:text-brand-heading transition"
          title="Refresh recommendations"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
          />
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-brand-muted py-8 text-center">
          Loading optimization insights...
        </p>
      ) : error ? (
        <p className="text-xs text-brand-coral font-medium py-8 text-center">
          {error}
        </p>
      ) : recommendations.length === 0 ? (
        <p className="text-xs text-brand-muted py-8 text-center">
          No recommendations available yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {recommendations.map((item, idx) => (
            <div
              key={item.product_id ?? idx}
              className="border border-brand-border rounded-xl p-4 bg-brand-canvas flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <span className="text-xs font-semibold text-brand-heading">
                    {item.product_name}
                  </span>
                  <span
                    className={`shrink-0 px-2 py-0.5 text-[10px] font-bold rounded-full ${
                      item.composite_score >= 60
                        ? 'bg-brand-teal/15 text-brand-teal'
                        : item.composite_score >= 30
                          ? 'bg-brand-amber/15 text-brand-amber'
                          : 'bg-brand-coral/15 text-brand-coral'
                    }`}
                  >
                    Score: {item.composite_score}
                  </span>
                </div>

                <ul className="text-xs text-brand-muted space-y-2">
                  {(item.recommendations || []).map((rec, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-brand-accent shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default Recommendations;