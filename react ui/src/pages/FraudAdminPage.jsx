import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import * as api from '../services/api';

// ─── Threat Types the system can detect ───────────────────────────────────────
// ── Threat color palette: amber (primary) + semantic severity ─────────────────
const THREAT_META = {
  VELOCITY_BREACH:  { label: 'Velocity Breach',    color: '#fcd535', bg: 'rgba(252,213,53,0.10)',  icon: 'VB', desc: 'Unusually high transaction volume in a short period' },
  LARGE_TRANSACTION:{ label: 'Large Transaction',   color: '#ef4444', bg: 'rgba(239,68,68,0.10)',   icon: 'LT', desc: 'Single transaction exceeds safe threshold' },
  RAPID_TRADING:    { label: 'Rapid Trading',       color: '#f97316', bg: 'rgba(249,115,22,0.10)',  icon: 'RT', desc: 'Abnormally high trade frequency detected' },
  SUSPICIOUS_LOGIN: { label: 'Suspicious Login',    color: '#94a3b8', bg: 'rgba(148,163,184,0.10)', icon: 'SL', desc: 'Login from unknown device or location' },
  STRUCTURING:      { label: 'Structuring',         color: '#ef4444', bg: 'rgba(239,68,68,0.12)',   icon: 'ST', desc: 'Multiple transactions just below reporting threshold' },
  ACCOUNT_TAKEOVER: { label: 'Account Takeover',    color: '#ef4444', bg: 'rgba(239,68,68,0.14)',   icon: 'AT', desc: 'Credential change after suspicious login pattern' },
  WASH_TRADING:     { label: 'Wash Trading',        color: '#818cf8', bg: 'rgba(129,140,248,0.10)', icon: 'WT', desc: 'Circular trades between related accounts detected' },
};

const getMeta = (triggerEvent) => THREAT_META[triggerEvent] || {
  label: triggerEvent, color: '#94a3b8', bg: 'rgba(148,163,184,0.10)', icon: '?', desc: 'Anomalous pattern detected'
};

const RISK_COLORS = { LOW: '#22d3a5', MEDIUM: '#fcd535', HIGH: '#f97316', CRITICAL: '#ef4444' };
const STATUS_STYLES = {
  OPEN:          { bg: 'rgba(239,68,68,0.15)',   text: '#ef4444',   border: 'rgba(239,68,68,0.3)'   },
  INVESTIGATING: { bg: 'rgba(59,130,246,0.15)',  text: '#60a5fa',   border: 'rgba(59,130,246,0.3)'  },
  RESOLVED:      { bg: 'rgba(34,211,165,0.12)',  text: '#22d3a5',   border: 'rgba(34,211,165,0.3)'  },
  FALSE_POSITIVE:{ bg: 'rgba(148,163,184,0.10)', text: '#64748b',   border: 'rgba(148,163,184,0.2)' },
};

function StatusBadge({ status }) {
  const s = STATUS_STYLES[status] || STATUS_STYLES.OPEN;
  return (
    <span className="px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md border"
      style={{ background: s.bg, color: s.text, borderColor: s.border }}>
      {status.replace('_', ' ')}
    </span>
  );
}

