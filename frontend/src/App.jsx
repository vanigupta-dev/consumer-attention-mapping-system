import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { AuthProvider, useAuth } from './context/AuthContext'
import AuthModal from './components/Auth'
import ShelfHeatmap from './components/ShelfHeatmap'
import Recommendations from './components/Recommendations'
import AttractivenessLeaderboard from './components/AttractivenessLeaderboard'
import {
  Download,
  LayoutDashboard,
  LogOut,
  Shield,
  Sliders,
  Eye,
  AlertTriangle,
  Clock,
  TrendingUp,
  Video,
  Activity,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Users,
  CheckCircle2,
  XCircle,
} from 'lucide-react'

const API_BASE = 'http://127.0.0.1:8000'

const PRODUCTS_ANALYTICS = [
  {
    id: 1,
    name: 'Wireless Headphones',
    category: 'Electronics',
    gazeCount: 412,
    dwellAvg: '24.1s',
    attractiveness: 98,
    shelfZone: 'Eye Level',
    action: 'Increase Stock (+20 units)',
  },
  {
    id: 2,
    name: 'Luxury Chronograph Watch',
    category: 'Accessories',
    gazeCount: 342,
    dwellAvg: '18.4s',
    attractiveness: 94,
    shelfZone: 'Eye Level',
    action: 'Cross-sell with Leather Belts',
  },
  {
    id: 3,
    name: 'Organic Cold-Pressed Juice',
    category: 'Beverages',
    gazeCount: 289,
    dwellAvg: '8.2s',
    attractiveness: 78,
    shelfZone: 'Touch Level',
    action: 'Move closer to Checkout',
  },
  {
    id: 4,
    name: 'Artisanal Dark Chocolate',
    category: 'Confectionery',
    gazeCount: 156,
    dwellAvg: '5.1s',
    attractiveness: 52,
    shelfZone: 'Knee Level',
    action: 'Relocate to Eye Level',
  },
]

