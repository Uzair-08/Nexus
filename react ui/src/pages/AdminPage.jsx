import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';

// ── Design tokens ─────────────────────────────────────────────────────────
const Y = '#fcd535';
const BG = '#090c12';
const CARD = { background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12 };
const INPUT = {
  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 8, padding: '8px 12px', color: '#e2e8f0', fontSize: 13, outline: 'none', width: '100%',
};
const MUTED = '#4a5568';

function Badge({ children, color = Y }) {
  return (
    <span style={{ background: `${color}16`, color, border: `1px solid ${color}30`, borderRadius: 4, padding: '2px 8px', fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}>
      {children}
    </span>
  );
}

function Row({ label, value, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
      <span style={{ fontSize: 12, color: MUTED }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: color || Y }}>{value}</span>
    </div>
  );
}

function SearchBar({ value, onChange, placeholder }) {
  return (
    <div style={{ position: 'relative' }}>
      <svg style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: MUTED }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ ...INPUT, paddingLeft: 30 }} />
    </div>
  );
}

function ActionBtn({ onClick, label, variant = 'primary' }) {
  const styles = {
    primary:   { background: `${Y}15`, border: `1px solid ${Y}35`, color: Y },
    danger:    { background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#ef4444' },
    success:   { background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: '#22c55e' },
    ghost:     { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: MUTED },
  };
  const s = styles[variant] || styles.primary;
  return (
    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={onClick}
      style={{ ...s, borderRadius: 8, padding: '8px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer', letterSpacing: 0.5 }}>
      {label}
    </motion.button>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'disputes', label: 'Disputes', badge: true },
  { id: 'kyc',      label: 'KYC',      badge: true },
  { id: 'wallets',  label: 'Wallets' },
  { id: 'users',    label: 'Users' },
];

// ════════════════════════════════════════════════════════════════════════════
export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [disputeCount, setDisputeCount] = useState(0);
  const [kycCount, setKycCount] = useState(0);

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto' }}>
      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 2, marginBottom: 24, borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 0 }}>
        {TABS.map(tab => {
          const cnt = tab.id === 'disputes' ? disputeCount : tab.id === 'kyc' ? kycCount : 0;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: activeTab === tab.id ? 700 : 400,
              color: activeTab === tab.id ? Y : MUTED,
              borderBottom: activeTab === tab.id ? `2px solid ${Y}` : '2px solid transparent',
              marginBottom: -1, transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6,
            }}>
              {tab.label}
              {tab.badge && cnt > 0 && (
                <span style={{ background: Y, color: BG, borderRadius: 99, padding: '1px 6px', fontSize: 10, fontWeight: 800 }}>{cnt}</span>
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          {activeTab === 'overview' && <OverviewTab />}
          {activeTab === 'disputes' && <DisputesTab onCount={setDisputeCount} />}
          {activeTab === 'kyc'      && <KycTab onCount={setKycCount} />}
          {activeTab === 'wallets'  && <WalletsTab />}
          {activeTab === 'users'    && <UsersTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Section header ────────────────────────────────────────────────────────
function SectionHeader({ title, subtitle, right }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
      <div>
        <h3 style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>{title}</h3>
        {subtitle && <p style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

// ════ OVERVIEW ═══════════════════════════════════════════════════════════════
function OverviewTab() {
  const [metrics, setMetrics] = useState({});
  const [liquidity, setLiquidity] = useState({});
  const [revenue, setRevenue] = useState({});
  const [reconcileResult, setReconcileResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const [m, l, r] = await Promise.all([
        api.getMetricsUsers().catch(() => ({})),
        api.getLiquidity().catch(() => ({})),
        api.getRevenue().catch(() => ({})),
      ]);
      setMetrics(m); setLiquidity(l); setRevenue(r);
    } finally { setLoading(false); }
  }

  async function handleReconcile() {
    try {
      const res = await api.request('POST', '/api/ledger/admin/reconcile');
      setReconcileResult(typeof res === 'string' ? res : JSON.stringify(res));
      toast.success('Reconciliation complete');
    } catch (e) { toast.error(e.message); }
  }

  if (loading) return <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>Loading...</div>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
      {/* Metrics */}
      <div style={{ ...CARD, padding: 20 }}>
        <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>Platform Metrics</p>
        <Row label="Total Users" value={metrics.totalRegisteredUsers ?? '—'} />
      </div>

      {/* Liquidity */}
      <div style={{ ...CARD, padding: 20 }}>
        <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>Liquidity Pool</p>
        <div style={{ maxHeight: 200, overflowY: 'auto' }}>
          {Object.entries(liquidity).map(([k, v]) => <Row key={k} label={k} value={api.fmt(v)} />)}
          {!Object.keys(liquidity).length && <p style={{ color: MUTED, fontSize: 12, textAlign: 'center', padding: 16 }}>No data</p>}
        </div>
      </div>

      {/* Revenue */}
      <div style={{ ...CARD, padding: 20 }}>
        <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>System Revenue <span style={{ color: MUTED, fontWeight: 400 }}>(0.1% commission)</span></p>
        <div style={{ maxHeight: 200, overflowY: 'auto' }}>
          {Object.entries(revenue).map(([k, v]) => <Row key={k} label={k} value={api.fmt(v)} color="#22c55e" />)}
          {!Object.keys(revenue).length && <p style={{ color: MUTED, fontSize: 12, textAlign: 'center', padding: 16 }}>No revenue yet</p>}
        </div>
      </div>

      {/* Reconciliation */}
      <div style={{ ...CARD, padding: 20 }}>
        <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 }}>Ledger Reconciliation</p>
        <p style={{ fontSize: 12, color: MUTED, marginBottom: 16 }}>Audit all wallet balances against ledger entries to detect discrepancies.</p>
        <ActionBtn onClick={handleReconcile} label="Run Audit" />
        {reconcileResult && (
          <div style={{ marginTop: 12, padding: 12, background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 8, color: '#22c55e', fontSize: 12, fontFamily: 'monospace' }}>
            {reconcileResult}
          </div>
        )}
      </div>
    </div>
  );
}

// ════ DISPUTES ═══════════════════════════════════════════════════════════════
const ARBITRATION_ACTIONS = [
  { value: 'RELEASE_TO_BUYER', label: 'Release to Buyer',  color: '#22c55e' },
  { value: 'REFUND_TO_SELLER', label: 'Refund to Seller',  color: Y },
  { value: 'SPLIT',            label: 'Split 50 / 50',     color: '#818cf8' },
];

function DisputesTab({ onCount }) {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [actions, setActions] = useState({});
  const [notes, setNotes] = useState({});
  const [submitting, setSubmitting] = useState(null);
  const [search, setSearch] = useState('');
  const [currFilter, setCurrFilter] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getDisputedEscrows();
      setDisputes(data || []);
      onCount((data || []).length);
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function settle(escrow) {
    const act = actions[escrow.id];
    const note = notes[escrow.id]?.trim();
    if (!act) { toast.error('Select a resolution'); return; }
    if (!note) { toast.error('Resolution note is required'); return; }
    setSubmitting(escrow.id);
    try {
      await api.arbitrateEscrow(escrow.id, note, act);
      toast.success(`Dispute #${escrow.id} resolved`);
      setDisputes(d => d.filter(x => x.id !== escrow.id));
      onCount(p => Math.max(0, p - 1));
      setExpanded(null);
    } catch (e) { toast.error(e.message); }
    finally { setSubmitting(null); }
  }

  const currencies = [...new Set(disputes.flatMap(d => [d.sellCurrency, d.buyCurrency].filter(Boolean)))];

  const filtered = disputes.filter(d => {
    const s = search.toLowerCase();
    const matchS = !s || String(d.id).includes(s) || String(d.tradeId).includes(s) || String(d.sellerId).includes(s) || String(d.buyerId).includes(s) || d.disputeReason?.toLowerCase().includes(s);
    const matchC = !currFilter || d.sellCurrency === currFilter || d.buyCurrency === currFilter;
    return matchS && matchC;
  });

  return (
    <div>
      <SectionHeader
        title="Open Disputes"
        subtitle="All escrows currently in disputed state"
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: filtered.length > 0 ? Y : MUTED }}>{filtered.length} dispute{filtered.length !== 1 ? 's' : ''}</span>
            <ActionBtn onClick={load} label="Refresh" variant="ghost" />
          </div>
        }
      />

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 260px', minWidth: 180 }}>
          <SearchBar value={search} onChange={setSearch} placeholder="Filter by escrow ID, trade ID, seller/buyer ID, reason..." />
        </div>
        <select value={currFilter} onChange={e => setCurrFilter(e.target.value)} style={{ ...INPUT, width: 'auto', minWidth: 100 }}>
          <option value="">All Currencies</option>
          {currencies.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        {(search || currFilter) && (
          <button onClick={() => { setSearch(''); setCurrFilter(''); }} style={{ ...INPUT, width: 'auto', padding: '8px 12px', color: MUTED, cursor: 'pointer' }}>Clear</button>
        )}
      </div>

      {loading
        ? <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>Loading disputes...</div>
        : filtered.length === 0
        ? <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>{search || currFilter ? 'No disputes match filter' : 'No open disputes'}</div>
        : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filtered.map(d => (
              <DisputeRow key={d.id} escrow={d}
                expanded={expanded === d.id}
                onToggle={() => setExpanded(e => e === d.id ? null : d.id)}
                action={actions[d.id]} onAction={a => setActions(p => ({ ...p, [d.id]: a }))}
                note={notes[d.id] || ''} onNote={n => setNotes(p => ({ ...p, [d.id]: n }))}
                onSettle={() => settle(d)} submitting={submitting === d.id}
              />
            ))}
          </div>
        )}
    </div>
  );
}

