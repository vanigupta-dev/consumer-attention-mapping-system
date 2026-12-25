import React, { useEffect, useState, useCallback } from 'react'
import Plot from 'react-plotly.js'
import axios from 'axios'
import { Flame, RefreshCw } from 'lucide-react'

const API_BASE = 'http://127.0.0.1:8000'

const ShelfHeatmap = () => {
  const [heatmapData, setHeatmapData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchHeatmap = useCallback(async () => {
    setError(null)
    try {
      const response = await axios.get(`${API_BASE}/api/analytics/heatmap`)
      setHeatmapData(response.data)
    } catch (err) {
      console.error('Error fetching shelf heatmap:', err)
      setError('Failed to load heatmap data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchHeatmap()
    const interval = setInterval(fetchHeatmap, 5000)
    return () => clearInterval(interval)
  }, [fetchHeatmap])

  return (
    <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-coral/10 text-brand-coral flex items-center justify-center">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-brand-heading">
              Shelf Attention Heatmap
            </h3>
            <p className="text-[11px] text-brand-muted">
              Average dwell duration (seconds) across a 5×8 shelf grid •
              auto-refreshes every 5s
            </p>
          </div>
        </div>

        <button
          onClick={fetchHeatmap}
          className="p-1.5 rounded-lg bg-brand-canvas hover:bg-brand-border/60 border border-brand-border text-brand-muted hover:text-brand-heading transition"
          title="Refresh heatmap"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
          />
        </button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-brand-muted">
          Loading shelf heatmap...
        </div>
      ) : error || !heatmapData?.heatmap_matrix ? (
        <div className="py-16 text-center text-xs text-brand-coral font-medium">
          {error || 'No heatmap matrix available yet.'}
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-xl border border-brand-border bg-brand-canvas/40 p-2">
          <Plot
            data={[
              {
                z: heatmapData.heatmap_matrix,
                type: 'heatmap',
                colorscale: 'YlOrRd',
                hoverongaps: false,
                colorbar: {
                  title: 'Dwell (s)',
                  titleside: 'right',
                  tickfont: {
                    family: 'Inter, sans-serif',
                    size: 11,
                    color: '#7B8499',
                  },
                },
              },
            ]}
            layout={{
              autosize: true,
              height: 380,
              margin: { t: 24, r: 24, b: 48, l: 56 },
              paper_bgcolor: 'transparent',
              plot_bgcolor: 'transparent',
              font: { family: 'Inter, sans-serif', color: '#1F2937', size: 11 },
              xaxis: {
                title: 'Shelf Column (Left to Right)',
                gridcolor: '#E6EAF2',
              },
              yaxis: {
                title: 'Shelf Row (Top to Bottom)',
                autorange: 'reversed',
                gridcolor: '#E6EAF2',
              },
            }}
            style={{ width: '100%' }}
            useResizeHandler
            config={{ responsive: true, displayModeBar: false }}
          />
        </div>
      )}
    </section>
  )
}

export default ShelfHeatmap