export default function FraudAdminPage() {
  const [alerts, setAlerts]             = useState([]);
  const [loading, setLoading]           = useState(true);
  const [wsConnected, setWsConnected]   = useState(false);
  const [filter, setFilter]             = useState('ALL');   // ALL | OPEN | INVESTIGATING | RESOLVED
  const [userSearch, setUserSearch]     = useState('');
  const [threatFilter, setThreatFilter] = useState('ALL');  // ALL | VELOCITY_BREACH | LARGE_TRANSACTION | ...
  const [minScore, setMinScore]         = useState(0);       // minimum scoreDelta filter
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [profile, setProfile]           = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [actionLoading, setActionLoading]   = useState(null);
  const stompRef = useRef(null);

  const WS_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080') + '/ws/fraud';

  // ── Load all alerts on mount ──────────────────────────────────────────────
  useEffect(() => {
    loadAlerts();
    const cleanup = setupWebSocket();
    return cleanup;
  }, []);

  async function loadAlerts() {
    setLoading(true);
    try {
      const data = await api.getFraudAlerts();
      setAlerts(data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
    } catch (e) {
      console.error('Failed to load alerts:', e);
    } finally {
      setLoading(false);
    }
  }

  function setupWebSocket() {
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      reconnectDelay: 5000,
      onConnect: () => {
        setWsConnected(true);
        client.subscribe('/topic/fraud-alerts', (msg) => {
          if (msg.body) {
            const a = JSON.parse(msg.body);
            setAlerts(prev => [a, ...prev.filter(x => x.id !== a.id)]);
          }
        });
      },
      onDisconnect: () => setWsConnected(false),
    });
    client.activate();
    stompRef.current = client;
    return () => client.deactivate();
  }

  // ── Load risk profile for a user ────────────────────────────────────────
  async function loadProfile(userId) {
    if (!userId) return;
    setProfileLoading(true);
    try {
      const data = await api.getRiskProfile(userId);
      setProfile(data);
    } catch (e) {
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }

  // ── Click alert row → select + load profile ───────────────────────────
  function handleSelectAlert(alert) {
    setSelectedAlert(a => a?.id === alert.id ? null : alert);
    loadProfile(alert.userId);
  }

  // ── Update alert status ──────────────────────────────────────────────
  async function updateStatus(alertId, status) {
    setActionLoading(alertId + status);
    try {
      await api.updateFraudAlertStatus(alertId, status);
      setAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status } : a));
      if (selectedAlert?.id === alertId) setSelectedAlert(a => ({ ...a, status }));
    } catch (e) {
      console.error('Update status failed:', e);
    } finally {
      setActionLoading(null);
    }
  }

  // ── Freeze / Unfreeze user ───────────────────────────────────────────
  async function toggleFreeze(userId, shouldFreeze) {
    setActionLoading('freeze' + userId);
    try {
      if (shouldFreeze) {
        await api.freezeUser(userId);
      } else {
        await api.unfreezeUser(userId);
      }
      await loadProfile(userId);
    } catch (e) {
      console.error('Freeze action failed:', e);
    } finally {
      setActionLoading(null);
    }
  }

  const filtered = alerts.filter(a => {
    if (filter !== 'ALL' && a.status !== filter) return false;
    if (userSearch.trim() && !String(a.userId).includes(userSearch.trim())) return false;
    if (threatFilter !== 'ALL' && a.triggerEvent !== threatFilter) return false;
    if (minScore > 0 && (a.scoreDelta || 0) < minScore) return false;
    return true;
  });
  const openCount = alerts.filter(a => a.status === 'OPEN').length;
  const criticalCount = alerts.filter(a => a.scoreDelta >= 50).length;

  return (
    <div style={{ background: '#080d14', minHeight: '100vh', color: '#e2e8f0', fontFamily: 'Inter, monospace' }}
      className="flex flex-col h-full">

      {/* ── Header ── */}
      <div style={{ background: '#0c1320', borderBottom: '1px solid #1a2840', padding: '18px 28px' }}
        className="flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', boxShadow: '0 0 12px #ef4444' }}
            className={wsConnected ? 'animate-pulse' : ''} />
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.5px', background: 'linear-gradient(90deg,#ef4444,#f97316)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Global Threat Stream
            </h1>
            <p style={{ fontSize: 11, color: '#475569', fontFamily: 'monospace', marginTop: 2 }}>
              SOC · Real-time Fraud Detection · {wsConnected ? ' LIVE' : ' OFFLINE'}
            </p>
          </div>
        </div>

        {/* Stats pills */}
        <div className="flex items-center gap-3">
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, padding: '6px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#ef4444', lineHeight: 1 }}>{openCount}</div>
            <div style={{ fontSize: 10, color: '#ef4444', opacity: 0.7, letterSpacing: 1 }}>OPEN</div>
          </div>
          <div style={{ background: 'rgba(249,115,22,0.12)', border: '1px solid rgba(249,115,22,0.25)', borderRadius: 8, padding: '6px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#f97316', lineHeight: 1 }}>{criticalCount}</div>
            <div style={{ fontSize: 10, color: '#f97316', opacity: 0.7, letterSpacing: 1 }}>HIGH RISK</div>
          </div>
          <div style={{ background: 'rgba(148,163,184,0.08)', border: '1px solid rgba(148,163,184,0.15)', borderRadius: 8, padding: '6px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#94a3b8', lineHeight: 1 }}>{alerts.length}</div>
            <div style={{ fontSize: 10, color: '#94a3b8', opacity: 0.7, letterSpacing: 1 }}>TOTAL</div>
          </div>
          <button onClick={loadAlerts} style={{ background: 'rgba(252,213,53,0.08)', border: '1px solid rgba(252,213,53,0.2)', borderRadius: 8, padding: '8px 14px', color: '#fcd535', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* ── Filter bar ── */}
      <div style={{ background: '#0a1020', borderBottom: '1px solid #1a2840', padding: '10px 28px', display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0 }}>
        {/* Row 1: Status + User ID + Score threshold */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 10, color: '#334155', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>Status:</span>
          {['ALL', 'OPEN', 'INVESTIGATING', 'RESOLVED', 'FALSE_POSITIVE'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            style={{
              padding: '5px 14px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer',
              letterSpacing: 0.8, textTransform: 'uppercase',
              background: filter === f ? (STATUS_STYLES[f]?.bg || 'rgba(252,213,53,0.15)') : 'transparent',
              color: filter === f ? (STATUS_STYLES[f]?.text || '#fcd535') : '#475569',
              border: `1px solid ${filter === f ? (STATUS_STYLES[f]?.border || 'rgba(252,213,53,0.3)') : 'transparent'}`,
              transition: 'all 0.2s',
            }}>
          {f.replace('_', ' ')}
            {f === 'OPEN' && openCount > 0 && (
              <span style={{ marginLeft: 6, background: '#ef4444', color: '#fff', borderRadius: 99, padding: '1px 6px', fontSize: 10 }}>{openCount}</span>
            )}
          </button>
        ))}

          {/* User ID search */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input
              value={userSearch} onChange={e => setUserSearch(e.target.value)}
              placeholder="Filter by User ID..."
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid #1a2840', borderRadius: 6, padding: '4px 10px', color: '#94a3b8', fontSize: 12, outline: 'none', width: 160 }}
            />
            {(userSearch || threatFilter !== 'ALL' || minScore > 0) && (
              <button onClick={() => { setUserSearch(''); setThreatFilter('ALL'); setMinScore(0); }}
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 6, padding: '4px 8px', color: '#ef4444', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                 Clear
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Threat type chips */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 10, color: '#334155', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>Type:</span>
          {['ALL', ...Object.keys(THREAT_META)].map(t => {
            const meta = t === 'ALL' ? null : THREAT_META[t];
            const isActive = threatFilter === t;
            return (
              <button key={t} onClick={() => setThreatFilter(t)}
                style={{
                  padding: '4px 10px', borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: 'pointer',
                  textTransform: 'uppercase', letterSpacing: 0.5,
                  background: isActive ? (meta?.bg || 'rgba(252,213,53,0.15)') : 'transparent',
                  color: isActive ? (meta?.color || '#fcd535') : '#334155',
                  border: `1px solid ${isActive ? (meta?.color || '#fcd535') + '55' : 'transparent'}`,
                  transition: 'all 0.15s',
                }}>
                {meta ? `${meta.icon} ${meta.label}` : 'ALL'}
              </button>
            );
          })}

          {/* Min score slider */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, color: '#334155', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>Min Score: {minScore}</span>
            <input type="range" min="0" max="100" step="5" value={minScore} onChange={e => setMinScore(Number(e.target.value))}
              style={{ width: 100, accentColor: '#ef4444' }} />
          </div>
        </div>
      </div>

      {/* ── Main Content: Stream + Side Panel ── */}
      <div className="flex flex-1 overflow-hidden">


        {/* ── Alert Stream ── */}
        <div className="flex-1 overflow-y-auto" style={{ padding: '20px 24px', gap: 12, display: 'flex', flexDirection: 'column' }}>
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div style={{ color: '#ef4444', fontFamily: 'monospace', fontSize: 14, letterSpacing: 2 }} className="animate-pulse">
                ESTABLISHING SECURE CHANNEL...
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-4">
              <div style={{ fontSize: 48 }}>️</div>
              <div style={{ color: '#22d3a5', fontFamily: 'monospace', fontSize: 14, letterSpacing: 2 }}>
                ALL SYSTEMS NOMINAL. NO THREATS DETECTED.
              </div>
              <div style={{ color: '#334155', fontSize: 12, fontFamily: 'monospace' }}>Filter: {filter}</div>
            </div>
          ) : (
            <AnimatePresence>
              {filtered.map((alert, idx) => {
                const meta = getMeta(alert.triggerEvent);
                const isSelected = selectedAlert?.id === alert.id;
                return (
                  <motion.div key={alert.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx < 10 ? idx * 0.03 : 0 }}
                    onClick={() => handleSelectAlert(alert)}
                    style={{
                      background: isSelected ? 'rgba(239,68,68,0.06)' : '#0c1320',
                      border: `1px solid ${isSelected ? 'rgba(239,68,68,0.4)' : '#1a2840'}`,
                      borderLeft: `4px solid ${alert.status === 'OPEN' ? meta.color : alert.status === 'RESOLVED' ? '#22d3a5' : alert.status === 'INVESTIGATING' ? '#60a5fa' : '#334155'}`,
                      borderRadius: 12,
                      padding: '16px 20px',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      flexShrink: 0,
                    }}
                    className="hover:border-slate-600"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        {/* Icon */}
                        <div style={{ fontSize: 22, flexShrink: 0, marginTop: 2 }}>{meta.icon}</div>

                        <div className="flex-1 min-w-0">
                          {/* Top row */}
                          <div className="flex items-center gap-3 flex-wrap mb-2">
                            <span style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.25)', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontFamily: 'monospace', fontWeight: 700 }}>
                              USER-{alert.userId}
                            </span>
                            <span style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.color}33`, borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>
                              {meta.label}
                            </span>
                            <StatusBadge status={alert.status} />
                            <span style={{ color: '#334155', fontSize: 11, fontFamily: 'monospace', marginLeft: 'auto' }}>
                              {new Date(alert.createdAt).toLocaleString()}
                            </span>
                          </div>

                          {/* Description */}
                          <p style={{ color: '#94a3b8', fontSize: 13, margin: 0 }}>
                            {alert.description || meta.desc}
                          </p>

                          {/* Action buttons — shown when selected */}
                          <AnimatePresence>
                            {isSelected && (
                              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                                className="flex flex-wrap gap-2 mt-4 pt-4" style={{ borderTop: '1px solid #1a2840' }}>
                                {alert.status === 'OPEN' && (
                                  <button onClick={e => { e.stopPropagation(); updateStatus(alert.id, 'INVESTIGATING'); }}
                                    disabled={actionLoading === alert.id + 'INVESTIGATING'}
                                    style={{ background: 'rgba(59,130,246,0.2)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.35)', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                                     Begin Investigation
                                  </button>
                                )}
                                {(alert.status === 'OPEN' || alert.status === 'INVESTIGATING') && (
                                  <>
                                    <button onClick={e => { e.stopPropagation(); updateStatus(alert.id, 'RESOLVED'); }}
                                      disabled={actionLoading === alert.id + 'RESOLVED'}
                                      style={{ background: 'rgba(34,211,165,0.15)', color: '#22d3a5', border: '1px solid rgba(34,211,165,0.3)', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                                       Mark Resolved
                                    </button>
                                    <button onClick={e => { e.stopPropagation(); updateStatus(alert.id, 'FALSE_POSITIVE'); }}
                                      disabled={actionLoading === alert.id + 'FALSE_POSITIVE'}
                                      style={{ background: 'rgba(148,163,184,0.1)', color: '#64748b', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                                      False Positive
                                    </button>
                                  </>
                                )}
                                {profile && !profile.isFrozen && (
                                  <button onClick={e => { e.stopPropagation(); toggleFreeze(alert.userId, true); }}
                                    disabled={actionLoading === 'freeze' + alert.userId}
                                    style={{ background: 'rgba(239,68,68,0.2)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8, boxShadow: '0 0 12px rgba(239,68,68,0.2)' }}>
                                     Freeze Account
                                  </button>
                                )}
                                {profile?.isFrozen && (
                                  <button onClick={e => { e.stopPropagation(); toggleFreeze(alert.userId, false); }}
                                    disabled={actionLoading === 'freeze' + alert.userId}
                                    style={{ background: 'rgba(148,163,184,0.1)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.25)', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                                     Lift Restriction
                                  </button>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>

                      {/* Score pill */}
                      <div style={{ textAlign: 'center', flexShrink: 0 }}>
                        <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'monospace', color: alert.scoreDelta >= 50 ? '#ef4444' : alert.scoreDelta >= 25 ? '#f97316' : '#fcd535' }}>
                          +{alert.scoreDelta}
                        </div>
                        <div style={{ fontSize: 10, color: '#334155', letterSpacing: 1 }}>IMPACT</div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>

        {/* ── Right Panel: Risk Profile ── */}
        <div style={{ width: 280, borderLeft: '1px solid #1a2840', background: '#09111d', padding: '20px 18px', flexShrink: 0, overflowY: 'auto' }}>
          <h3 style={{ fontSize: 11, fontWeight: 700, color: '#475569', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 16 }}>
            Risk Profile
          </h3>

          {!selectedAlert && !profileLoading && (
            <div style={{ color: '#334155', fontSize: 12, fontFamily: 'monospace', textAlign: 'center', marginTop: 40, lineHeight: 1.8 }}>
              Click any alert<br />to inspect the<br />user's risk profile
            </div>
          )}

          {profileLoading && (
            <div style={{ color: '#f97316', fontSize: 12, fontFamily: 'monospace', textAlign: 'center', marginTop: 40 }} className="animate-pulse">
              SCANNING...
            </div>
          )}

          {profile && !profileLoading && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
              {/* User ID */}
              <div style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: 10, color: '#475569', letterSpacing: 2, marginBottom: 4 }}>TARGET ENTITY</div>
                <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'monospace', color: '#818cf8' }}>USER-{profile.userId}</div>
                <div style={{ marginTop: 8 }}>
                  <span style={{
                    fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase',
                    padding: '4px 12px', borderRadius: 99, border: '1px solid',
                    color: RISK_COLORS[profile.riskLevel] || '#94a3b8',
                    borderColor: (RISK_COLORS[profile.riskLevel] || '#94a3b8') + '55',
                    background: (RISK_COLORS[profile.riskLevel] || '#94a3b8') + '15',
                    boxShadow: profile.riskLevel === 'CRITICAL' ? `0 0 12px ${RISK_COLORS.CRITICAL}44` : 'none',
                  }}>
                    {profile.riskLevel}
                  </span>
                </div>
              </div>

              {/* Threat Score bar */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span style={{ fontSize: 11, color: '#475569' }}>Threat Score</span>
                  <span style={{ fontSize: 13, fontWeight: 800, fontFamily: 'monospace', color: '#ef4444' }}>{profile.riskScore?.toFixed(1)}</span>
                </div>
                <div style={{ height: 6, background: '#1a2840', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.min(profile.riskScore || 0, 100)}%`, background: 'linear-gradient(90deg, #22d3a5, #fcd535, #ef4444)', borderRadius: 99, transition: 'width 0.5s' }} />
                </div>
              </div>

              {/* Stats */}
              {[
                { label: 'Total Alerts', value: profile.totalAlerts ?? '—' },
                { label: 'Lifetime Volume', value: profile.lifetimeVolume != null ? `$${parseFloat(profile.lifetimeVolume).toFixed(2)}` : '—' },
                { label: 'Account Status', value: profile.isFrozen ? ' FROZEN' : ' ACTIVE', color: profile.isFrozen ? '#ef4444' : '#22d3a5' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #1a2840' }}>
                  <span style={{ fontSize: 12, color: '#475569' }}>{row.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'monospace', color: row.color || '#94a3b8' }}>{row.value}</span>
                </div>
              ))}

              {/* Freeze/Unfreeze button */}
              <div className="pt-2">
                {profile.isFrozen ? (
                  <button onClick={() => toggleFreeze(profile.userId, false)}
                    disabled={actionLoading === 'freeze' + profile.userId}
                    style={{ width: '100%', background: '#1a2840', border: '1px solid #334155', color: '#94a3b8', borderRadius: 10, padding: '10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                     Lift Restriction
                  </button>
                ) : (
                  <button onClick={() => toggleFreeze(profile.userId, true)}
                    disabled={actionLoading === 'freeze' + profile.userId}
                    style={{ width: '100%', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#ef4444', borderRadius: 10, padding: '10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.8, boxShadow: '0 0 16px rgba(239,68,68,0.2)' }}>
                     Emergency Freeze
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