function DisputeRow({ escrow, expanded, onToggle, action, onAction, note, onNote, onSettle, submitting }) {
  return (
    <div style={{ ...CARD, borderLeft: `2px solid rgba(252,213,53,0.4)`, overflow: 'hidden' }}>
      <button onClick={onToggle} style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '14px 18px', textAlign: 'left' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
              <Badge>Escrow #{escrow.id}</Badge>
              <Badge color="#ef4444">Disputed</Badge>
              <span style={{ fontSize: 11, color: MUTED, fontFamily: 'monospace' }}>Trade #{escrow.tradeId}</span>
              <span style={{ fontSize: 11, color: MUTED }}>{api.fmtDate(escrow.createdAt)}</span>
            </div>
            <div style={{ fontSize: 13, color: '#94a3b8' }}>
              Seller <span style={{ color: '#e2e8f0', fontWeight: 600 }}>#{escrow.sellerId}</span>
              {' vs '}
              Buyer <span style={{ color: '#e2e8f0', fontWeight: 600 }}>#{escrow.buyerId}</span>
            </div>
            {escrow.disputeReason && (
              <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 4, fontStyle: 'italic' }}>"{escrow.disputeReason}"</p>
            )}
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontWeight: 800, color: '#e2e8f0', fontSize: 15 }}>
              {api.fmt(escrow.sellerAmount)} <span style={{ color: MUTED, fontSize: 11 }}>{escrow.sellCurrency}</span>
            </div>
            <div style={{ color: MUTED, fontSize: 12 }}>→ {api.fmt(escrow.buyerAmount)} {escrow.buyCurrency}</div>
            <div style={{ fontSize: 11, color: MUTED, marginTop: 6 }}>{expanded ? 'Collapse' : 'Arbitrate'}</div>
          </div>
        </div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div style={{ padding: '0 18px 18px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              {escrow.paymentDetails && (
                <div style={{ marginTop: 14, padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)' }}>
                  <p style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>Payment Details</p>
                  <p style={{ fontSize: 13, color: '#94a3b8' }}>{escrow.paymentDetails}</p>
                </div>
              )}

              <p style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginTop: 16, marginBottom: 10 }}>Resolution</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
                {ARBITRATION_ACTIONS.map(opt => (
                  <button key={opt.value} onClick={() => onAction(opt.value)} style={{
                    padding: '9px 8px', borderRadius: 8, border: `1px solid ${action === opt.value ? opt.color + '50' : 'rgba(255,255,255,0.07)'}`,
                    background: action === opt.value ? `${opt.color}12` : 'transparent',
                    color: action === opt.value ? opt.color : MUTED,
                    fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s',
                  }}>{opt.label}</button>
                ))}
              </div>

              <p style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginTop: 14, marginBottom: 6 }}>Resolution Note (required)</p>
              <textarea rows={3} value={note} onChange={e => onNote(e.target.value)}
                placeholder="State your arbitration decision clearly. This is a permanent record."
                style={{ ...INPUT, resize: 'none', lineHeight: 1.6 }} />

              <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }} onClick={onSettle}
                disabled={submitting || !action}
                style={{
                  marginTop: 12, width: '100%', padding: '11px', borderRadius: 8, border: 'none', cursor: submitting || !action ? 'not-allowed' : 'pointer',
                  background: !action ? 'rgba(255,255,255,0.04)' : `${Y}18`, color: !action ? MUTED : Y,
                  fontWeight: 800, fontSize: 13, opacity: submitting ? 0.6 : 1,
                  border: !action ? '1px solid rgba(255,255,255,0.06)' : `1px solid ${Y}35`,
                }}>
                {submitting ? 'Submitting...' : 'Submit Arbitration'}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ════ KYC ════════════════════════════════════════════════════════════════════
