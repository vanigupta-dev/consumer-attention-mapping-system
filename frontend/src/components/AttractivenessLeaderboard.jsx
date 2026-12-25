import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Trophy, RefreshCw } from 'lucide-react'

const API_BASE = 'http://127.0.0.1:8000'

const AttractivenessLeaderboard = () => {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchLeaderboard = () => {
    setLoading(true)
    setError(null)
    axios
      .get(`${API_BASE}/api/analytics/product-attractiveness`)
      .then((res) => {
        setProducts(
          Array.isArray(res.data) ? res.data : res.data?.products || [],
        )
      })
      .catch((err) => {
        console.error('Leaderboard fetch error:', err)
        setError('Could not load product attractiveness data.')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchLeaderboard()
  }, [])

  return (
    <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-amber/15 text-brand-amber flex items-center justify-center">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-brand-heading">
              Product Attractiveness Index
            </h3>
            <p className="text-[11px] text-brand-muted">
              Ranked by weighted gaze, interaction & pickup metrics
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] bg-brand-accent/10 text-brand-accent px-2.5 py-1 rounded-full font-semibold uppercase tracking-wide">
            Weighted Multi-Metric
          </span>
          <button
            onClick={fetchLeaderboard}
            className="p-1.5 rounded-lg bg-brand-canvas hover:bg-brand-border/60 border border-brand-border text-brand-muted hover:text-brand-heading transition"
            title="Refresh leaderboard"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-brand-canvas border-b border-brand-border text-[10px] font-semibold text-brand-muted uppercase tracking-wide">
              <th className="py-3 px-3">Rank</th>
              <th className="py-3 px-3">Product / Display</th>
              <th className="py-3 px-3">Gaze Duration</th>
              <th className="py-3 px-3">Interactions</th>
              <th className="py-3 px-3">Pickup Rate</th>
              <th className="py-3 px-3">Composite Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border">
            {loading ? (
              <tr>
                <td colSpan="6" className="py-8 text-center text-brand-muted">
                  Loading product rankings...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td
                  colSpan="6"
                  className="py-8 text-center text-brand-coral font-medium"
                >
                  {error}
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan="6" className="py-8 text-center text-brand-muted">
                  No product attractiveness records available yet.
                </td>
              </tr>
            ) : (
              products.map((item) => (
                <tr
                  key={item.zone_id ?? item.rank}
                  className="hover:bg-brand-canvas/60 transition"
                >
                  <td className="py-3 px-3 font-bold text-brand-heading">
                    #{item.rank}
                  </td>
                  <td className="py-3 px-3 font-medium text-brand-heading">
                    {item.product_name}
                  </td>
                  <td className="py-3 px-3 font-mono text-brand-muted">
                    {item.raw_attention_sec}s
                  </td>
                  <td className="py-3 px-3 font-mono text-brand-muted">
                    {item.raw_interactions}
                  </td>
                  <td className="py-3 px-3 font-mono text-brand-muted">
                    {(Number(item.pickup_rate ?? 0) * 100).toFixed(0)}%
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        item.attractiveness_score >= 60
                          ? 'bg-brand-teal/15 text-brand-teal'
                          : item.attractiveness_score >= 30
                            ? 'bg-brand-amber/15 text-brand-amber'
                            : 'bg-brand-coral/15 text-brand-coral'
                      }`}
                    >
                      {item.attractiveness_score} / 100
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default AttractivenessLeaderboard;