function MainDashboard() {
  const { user, logout } = useAuth()
  const activeRole = user?.role || 'Store Manager'

  // Navigation
  const [activeTab, setActiveTab] = useState('overview')

  // Filter controls
  const [gazeThreshold, setGazeThreshold] = useState(0)
  const [dwellThreshold, setDwellThreshold] = useState(0)
  const [zoneFilter, setZoneFilter] = useState('')
  const [sourceMode, setSourceMode] = useState('')
  const [logLimit, setLogLimit] = useState(20)

  // Live backend data
  const [dwellLogs, setDwellLogs] = useState([])
  const [zoneSummary, setZoneSummary] = useState([])
  const [alerts, setAlerts] = useState([])
  const [backendOnline, setBackendOnline] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchAnalytics = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: String(logLimit) })
      if (zoneFilter.trim()) params.append('zone_id', zoneFilter.trim())
      if (sourceMode) params.append('source_mode', sourceMode)

      const [logsRes, summaryRes, alertsRes] = await Promise.all([
        fetch(`${API_BASE}/api/analytics/dwell-logs?${params.toString()}`),
        fetch(`${API_BASE}/api/analytics/zone-summary`),
        fetch(`${API_BASE}/api/analytics/alerts`),
      ])

      if (!logsRes.ok) throw new Error('Backend error')

      const logsData = await logsRes.json()
      setDwellLogs(Array.isArray(logsData) ? logsData : logsData.logs || [])

      if (summaryRes.ok) {
        const summaryData = await summaryRes.json()
        setZoneSummary(
          Array.isArray(summaryData) ? summaryData : summaryData.zones || [],
        )
      }

      if (alertsRes.ok) {
        const alertsData = await alertsRes.json()
        setAlerts(
          Array.isArray(alertsData) ? alertsData : alertsData.alerts || [],
        )
      }

      setBackendOnline(true)
      setLastUpdated(new Date().toLocaleTimeString())
    } catch (err) {
      setBackendOnline(false)
    } finally {
      setLoading(false)
    }
  }, [logLimit, zoneFilter, sourceMode])

  useEffect(() => {
    fetchAnalytics()
    const interval = setInterval(fetchAnalytics, 5000)
    return () => clearInterval(interval)
  }, [fetchAnalytics])

  // Apply real-time slider filters on the fetched dwell logs
  const filteredLogs = useMemo(() => {
    return dwellLogs.filter((log) => {
      const dwell = Number(log.dwell_duration_sec ?? log.dwell_time ?? 0)
      const gaze = Number(log.gaze_duration_sec ?? 0)
      return dwell >= dwellThreshold && gaze >= gazeThreshold
    })
  }, [dwellLogs, dwellThreshold, gazeThreshold])

  // Aggregate KPI metrics from live logs
  const kpis = useMemo(() => {
    const total = filteredLogs.length
    const avgDwell = total
      ? (
          filteredLogs.reduce(
            (sum, l) => sum + Number(l.dwell_duration_sec ?? 0),
            0,
          ) / total
        ).toFixed(1)
      : '0.0'
    const measurable = filteredLogs.filter((l) => l.gaze_measurable)
    const avgGaze = measurable.length
      ? (
          measurable.reduce(
            (sum, l) => sum + Number(l.gaze_duration_sec ?? 0),
            0,
          ) / measurable.length
        ).toFixed(1)
      : '0.0'
    const avgScore = total
      ? (
          (filteredLogs.reduce(
            (sum, l) => sum + Number(l.engagement_score ?? 0),
            0,
          ) /
            total) *
          100
        ).toFixed(0)
      : '0'
    return {
      total,
      avgDwell,
      avgGaze,
      avgScore,
      measurableCount: measurable.length,
    }
  }, [filteredLogs])

  const handleDownloadPDF = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/api/analytics/export/pdf?role=${encodeURIComponent(activeRole)}`,
      )
      if (!response.ok) throw new Error('PDF endpoint unavailable')
      const contentType = response.headers.get('content-type')
      if (!contentType || !contentType.includes('application/pdf'))
        throw new Error('Invalid PDF')

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${activeRole.replace(/\s+/g, '_')}_Report.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      window.print()
    }
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'stream', label: 'Live Stream', icon: Video },
    { id: 'logs', label: 'Dwell Logs', icon: Clock },
    {
      id: 'alerts',
      label: 'Alerts',
      icon: AlertTriangle,
      badge: alerts.length,
    },
  ]

  return (
    <div className="min-h-screen flex bg-brand-canvas text-brand-heading font-sans">
      {/* LEFT SIDEBAR — Paces Slate-Indigo Gradient */}
      <aside
        className="w-64 shrink-0 hidden md:flex flex-col text-brand-sidebarText shadow-lg"
        style={{
          background: 'linear-gradient(180deg, #2A304C 0%, #49527A 100%)',
        }}
      >
        <div className="px-6 py-5 flex items-center gap-3 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-brand-teal/20 text-brand-teal flex items-center justify-center">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-white font-bold text-sm tracking-wide">
              AttentionMap
            </h1>
            <p className="text-[11px] text-brand-sidebarText/80">
              Retail Analytics v3.1
            </p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-brand-sidebarText/60 mb-2">
            Main
          </p>
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge > 0 && (
                  <span className="bg-brand-coral text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}

          <div className="pt-6">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-brand-sidebarText/60 mb-2">
              System Status
            </p>
            <div className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <div className="flex items-center gap-2 text-white font-medium">
                {backendOnline ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
                    API Connected
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-brand-coral" />
                    API Offline
                  </>
                )}
              </div>
              <p className="text-[11px] text-brand-sidebarText/75 mt-1 truncate">
                {lastUpdated ? `Synced ${lastUpdated}` : 'Waiting for :8000...'}
              </p>
            </div>
          </div>
        </nav>

        <div className="p-4 border-t border-white/10">
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white py-2 rounded-xl text-xs font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOP HEADER */}
        <header className="bg-brand-surface border-b border-brand-border px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-brand-heading">
                Consumer Attention Mapping
              </h2>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                  backendOnline
                    ? 'bg-brand-teal/10 text-brand-teal'
                    : 'bg-brand-coral/10 text-brand-coral'
                }`}
              >
                {backendOnline ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <XCircle className="w-3 h-3" />
                )}
                {backendOnline ? 'Live' : 'Offline'}
              </span>
            </div>
            <p className="text-xs text-brand-muted mt-0.5 flex items-center gap-2">
              <span>{user?.email}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-brand-accent font-medium">
                <Shield className="w-3.5 h-3.5" /> {activeRole}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchAnalytics}
              className="flex items-center gap-1.5 bg-brand-canvas hover:bg-brand-border/60 border border-brand-border text-brand-heading px-3 py-2 rounded-xl text-xs font-medium transition"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <button
              onClick={handleDownloadPDF}
              className="flex items-center gap-2 bg-brand-accent hover:bg-brand-accent/90 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export PDF
            </button>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <main className="flex-1 p-6 space-y-6 overflow-y-auto">
          {/* FILTER BAR */}
          <section className="bg-brand-surface border border-brand-border rounded-2xl p-5 shadow-card">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-muted uppercase tracking-wide">
                <Sliders className="w-4 h-4 text-brand-accent" />
                <span>Real-Time Threshold & Query Filters</span>
              </div>
              <span className="text-[11px] text-brand-muted">
                Showing{' '}
                <strong className="text-brand-heading">
                  {filteredLogs.length}
                </strong>{' '}
                of {dwellLogs.length} logs
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-brand-canvas rounded-xl p-3 border border-brand-border">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-brand-muted">Min Gaze</span>
                  <span className="font-semibold text-brand-accent">
                    {gazeThreshold}s
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="1"
                  value={gazeThreshold}
                  onChange={(e) => setGazeThreshold(parseFloat(e.target.value))}
                  className="w-full accent-brand-accent h-1.5 rounded-lg cursor-pointer"
                />
              </div>

              <div className="bg-brand-canvas rounded-xl p-3 border border-brand-border">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-brand-muted">Min Dwell</span>
                  <span className="font-semibold text-brand-teal">
                    {dwellThreshold}s
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="60"
                  step="5"
                  value={dwellThreshold}
                  onChange={(e) =>
                    setDwellThreshold(parseInt(e.target.value, 10))
                  }
                  className="w-full accent-brand-teal h-1.5 rounded-lg cursor-pointer"
                />
              </div>

              <div className="bg-brand-canvas rounded-xl p-3 border border-brand-border">
                <label className="block text-[11px] text-brand-muted mb-1">
                  Zone ID
                </label>
                <input
                  type="text"
                  placeholder="e.g. 101"
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg px-2.5 py-1 text-xs text-brand-heading focus:outline-none focus:border-brand-accent"
                />
              </div>

              <div className="bg-brand-canvas rounded-xl p-3 border border-brand-border">
                <label className="block text-[11px] text-brand-muted mb-1">
                  Source Mode
                </label>
                <select
                  value={sourceMode}
                  onChange={(e) => setSourceMode(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg px-2.5 py-1 text-xs text-brand-heading focus:outline-none focus:border-brand-accent"
                >
                  <option value="">All Sources</option>
                  <option value="local_video">local_video</option>
                  <option value="webcam">webcam</option>
                </select>
              </div>

              <div className="bg-brand-canvas rounded-xl p-3 border border-brand-border">
                <label className="block text-[11px] text-brand-muted mb-1">
                  Fetch Limit
                </label>
                <select
                  value={logLimit}
                  onChange={(e) => setLogLimit(Number(e.target.value))}
                  className="w-full bg-brand-surface border border-brand-border rounded-lg px-2.5 py-1 text-xs text-brand-heading focus:outline-none focus:border-brand-accent"
                >
                  <option value={10}>10 latest</option>
                  <option value={20}>20 latest</option>
                  <option value={50}>50 latest</option>
                  <option value={100}>100 latest</option>
                </select>
              </div>
            </div>
          </section>

          {/* KPI CARDS */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted">
                  Total Tracked Visits
                </span>
                <div className="w-9 h-9 rounded-xl bg-brand-accent/10 text-brand-accent flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-brand-heading mt-3">
                {kpis.total}
              </p>
              <p className="text-xs text-brand-teal mt-1 font-medium">
                {kpis.measurableCount} with measurable gaze
              </p>
            </div>

            <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted">
                  Avg Dwell Duration
                </span>
                <div className="w-9 h-9 rounded-xl bg-brand-teal/10 text-brand-teal flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-brand-heading mt-3">
                {kpis.avgDwell}s
              </p>
              <p className="text-xs text-brand-muted mt-1">
                Across filtered sessions
              </p>
            </div>

            <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted">
                  Avg Gaze Duration
                </span>
                <div className="w-9 h-9 rounded-xl bg-brand-amber/15 text-brand-amber flex items-center justify-center">
                  <Eye className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-brand-heading mt-3">
                {kpis.avgGaze}s
              </p>
              <p className="text-xs text-brand-muted mt-1">
                Front / 3/4 face detections
              </p>
            </div>

            <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted">
                  Avg Engagement Score
                </span>
                <div className="w-9 h-9 rounded-xl bg-brand-coral/10 text-brand-coral flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-brand-heading mt-3">
                {kpis.avgScore}%
              </p>
              <p className="text-xs text-brand-muted mt-1">
                Weighted dwell + gaze score
              </p>
            </div>
          </section>

          {/* TAB: LIVE STREAM */}
          {activeTab === 'stream' && (
            <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-brand-heading flex items-center gap-2">
                  <Video className="w-4 h-4 text-brand-accent" /> Live Computer
                  Vision Feed
                </h3>
                <span className="text-[11px] text-brand-muted font-mono">
                  {API_BASE}/api/video/stream
                </span>
              </div>
              <div className="rounded-xl overflow-hidden bg-brand-canvas border border-brand-border flex items-center justify-center min-h-[360px]">
                <img
                  src={`${API_BASE}/api/video/stream`}
                  alt="Live video stream"
                  className="w-full max-h-[520px] object-contain"
                />
              </div>
            </section>
          )}

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Zone Summary Card */}
              <section className="lg:col-span-2 bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
                <h3 className="text-sm font-bold text-brand-heading mb-4 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-brand-accent" /> Zone Performance
                  Summary
                </h3>
                {zoneSummary.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {zoneSummary.map((z, idx) => (
                      <div
                        key={idx}
                        className="bg-brand-canvas border border-brand-border rounded-xl p-4"
                      >
                        <span className="text-[10px] font-bold uppercase text-brand-accent">
                          Zone {z.zone_id ?? idx + 1}
                        </span>
                        <p className="text-sm font-semibold text-brand-heading mt-0.5 truncate">
                          {z.zone_name || z.department || 'Retail Zone'}
                        </p>
                        <p className="text-xl font-bold text-brand-heading mt-2">
                          {z.total_visits ?? z.visit_count ?? 0}{' '}
                          <span className="text-xs font-normal text-brand-muted">
                            visits
                          </span>
                        </p>
                        <p className="text-xs text-brand-teal font-medium mt-1">
                          Avg dwell:{' '}
                          {Number(
                            z.avg_dwell_sec ?? z.avg_dwell_duration_sec ?? 0,
                          ).toFixed(1)}
                          s
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-brand-muted py-8 text-center">
                    No zone summary records yet. Start your video stream to
                    populate live data.
                  </p>
                )}
              </section>

              {/* Live Alerts Card */}
              <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
                <h3 className="text-sm font-bold text-brand-heading mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-brand-amber" /> Active
                  Alerts
                </h3>
                {alerts.length > 0 ? (
                  <div className="space-y-3">
                    {alerts.slice(0, 5).map((alert, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-brand-amber/10 border-l-4 border-brand-amber rounded-xl text-xs"
                      >
                        <p className="font-semibold text-brand-heading">
                          {alert.title ||
                            alert.type ||
                            `Zone ${alert.zone_id ?? ''} Alert`}
                        </p>
                        <p className="text-brand-muted mt-0.5">
                          {alert.message ||
                            alert.description ||
                            JSON.stringify(alert)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 bg-brand-canvas rounded-xl border border-brand-border text-xs text-brand-muted text-center">
                    All zones operating normally. No active alerts.
                  </div>
                )}
              </section>
            </div>
          )}

          {/* LIVE DWELL LOGS TABLE (shown on overview & logs tab) */}
          {(activeTab === 'overview' || activeTab === 'logs') && (
            <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-brand-heading flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand-teal" /> Recent Shopper
                  Dwell Logs
                </h3>
                <span className="text-[11px] text-brand-muted">
                  Auto-refreshes every 5s
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-brand-canvas text-brand-muted uppercase text-[10px] tracking-wide border-b border-brand-border">
                    <tr>
                      <th className="py-3 px-3">Track</th>
                      <th className="py-3 px-3">Zone</th>
                      <th className="py-3 px-3">Source</th>
                      <th className="py-3 px-3">Dwell (s)</th>
                      <th className="py-3 px-3">Gaze (s)</th>
                      <th className="py-3 px-3">Gaze Status</th>
                      <th className="py-3 px-3">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {filteredLogs.length > 0 ? (
                      filteredLogs.map((log, i) => (
                        <tr
                          key={log.id ?? i}
                          className="hover:bg-brand-canvas/60 transition"
                        >
                          <td className="py-3 px-3 font-semibold text-brand-heading">
                            #{log.track_id}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-medium text-brand-heading">
                              {log.zone_id}
                            </span>
                            {log.zone_name && (
                              <span className="text-brand-muted ml-1">
                                ({log.zone_name})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-brand-muted">
                            {log.source_mode}
                          </td>
                          <td className="py-3 px-3 font-mono font-medium">
                            {Number(log.dwell_duration_sec ?? 0).toFixed(2)}
                          </td>
                          <td className="py-3 px-3 font-mono">
                            {log.gaze_duration_sec !== null &&
                            log.gaze_duration_sec !== undefined
                              ? Number(log.gaze_duration_sec).toFixed(2)
                              : 'N/A'}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                log.gaze_measurable
                                  ? 'bg-brand-teal/15 text-brand-teal'
                                  : 'bg-brand-amber/15 text-brand-amber'
                              }`}
                            >
                              {log.gaze_status ||
                                (log.gaze_measurable
                                  ? 'measured'
                                  : 'not_measurable')}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-bold text-brand-accent">
                            {Number(log.engagement_score ?? 0).toFixed(2)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan="7"
                          className="py-8 text-center text-brand-muted"
                        >
                          {backendOnline
                            ? 'No logs match the current filters.'
                            : 'Backend not reachable at http://127.0.0.1:8000.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB: ALERTS */}
          {activeTab === 'alerts' && (
            <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
              <h3 className="text-sm font-bold text-brand-heading mb-4 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-brand-amber" /> Full
                Alerts Feed
              </h3>
              {alerts.length > 0 ? (
                <div className="space-y-3">
                  {alerts.map((alert, idx) => (
                    <div
                      key={idx}
                      className="p-4 bg-brand-canvas border border-brand-border border-l-4 border-l-brand-amber rounded-xl text-xs"
                    >
                      <p className="font-semibold text-brand-heading">
                        {alert.title || alert.type || `Alert #${idx + 1}`}
                      </p>
                      <p className="text-brand-muted mt-1">
                        {alert.message ||
                          alert.description ||
                          JSON.stringify(alert)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-brand-muted">
                  No alerts reported by the backend.
                </p>
              )}
            </section>
          )}

          {/* ROLE-SPECIFIC SUPPLEMENTARY INSIGHTS */}
          {activeTab === 'overview' && activeRole === 'Retail Analyst' && (
            <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
              <h3 className="text-sm font-bold text-brand-heading mb-4 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-brand-accent" /> Product
                Attractiveness Matrix
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-brand-canvas text-brand-muted uppercase text-[10px] border-b border-brand-border">
                    <tr>
                      <th className="py-3 px-3">Product</th>
                      <th className="py-3 px-3">Shelf Zone</th>
                      <th className="py-3 px-3">Gaze Count</th>
                      <th className="py-3 px-3">Score</th>
                      <th className="py-3 px-3">Recommended Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {PRODUCTS_ANALYTICS.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-3 font-medium text-brand-heading">
                          {p.name}
                        </td>
                        <td className="py-3 px-3 text-brand-muted">
                          {p.shelfZone}
                        </td>
                        <td className="py-3 px-3 font-mono">{p.gazeCount}</td>
                        <td className="py-3 px-3 font-bold text-brand-accent">
                          {p.attractiveness} / 100
                        </td>
                        <td className="py-3 px-3 text-brand-teal font-medium">
                          {p.action}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === 'overview' && activeRole === 'Marketing Manager' && (
            <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 shadow-card">
              <h3 className="text-sm font-bold text-brand-heading mb-4 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-amber" /> Campaign A/B
                Visual Saliency
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-brand-canvas border border-brand-border rounded-xl p-4">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-brand-muted uppercase">
                      Variant A (Neon Header)
                    </span>
                    <span className="text-brand-teal font-bold">
                      +24% Attention
                    </span>
                  </div>
                  <p className="text-2xl font-bold text-brand-heading mt-2">
                    78.4%
                  </p>
                  <p className="text-xs text-brand-muted mt-1 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Avg gaze: 18.2s
                  </p>
                </div>
                <div className="bg-brand-canvas border border-brand-border rounded-xl p-4">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-brand-muted uppercase">
                      Variant B (Standard)
                    </span>
                    <span className="text-brand-coral font-bold">
                      -8% Attention
                    </span>
                  </div>
                  <p className="text-2xl font-bold text-brand-heading mt-2">
                    52.1%
                  </p>
                  <p className="text-xs text-brand-muted mt-1 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Avg gaze: 9.4s
                  </p>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}


function AppContent() {
  const { user } = useAuth()
  if (!user) return <AuthModal />
  return <MainDashboard />
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