function KycTab({ onCount }) {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('Document is unclear or expired');
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api.getPendingKyc(); setPending(d || []); onCount((d || []).length); }
    catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function approve(id) {
    try { await api.approveKyc(id); toast.success('KYC approved'); setPending(p => p.filter(u => u.id !== id)); onCount(c => Math.max(0, c - 1)); }
    catch (e) { toast.error(e.message); }
  }

  async function reject() {
    try { await api.rejectKyc(rejectTarget, rejectReason); toast.success('KYC rejected'); setPending(p => p.filter(u => u.id !== rejectTarget)); onCount(c => Math.max(0, c - 1)); setRejectTarget(null); }
    catch (e) { toast.error(e.message); }
  }

  const filtered = pending.filter(u => {
    const s = search.toLowerCase();
    return !s || u.fullName?.toLowerCase().includes(s) || u.email?.toLowerCase().includes(s) || String(u.id).includes(s);
  });

  return (
    <div>
      <SectionHeader title="KYC Applications" subtitle="Pending identity verification documents"
        right={<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ fontSize: 11, color: MUTED }}>{filtered.length} pending</span><ActionBtn onClick={load} label="Refresh" variant="ghost" /></div>}
      />
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1 }}><SearchBar value={search} onChange={setSearch} placeholder="Search by name, email, or user ID..." /></div>
      </div>

      {/* Reject modal */}
      <AnimatePresence>
        {rejectTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <motion.div initial={{ scale: 0.94 }} animate={{ scale: 1 }}
              style={{ background: '#0d1117', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 12, padding: 28, width: 400 }}>
              <h3 style={{ color: '#e2e8f0', fontWeight: 700, fontSize: 15, marginBottom: 16 }}>Reject KYC — User #{rejectTarget}</h3>
              <textarea rows={3} value={rejectReason} onChange={e => setRejectReason(e.target.value)} style={{ ...INPUT, resize: 'none', marginBottom: 16 }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setRejectTarget(null)} style={{ flex: 1, padding: 10, borderRadius: 8, border: '1px solid rgba(255,255,255,0.08)', background: 'transparent', color: MUTED, cursor: 'pointer', fontSize: 13 }}>Cancel</button>
                <button onClick={reject} style={{ flex: 1, padding: 10, borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>Confirm Rejection</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading
        ? <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>Loading...</div>
        : filtered.length === 0
        ? <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>No pending KYC applications</div>
        : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px,1fr))', gap: 14 }}>
            {filtered.map(u => (
              <div key={u.id} style={{ ...CARD, padding: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: '#e2e8f0', fontSize: 14 }}>{u.fullName}</div>
                    <div style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>{u.email}</div>
                    <div style={{ marginTop: 6 }}><Badge>ID #{u.id}</Badge></div>
                  </div>
                  <Badge color={Y}>Pending</Badge>
                </div>
                {u.kycDocumentPath
                  ? <a href={`http://localhost:8080/api/files/kyc/${u.kycDocumentPath.split(/[\\/]/).pop()}`} target="_blank" rel="noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: Y, textDecoration: 'none', padding: '5px 10px', borderRadius: 6, border: `1px solid ${Y}30`, background: `${Y}0a`, marginBottom: 12 }}>
                      View Document
                    </a>
                  : <div style={{ color: MUTED, fontSize: 12, fontStyle: 'italic', marginBottom: 12 }}>No document uploaded</div>
                }
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => approve(u.id)} style={{ flex: 1, padding: 8, borderRadius: 8, border: '1px solid rgba(34,197,94,0.3)', background: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Approve</button>
                  <button onClick={() => { setRejectTarget(u.id); setRejectReason('Document is unclear or expired'); }} style={{ flex: 1, padding: 8, borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
    </div>
  );
}

// ════ WALLETS ════════════════════════════════════════════════════════════════
function WalletsTab() {
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchUser, setSearchUser] = useState('');
  const [searchWallet, setSearchWallet] = useState('');
  const [currFilter, setCurrFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [hideSystem, setHideSystem] = useState(true);
  const [freezing, setFreezing] = useState(null);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api.getAllWallets(); setWallets(d || []); }
    catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function toggleFreeze(id) {
    setFreezing(id);
    try { await api.toggleFreezeWallet(id); toast.success(`Wallet #${id} toggled`); await load(); }
    catch (e) { toast.error(e.message); }
    finally { setFreezing(null); }
  }

  const filtered = wallets.filter(w => {
    if (hideSystem && w.systemWallet) return false;
    if (searchUser && !String(w.userId).includes(searchUser)) return false;
    if (searchWallet && !String(w.id).includes(searchWallet)) return false;
    if (currFilter && w.currency !== currFilter) return false;
    if (statusFilter === 'active' && !w.active) return false;
    if (statusFilter === 'frozen' && w.active) return false;
    return true;
  });

  const currencies = [...new Set(wallets.map(w => w.currency))].sort();

  return (
    <div>
      <SectionHeader title="Platform Wallets" subtitle="All user wallets — view and manage freeze status"
        right={<div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ fontSize: 11, color: MUTED }}>{filtered.length} wallets</span><ActionBtn onClick={load} label="Refresh" variant="ghost" /></div>}
      />

      {/* Filter bar */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ minWidth: 140 }}>
          <label style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>User ID</label>
          <SearchBar value={searchUser} onChange={setSearchUser} placeholder="User ID..." />
        </div>
        <div style={{ minWidth: 140 }}>
          <label style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Wallet ID</label>
          <SearchBar value={searchWallet} onChange={setSearchWallet} placeholder="Wallet ID..." />
        </div>
        <div>
          <label style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Currency</label>
          <select value={currFilter} onChange={e => setCurrFilter(e.target.value)} style={{ ...INPUT, width: 'auto', minWidth: 90 }}>
            <option value="">All</option>
            {currencies.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10, color: MUTED, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Status</label>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ ...INPUT, width: 'auto', minWidth: 90 }}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="frozen">Frozen</option>
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 2 }}>
          <input type="checkbox" id="hs" checked={hideSystem} onChange={e => setHideSystem(e.target.checked)} style={{ accentColor: Y, cursor: 'pointer' }} />
          <label htmlFor="hs" style={{ fontSize: 12, color: MUTED, cursor: 'pointer' }}>Hide system wallets</label>
        </div>
      </div>

      {loading
        ? <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>Loading wallets...</div>
        : filtered.length === 0
        ? <div style={{ color: MUTED, padding: 40, textAlign: 'center', fontSize: 13 }}>No wallets match your filters</div>
        : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  {['Wallet ID', 'User ID', 'Currency', 'Balance', 'Status', 'System', 'Action'].map(h => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: h === 'Balance' ? 'right' : 'left', color: MUTED, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(w => (
                  <tr key={w.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '10px 12px', color: Y, fontFamily: 'monospace', fontWeight: 700 }}>#{w.id}</td>
                    <td style={{ padding: '10px 12px', color: '#94a3b8' }}>#{w.userId}</td>
                    <td style={{ padding: '10px 12px' }}><Badge>{w.currency}</Badge></td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#e2e8f0', fontWeight: 700 }}>{api.fmt(w.availableBalance)}</td>
                    <td style={{ padding: '10px 12px' }}><Badge color={w.active ? '#22c55e' : '#ef4444'}>{w.active ? 'Active' : 'Frozen'}</Badge></td>
                    <td style={{ padding: '10px 12px' }}>{w.systemWallet ? <Badge color={Y}>System</Badge> : <span style={{ color: MUTED }}>—</span>}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <button onClick={() => toggleFreeze(w.id)} disabled={freezing === w.id}
                        style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${w.active ? 'rgba(239,68,68,0.25)' : 'rgba(34,197,94,0.25)'}`, background: w.active ? 'rgba(239,68,68,0.08)' : 'rgba(34,197,94,0.08)', color: w.active ? '#ef4444' : '#22c55e', fontSize: 11, fontWeight: 700, cursor: 'pointer', opacity: freezing === w.id ? 0.5 : 1 }}>
                        {freezing === w.id ? '...' : w.active ? 'Freeze' : 'Unfreeze'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}

// ════ USERS ════════════════════════════════════════════════════════════════
function UsersTab() {
  const [promoteId, setPromoteId] = useState('');
  const [freezeId, setFreezeId] = useState('');
  const [profileId, setProfileId] = useState('');
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const toast = useToast();

  async function promote() {
    if (!promoteId) { toast.error('Enter a user ID'); return; }
    try { await api.promoteUser(promoteId); toast.success(`User #${promoteId} promoted`); setPromoteId(''); }
    catch (e) { toast.error(e.message); }
  }

  async function freezeAction(freeze) {
    if (!freezeId) { toast.error('Enter a user ID'); return; }
    try {
      freeze ? await api.freezeUser(freezeId) : await api.unfreezeUser(freezeId);
      toast.success(`User #${freezeId} ${freeze ? 'frozen' : 'unfrozen'}`);
    } catch (e) { toast.error(e.message); }
  }

  async function loadProfile() {
    if (!profileId) { toast.error('Enter a user ID'); return; }
    setProfileLoading(true); setProfile(null);
    try { setProfile(await api.getRiskProfile(profileId)); }
    catch (e) { toast.error('Not found: ' + e.message); }
    finally { setProfileLoading(false); }
  }

  const RISK_COLOR = { LOW: '#22c55e', MEDIUM: Y, HIGH: '#f97316', CRITICAL: '#ef4444' };

  return (
    <div>
      <SectionHeader title="User Management" subtitle="Administer user accounts and permissions" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px,1fr))', gap: 16 }}>
        {/* Promote */}
        <div style={{ ...CARD, padding: 20 }}>
          <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>Promote to Admin</p>
          <p style={{ fontSize: 12, color: MUTED, marginBottom: 12 }}>Grant admin privileges by user ID.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" value={promoteId} onChange={e => setPromoteId(e.target.value)} placeholder="User ID" style={{ ...INPUT, flex: 1 }} />
            <ActionBtn onClick={promote} label="Promote" />
          </div>
        </div>

        {/* Freeze/Unfreeze */}
        <div style={{ ...CARD, padding: 20 }}>
          <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>Account Freeze</p>
          <p style={{ fontSize: 12, color: MUTED, marginBottom: 12 }}>Block or restore all wallet operations for a user.</p>
          <div style={{ marginBottom: 10 }}>
            <input type="number" value={freezeId} onChange={e => setFreezeId(e.target.value)} placeholder="User ID" style={{ ...INPUT }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ActionBtn onClick={() => freezeAction(true)} label="Freeze" variant="danger" />
            <ActionBtn onClick={() => freezeAction(false)} label="Unfreeze" variant="success" />
          </div>
        </div>

        {/* Risk profile */}
        <div style={{ ...CARD, padding: 20 }}>
          <p style={{ fontSize: 10, fontWeight: 700, color: MUTED, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 14 }}>Risk Profile</p>
          <p style={{ fontSize: 12, color: MUTED, marginBottom: 12 }}>Inspect fraud risk score and account status.</p>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input type="number" value={profileId} onChange={e => setProfileId(e.target.value)} placeholder="User ID" style={{ ...INPUT, flex: 1 }} onKeyDown={e => e.key === 'Enter' && loadProfile()} />
            <ActionBtn onClick={loadProfile} label={profileLoading ? '...' : 'Scan'} />
          </div>
          {profile && (
            <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: 14, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <span style={{ color: MUTED, fontSize: 12 }}>User #{profile.userId}</span>
                <Badge color={RISK_COLOR[profile.riskLevel] || '#94a3b8'}>{profile.riskLevel}</Badge>
              </div>
              <Row label="Risk Score" value={profile.riskScore?.toFixed(1)} color="#ef4444" />
              <Row label="Total Alerts" value={profile.totalAlerts} />
              <Row label="Volume" value={profile.lifetimeVolume ? `$${api.fmt(profile.lifetimeVolume)}` : '—'} color="#818cf8" />
              <Row label="Account Status" value={profile.isFrozen ? 'Frozen' : 'Active'} color={profile.isFrozen ? '#ef4444' : '#22c55e'} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
