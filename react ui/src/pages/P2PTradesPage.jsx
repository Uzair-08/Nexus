import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import Modal, { InputGroup, useModal } from '../components/Modal';
import EmptyState from '../components/EmptyState';
import MarketDepth from '../components/MarketDepth';

const PAGE_SIZE = 10;

function StateBadge({ state }) {
  const s = state?.toLowerCase();
  if (s === 'completed' || s === 'settled') return <span className="badge-mint">{state}</span>;
  if (s === 'open') return <span className="badge-accent">{state}</span>;
  if (s === 'partially_filled') return (
    <span style={{
      background: 'rgba(251,146,60,0.15)',
      border: '1px solid rgba(251,146,60,0.35)',
      color: '#fb923c',
      borderRadius: '9999px',
      padding: '2px 10px',
      fontSize: '0.7rem',
      fontWeight: 700,
      letterSpacing: '0.05em',
      textTransform: 'uppercase',
    }}>Partial</span>
  );
  return <span className="badge-amber">{state}</span>;
}

function FillProgress({ sellAmount, remainingAmount, sellCurrency }) {
  const total = parseFloat(sellAmount) || 1;
  const remaining = parseFloat(remainingAmount) ?? total;
  const filled = total - remaining;
  const pct = Math.min(100, (filled / total) * 100);
  const isDone = remaining === 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[0.65rem] font-semibold" style={{ color: 'var(--text-muted)' }}>
        <span>Filled: {api.fmt(filled)} {sellCurrency}</span>
        <span>Remaining: {api.fmt(remaining)} {sellCurrency}</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: isDone ? 'linear-gradient(90deg,#00ffa3,#00c8ff)' : 'linear-gradient(90deg,#6366f1,#a855f7)' }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}

function FillHistoryList({ fills, sellCurrency, buyCurrency }) {
  if (!fills || fills.length === 0) return null;
  return (
    <div className="space-y-1.5 mt-1">
      <p className="text-[0.65rem] font-bold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Fill History</p>
      {fills.map(f => (
        <div key={f.id} className="flex justify-between items-center text-xs rounded-lg px-3 py-1.5"
          style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glass)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Buyer #{f.buyerId}</span>
          <span style={{ color: 'var(--text-main)' }}>{api.fmt(f.fillAmount)} {sellCurrency}</span>
          <span style={{ color: 'var(--text-muted)' }}>paid {api.fmt(f.buyAmountPaid)} {buyCurrency}</span>
        </div>
      ))}
    </div>
  );
}

function PaginationBar({ page, totalPages, onPage }) {
  return (
    <div className="flex items-center justify-center gap-2 pt-4">
      <button className="btn-ghost-glow text-xs px-3 py-1.5" disabled={page === 0} onClick={() => onPage(0)}>« First</button>
      <button className="btn-ghost-glow text-xs px-3 py-1.5" disabled={page === 0} onClick={() => onPage(page - 1)}>‹ Prev</button>
      <span className="px-4 py-1.5 rounded-xl text-xs font-semibold" style={{ background: 'var(--border-focus)', border: '1px solid var(--border-glass)', color: 'var(--text-accent)' }}>
        {page + 1} / {totalPages}
      </span>
      <button className="btn-ghost-glow text-xs px-3 py-1.5" disabled={page >= totalPages - 1} onClick={() => onPage(page + 1)}>Next ›</button>
      <button className="btn-ghost-glow text-xs px-3 py-1.5" disabled={page >= totalPages - 1} onClick={() => onPage(totalPages - 1)}>Last »</button>
    </div>
  );
}

export default function P2PTradesPage() {
  const [tab, setTab] = useState('open');
  const [trades, setTrades] = useState([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSell, setFilterSell] = useState('');
  const [filterBuy, setFilterBuy] = useState('');
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const createModal = useModal();
  const editModal = useModal();
  const fillModal = useModal();

  if (isAdmin) return <AdminP2PTradesView />;

  const [form, setForm] = useState({ sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: '', exchangeRate: '', expirationHours: '', paymentDetails: '' });
  const [editForm, setEditForm] = useState({ sellAmount: '', exchangeRate: '' });
  const [fillForm, setFillForm] = useState({ fillAmount: '' });
  const [oracleRates, setOracleRates] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (createModal.isOpen) {
      api.getOracleRates('USD').then(r => setOracleRates(r.rates || {})).catch(console.error);
    }
  }, [createModal.isOpen]);

  useEffect(() => { setPage(0); loadTrades(0, filterSell, filterBuy); }, [tab, filterSell, filterBuy]);

  const [escrows, setEscrows] = useState([]);

  async function loadTrades(pg = page, fs = filterSell, fb = filterBuy) {
    setLoading(true);
    try {
      if (tab === 'open') {
        const data = await api.getOpenTrades(pg, PAGE_SIZE, fs, fb, 'ESCROW');
        const filtered = data.content || [];
        setTrades(filtered);
        setTotalPages(data.totalPages || 0);
        setPage(pg);
      } else {
        const data = await api.getMyEscrows();
        setEscrows(data || []);
      }
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await api.createEscrowTrade(
        form.sellCurrency, form.buyCurrency, parseFloat(form.sellAmount), parseFloat(form.exchangeRate), 48, form.paymentDetails
      );
      toast.success('Escrow Trade Offer Created — your funds will be locked when a buyer accepts');
      createModal.close();
      setForm({ sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: '', exchangeRate: '', expirationHours: '', paymentDetails: '' });
      loadTrades(0);
    } catch (err) { toast.error(err.message); }
    finally { setIsSubmitting(false); }
  }

  async function handleDelete(tradeId) {
    if (!window.confirm("Are you sure you want to cancel and delete this trade offer?")) return;
    try {
      await api.deleteTrade(tradeId);
      toast.success('Trade cancelled and deleted successfully!');
      loadTrades(page);
    } catch (err) {
      toast.error(err.message || 'Failed to delete trade');
    }
  }

  async function handleEdit(e) {
    e.preventDefault();
    try {
      await api.updateTrade(editModal.modalData.id, parseFloat(editForm.sellAmount), parseFloat(editForm.exchangeRate));
      toast.success('Trade updated!');
      editModal.close();
      loadTrades();
    } catch (err) { toast.error(err.message); }
  }

  async function handlePartialFill(e) {
    e.preventDefault();
    const trade = fillModal.modalData;
    if (!trade) return;
    const remaining = parseFloat(trade.remainingAmount ?? trade.sellAmount);
    // For full-fill-only trades, always use the exact remaining amount
    const fillAmount = trade.allowPartialFill === false ? remaining : parseFloat(fillForm.fillAmount);
    if (isNaN(fillAmount) || fillAmount <= 0) {
      toast.error('Fill amount must be greater than 0');
      return;
    }
    const fivePercent = parseFloat(trade.sellAmount) * 0.05;
    const remainder = fillAmount % fivePercent;
    if (remainder > 0.00001 && (fivePercent - remainder) > 0.00001) {
      toast.error(`Fill amount must be a multiple of 5% of the total offer (${api.fmt(fivePercent)} ${trade.sellCurrency})`);
      return;
    }
    if (fillAmount > remaining) {
      toast.error(`Fill amount cannot exceed remaining amount of ${api.fmt(remaining)} ${trade.sellCurrency}`);
      return;
    }
    try {
      await api.partialAcceptTrade(trade.id, fillAmount);
      toast.success(`Successfully filled ${api.fmt(fillAmount)} ${trade.sellCurrency}!`);
      fillModal.close();
      setFillForm({ fillAmount: '' });
      loadTrades();
    } catch (err) { toast.error(err.message); }
  }

  async function handleMarkPaid(tradeId) {
    try { await api.markEscrowPaid(tradeId); toast.success('Marked as paid!'); loadTrades(); }
    catch (err) { toast.error(err.message); }
  }

  async function handleConfirmEscrow(tradeId) {
    try { await api.confirmEscrow(tradeId); toast.success('Escrow confirmed and funds released!'); loadTrades(); }
    catch (err) { toast.error(err.message); }
  }

  async function handleDispute(tradeId) {
    const reason = prompt("Enter dispute reason:");
    if (!reason) return;
    try { await api.disputeEscrow(tradeId, reason, "User reported issue"); toast.success('Dispute raised!'); loadTrades(); }
    catch (err) { toast.error(err.message); }
  }

  function openFillModal(trade) {
    const remaining = parseFloat(trade.remainingAmount ?? trade.sellAmount);
    const maxPct = Math.round((remaining / parseFloat(trade.sellAmount)) * 100);
    setFillForm({ 
      fillAmount: api.fmt(remaining).replace(/,/g, ''),
      fillPct: maxPct 
    });
    fillModal.open(trade);
  }

  const cardVariants = {
    hidden: { opacity: 0, y: 24, scale: 0.96 },
    show:   { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 280, damping: 26 } },
  };

  const fillTrade = fillModal.modalData;
  const fillRemaining = fillTrade ? parseFloat(fillTrade.remainingAmount ?? fillTrade.sellAmount) : 0;
  const effectiveFillAmt = fillRemaining;
  const fillPreviewPay = fillTrade && !isNaN(effectiveFillAmt) && effectiveFillAmt > 0
    ? (effectiveFillAmt * parseFloat(fillTrade.exchangeRate)).toFixed(8)
    : null;

  return (
    <div className="space-y-5">

      {/* ── Top bar: tabs + new trade button ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div
          className="flex gap-1 p-1 rounded-xl"
          style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)' }}
        >
          {[['open', 'Market Offers'], ['my_escrows', 'My Escrows']].map(([val, label]) => (
            <button
              key={val}
              onClick={() => setTab(val)}
              className="relative px-5 py-2 rounded-lg text-sm transition-all duration-200"
              style={{
                color: tab === val ? '#0c1117' : '#94a3b8',
                background: tab === val ? '#fcd535' : 'transparent',
                fontWeight: tab === val ? 600 : 400,
                border: tab === val ? '1px solid transparent' : '1px solid #1e2a3a',
                letterSpacing: '0.01em',
              }}
              onMouseEnter={e => { if (tab !== val) e.currentTarget.style.color = '#f1f5f9'; }}
              onMouseLeave={e => { if (tab !== val) e.currentTarget.style.color = '#94a3b8'; }}
            >
              {label}
            </button>
          ))}
        </div>

        <motion.button
          whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
          className="btn-glow flex items-center gap-2"
          onClick={() => createModal.open()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          New P2P Offer
        </motion.button>
      </div>

      {/* ── Filter bar ── */}
      <div
        className="flex items-center gap-3 flex-wrap px-4 py-3 rounded-2xl"
        style={{
          background: 'var(--bg-glass)',
          border: '1px solid var(--border-glass)',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* Currency pair filter (marketplace only) */}
        {tab === 'open' && (
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="relative">
              <svg
                className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2.2"
              >
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
              </svg>
              <select
                value={filterSell}
                onChange={e => setFilterSell(e.target.value)}
                className="select-glow text-sm py-2"
                style={{ paddingLeft: '1.8rem', minWidth: '110px' }}
              >
                <option value="">Sell: Any</option>
                {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="flex items-center gap-1" style={{ color: 'var(--text-accent)' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </div>

            <div className="relative">
              <svg
                className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2.2"
              >
                <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
              </svg>
              <select
                value={filterBuy}
                onChange={e => setFilterBuy(e.target.value)}
                className="select-glow text-sm py-2"
                style={{ paddingLeft: '1.8rem', minWidth: '110px' }}
              >
                <option value="">Buy: Any</option>
                {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {(filterSell || filterBuy) && (
              <button
                onClick={() => { setFilterSell(''); setFilterBuy(''); }}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-colors"
                style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}
              >
                Clear
              </button>
            )}

            <div style={{ width: '1px', height: '24px', background: 'var(--border-focus)', margin: '0 2px' }} />
          </div>
        )}

        {/* Search */}
        <div className="flex items-center gap-2 flex-1 justify-end">
          <div className="relative" style={{ flex: tab === 'open' ? '0 0 auto' : '1 1 auto' }}>
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2.2" strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
            <input
              type="text"
              placeholder="Search Trade ID…"
              className="modal-input-glow text-sm py-2 w-full"
              style={{ paddingLeft: '2.2rem', minWidth: '180px' }}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          {search && (
            <button
              className="absolute right-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
              onClick={() => setSearch('')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          )}
        </div>
      </div>

        {/* Active filters summary */}
        {tab === 'open' && (filterSell || filterBuy) && (
          <div className="flex items-center gap-1.5 ml-1">
            {filterSell && (
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full"
                style={{ background: 'var(--border-focus)', color: 'var(--text-accent)', border: '1px solid var(--border-glass)' }}
              >
                Sell: {filterSell}
              </span>
            )}
            {filterBuy && (
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full"
                style={{ background: 'rgba(0,255,163,0.08)', color: '#00ffa3', border: '1px solid rgba(0,255,163,0.2)' }}
              >
                Buy: {filterBuy}
              </span>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="page-loader"><div className="spinner" /></div>
      ) : (
        <div className="flex flex-col xl:flex-row gap-6 items-start">
          {/* Order Book Side Panel */}
          {tab === 'open' && (
            <div className="w-full xl:w-80 flex-shrink-0 sticky top-24 hidden lg:block">
              <h3 className="text-sm font-bold text-main mb-3">Order Book</h3>
              <MarketDepth trades={trades} buyCurrency={filterBuy} sellCurrency={filterSell} />
            </div>
          )}
          
          <div className="flex-1 w-full min-w-0">
            <AnimatePresence mode="wait">
            {tab === 'open' ? (
              trades.filter(t => search ? t.id.toString().includes(search) : true).length ? (
              <motion.div
                key={tab}
                className="flex flex-col gap-3"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0 }}
              >
                {trades.filter(t => search ? t.id.toString().includes(search) : true).map((t) => {
                  const isMine = user && t.sellerId === user.id;
                  const state = t.state?.toLowerCase();
                  const isCompleted = state === 'completed' || state === 'settled';
                  const isPartial = state === 'partially_filled';
                  const isOpen = state === 'open';

                  const borderColor = isCompleted
                    ? 'rgba(0,255,163,0.25)'
                    : isPartial
                    ? 'rgba(251,146,60,0.25)'
                    : isOpen
                    ? 'var(--border-focus)'
                    : 'rgba(251,191,36,0.2)';

                  const remaining = parseFloat(t.remainingAmount ?? t.sellAmount);
                  const totalSell = parseFloat(t.sellAmount) || 1;
                  const fillPct = Math.round(((totalSell - remaining) / totalSell) * 100);

                  return (
                    <motion.div
                      key={t.id}
                      variants={cardVariants}
                      whileHover={{ x: 4 }}
                      className="rounded-xl flex flex-col md:flex-row items-stretch overflow-hidden group"
                      style={{
                        background: 'var(--bg-glass)',
                        backdropFilter: 'blur(16px)',
                        border: `1px solid var(--border-glass)`,
                        transition: 'background 0.2s ease, border 0.2s ease',
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'var(--bg-hover)';
                        e.currentTarget.style.borderColor = borderColor;
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'var(--bg-glass)';
                        e.currentTarget.style.borderColor = 'var(--border-glass)';
                      }}
                    >
                      <div className="w-[3px]" style={{
                        background: '#334155',
                      }} />

                      <div className="flex-1 p-4 flex flex-col md:flex-row items-center gap-6">
                        {/* Left: User & Basic Info */}
                        <div className="w-full md:w-1/4 flex flex-col gap-1.5">
                          <div className="flex items-center gap-2">
                            <div 
                              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
                              style={{ background: 'var(--color-accent)', color: '#1e2329' }}
                            >
                              U{t.sellerId}
                            </div>
                            <span className="font-bold text-main">User #{t.sellerId}</span>
                          </div>
                          <span className="text-xs text-muted">Trade #{t.id}</span>
                          <div className="mt-1">
                            <StateBadge state={t.state} />
                          </div>
                        </div>

                        {/* Middle: Price & Limits */}
                        <div className="w-full md:w-2/4 flex flex-col gap-2 md:border-l md:border-r border-dashed px-0 md:px-6 py-2 md:py-0" style={{ borderColor: 'var(--border-glass)' }}>
                          <div className="flex items-end gap-2 mb-1">
                            <span className="text-2xl font-extrabold font-mono leading-none" style={{ color: '#0ecb81' }}>
                              {t.exchangeRate}
                            </span>
                            <span className="text-sm font-bold text-muted mb-0.5">{t.buyCurrency}</span>
                            <span className="text-sm font-bold text-muted mx-2 mb-0.5">/</span>
                            <span className="text-sm font-bold text-muted mb-0.5">{t.sellCurrency}</span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-muted">Available</span>
                            <span className="font-mono font-bold text-main">{api.fmt(remaining)} {t.sellCurrency}</span>
                          </div>
                          {t.paymentDetails && (
                            <div className="mt-2 text-[0.65rem] p-2 rounded-md font-medium" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: 'var(--text-muted)' }}>
                              <span style={{ color: 'var(--text-accent)' }}>Payment Method:</span> {t.paymentDetails.length > 50 ? t.paymentDetails.substring(0, 50) + '...' : t.paymentDetails}
                            </div>
                          )}
                        </div>

                        {/* Right: Actions */}
                        <div className="w-full md:w-1/4 flex flex-col items-end justify-center gap-2">
                          <span className="text-[0.65rem] font-bold text-muted uppercase tracking-widest text-right w-full mb-1">Action</span>
                          {(isOpen || isPartial) ? (
                            isMine ? (
                              <div className="flex flex-col gap-2 w-full">
                                <motion.button
                                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  className="btn-delete-ghost w-full py-2.5"
                                  onClick={() => handleDelete(t.id)}
                                >
                                  Delete
                                </motion.button>
                              </div>
                            ) : (
                              <motion.button
                                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                className="w-full py-2.5 rounded-xl font-bold text-sm"
                                style={{ background: '#0ecb81', color: '#1e2329', boxShadow: '0 4px 14px rgba(14,203,129,0.3)' }}
                                onClick={() => openFillModal(t)}
                              >
                                Buy {t.sellCurrency}
                              </motion.button>
                            )
                          ) : (
                            <div className="w-full py-2.5 rounded-xl text-center font-bold text-sm bg-slate-800/50 text-muted" style={{ border: '1px solid var(--border-glass)' }}>
                              Completed
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <EmptyState title="No offers found" message="No open P2P offers on the market" />
              </motion.div>
            )
            ) : (
              // My Trades (Escrows) tab
              escrows.length ? (
                <motion.div
                  key="my_escrows"
                  className="flex flex-col gap-3"
                  variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
                  initial="hidden"
                  animate="show"
                >
                  {escrows.map(e => {
                    const isBuyer = e.buyerId === user.id;
                    const isSeller = e.sellerId === user.id;
                    const state = e.state;
                    return (
                      <motion.div
                        key={e.id}
                        variants={cardVariants}
                        className="rounded-xl flex flex-col md:flex-row items-stretch overflow-hidden group"
                        style={{
                          background: 'var(--bg-glass)',
                          border: `1px solid var(--border-glass)`,
                        }}
                      >
                        <div className="w-[3px]" style={{
                          background: '#334155',
                        }} />
                        <div className="flex-1 p-4 flex flex-col md:flex-row items-center gap-6">
                          <div className="w-full md:w-1/4 flex flex-col gap-1.5">
                            <span className="font-bold text-main">{isBuyer ? 'Buying' : 'Selling'}</span>
                            <span className="text-xs text-muted">Escrow for Trade #{e.tradeId}</span>
                            <div className="mt-1"><StateBadge state={state} /></div>
                          </div>
                          <div className="w-full md:w-2/4 flex flex-col gap-2 md:border-l md:border-r border-dashed px-0 md:px-6 py-2 md:py-0" style={{ borderColor: 'var(--border-glass)' }}>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted">Crypto Amount</span>
                              <span className="font-bold">{api.fmt(e.sellerAmount)} {e.sellCurrency}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted">Fiat Amount</span>
                              <span className="font-bold">{api.fmt(e.buyerAmount)} {e.buyCurrency}</span>
                            </div>
                            <div className="flex justify-between text-xs text-muted">
                              <span>Role: {isBuyer ? 'Buyer' : 'Seller'}</span>
                              <span>Counterparty: {isBuyer ? `User #${e.sellerId}` : `User #${e.buyerId}`}</span>
                            </div>
                          </div>
                          <div className="w-full md:w-1/4 flex flex-col items-end justify-center gap-2">
                            <span className="text-[0.65rem] font-bold text-muted uppercase tracking-widest text-right w-full mb-1">Actions</span>
                            {state === 'ESCROWED' && isBuyer && (
                              <div className="w-full">
                                <div className="mb-2 p-2 rounded-lg text-xs" style={{ background: 'rgba(252,213,53,0.1)', border: '1px solid rgba(252,213,53,0.2)', color: '#fcd535' }}>
                                  <span className="font-bold block mb-1">Seller's Payment Instructions:</span>
                                  {e.paymentDetails || 'No instructions provided.'}
                                </div>
                                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  className="btn-glow w-full py-2 text-sm"
                                  onClick={() => handleMarkPaid(e.tradeId)}>
                                  Mark as Paid
                                </motion.button>
                              </div>
                            )}
                            {state === 'BUYER_PAID' && isSeller && (
                                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  className="btn-deposit-themed w-full text-sm"
                                  onClick={() => handleConfirmEscrow(e.tradeId)}>
                                  Confirm Receipt
                                </motion.button>
                            )}
                            {(state === 'ESCROWED' || state === 'BUYER_PAID') && (
                              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  className="btn-withdraw-themed w-full text-sm mt-1"
                                  onClick={() => handleDispute(e.tradeId)}>
                                Dispute
                              </motion.button>
                            )}
                            {state === 'SETTLED' && (
                              <div className="w-full py-2.5 rounded-xl text-center font-bold text-sm" style={{ background: 'rgba(14,203,129,0.1)', border: '1px solid rgba(14,203,129,0.3)', color: '#0ecb81', boxShadow: '0 0 10px rgba(14,203,129,0.1)' }}>
                                Completed
                              </div>
                            )}
                            {state === 'DISPUTED' && (
                              <div className="w-full flex flex-col gap-2">
                                <span className="text-red-500 text-sm font-bold text-right mb-1">In Dispute</span>
                                {user?.role === 'ADMIN' && (
                                  <>
                                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                        className="btn-deposit-themed w-full text-xs"
                                        onClick={() => {
                                          if(window.confirm('Are you sure you want to resolve in favor of the BUYER and release funds?')) {
                                            api.arbitrateEscrow(e.tradeId, 'BUYER', 'RELEASE_TO_BUYER')
                                              .then(() => { toast.success('Dispute resolved for Buyer!'); loadTrades(); })
                                              .catch(err => toast.error(err.message));
                                          }
                                        }}>
                                      Release to Buyer
                                    </motion.button>
                                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                        className="btn-withdraw-themed w-full text-xs mt-1"
                                        onClick={() => {
                                          if(window.confirm('Are you sure you want to resolve in favor of the SELLER and refund funds?')) {
                                            api.arbitrateEscrow(e.tradeId, 'SELLER', 'REFUND_TO_SELLER')
                                              .then(() => { toast.success('Dispute resolved for Seller!'); loadTrades(); })
                                              .catch(err => toast.error(err.message));
                                          }
                                        }}>
                                      Release to Seller
                                    </motion.button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              ) : (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <EmptyState title="No trades" message="You have no P2P escrows." />
                </motion.div>
              )
            )}
          </AnimatePresence>
          {totalPages > 1 && (
            <PaginationBar page={page} totalPages={totalPages} onPage={pg => loadTrades(pg)} />
          )}
          </div>
        </div>
      )}

      <Modal isOpen={createModal.isOpen} onClose={createModal.close} title="Create Trade Offer">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Sell</label>
              <select value={form.sellCurrency} onChange={e => setForm({ ...form, sellCurrency: e.target.value })} className="select-glow">
                {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Buy</label>
              <select value={form.buyCurrency} onChange={e => setForm({ ...form, buyCurrency: e.target.value })} className="select-glow">
                {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Sell Amount</label>
            <input type="number" step="0.01" min="0.01" placeholder="100.00" value={form.sellAmount}
              onChange={e => setForm({ ...form, sellAmount: e.target.value })} required className="input-glow" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Exchange Rate</label>
            <input type="number" step="0.00000001" min="0.00000001" placeholder="1.0850" value={form.exchangeRate}
              onChange={e => setForm({ ...form, exchangeRate: e.target.value })} required className="input-glow" />
            {oracleRates[form.buyCurrency] && oracleRates[form.sellCurrency] && (
              <p className="text-[0.65rem]" style={{ color: 'var(--text-muted)' }}>
                Current market rate: <span className="font-mono font-bold" style={{ color: 'var(--text-accent)' }}>{(oracleRates[form.buyCurrency] / oracleRates[form.sellCurrency]).toFixed(6)} {form.buyCurrency}</span>
              </p>
            )}
          </div>
          {form.sellAmount && form.exchangeRate && (
            <div className="rounded-xl p-3" style={{ background: 'rgba(0,255,163,0.05)', border: '1px solid rgba(0,255,163,0.15)' }}>
              <p className="text-[0.65rem] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Expected Return</p>
              <p className="font-mono font-bold text-sm" style={{ color: '#00ffa3' }}>
                {api.fmt(parseFloat(form.sellAmount) * parseFloat(form.exchangeRate))} {form.buyCurrency}
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Expiration (hours, optional)</label>
            <input type="number" min="1" placeholder="48" value={form.expirationHours}
              onChange={e => setForm({ ...form, expirationHours: e.target.value })} className="input-glow" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Payment Instructions (Required)</label>
            <textarea placeholder="E.g., Bank Transfer: IBAN GB123..., PayPal: email@example.com" value={form.paymentDetails}
              onChange={e => setForm({ ...form, paymentDetails: e.target.value })} required className="input-glow min-h-[80px] resize-none" />
            <p className="text-[0.65rem]" style={{ color: 'var(--text-muted)' }}>This will be securely shown to the buyer when they accept your trade.</p>
          </div>
          <motion.button type="submit" disabled={isSubmitting} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className={`btn-glow w-full ${isSubmitting ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {isSubmitting ? 'Creating...' : 'Create Offer'}
          </motion.button>
        </form>
      </Modal>

      <Modal isOpen={editModal.isOpen} onClose={editModal.close} title="Update Trade">
        <form onSubmit={handleEdit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>New Sell Amount</label>
            <input type="number" step="0.01" min="0.01" value={editForm.sellAmount}
              onChange={e => setEditForm({ ...editForm, sellAmount: e.target.value })} required className="input-glow" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>New Exchange Rate</label>
            <input type="number" step="0.0001" min="0.0001" value={editForm.exchangeRate}
              onChange={e => setEditForm({ ...editForm, exchangeRate: e.target.value })} required className="input-glow" />
          </div>
          <motion.button type="submit" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="btn-glow w-full">
            Update Trade
          </motion.button>
        </form>
      </Modal>

      <Modal isOpen={fillModal.isOpen} onClose={() => { fillModal.close(); setFillForm({ fillAmount: '' }); }} title="Fill Trade">
        {fillTrade && (
          <form onSubmit={handlePartialFill} className="space-y-5">
            <div className="rounded-xl p-4 space-y-2" style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glass)' }}>
              {[
                { label: 'Trade', value: `#${fillTrade.id}` },
                { label: 'Selling', value: `${fillTrade.sellCurrency}` },
                { label: 'Rate', value: `${fillTrade.exchangeRate}` },
                { label: 'Remaining', value: `${api.fmt(fillRemaining)} ${fillTrade.sellCurrency}` },
              ].map(row => (
                <div key={row.label} className="flex justify-between text-sm">
                  <span className="text-[0.7rem] font-bold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>{row.label}</span>
                  <span className="font-mono font-semibold" style={{ color: 'var(--text-main)' }}>{row.value}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                Amount of {fillTrade.sellCurrency} you want to buy
              </label>
              <div>
                <input
                  type="number"
                  value={fillRemaining}
                  readOnly
                  className="input-glow"
                  style={{ opacity: 0.7, cursor: 'not-allowed' }}
                />
                <p className="text-xs mt-1.5 flex items-center gap-1" style={{ color: '#fb923c' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                  P2P Escrows require a full fill. You must buy the entire amount.
                </p>
              </div>
            </div>

            {fillPreviewPay && !isNaN(effectiveFillAmt) && (
              <div className="rounded-xl p-4 space-y-2" style={{ background: 'rgba(0,255,163,0.04)', border: '1px solid rgba(0,255,163,0.15)' }}>
                <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--text-muted)' }}>Order Preview</p>
                <div className="flex justify-between text-sm">
                  <span style={{ color: 'var(--text-muted)' }}>You receive</span>
                  <span className="font-mono font-bold" style={{ color: '#00ffa3' }}>
                    {api.fmt(effectiveFillAmt)} {fillTrade.sellCurrency}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: 'var(--text-muted)' }}>You pay</span>
                  <span className="font-mono font-bold" style={{ color: '#ff4757' }}>
                    {api.fmt(parseFloat(fillPreviewPay))} {fillTrade.buyCurrency}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: 'var(--text-muted)' }}>Platform fee (0.1%)</span>
                  <span className="font-mono text-muted">
                    ~{api.fmt(parseFloat(fillPreviewPay) * 0.001)} {fillTrade.buyCurrency}
                  </span>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <motion.button
                type="submit"
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                className="btn-glow flex-1"
              >
                Confirm Fill
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                onClick={() => { fillModal.close(); setFillForm({ fillAmount: '' }); }}
                className="flex-1 py-3 rounded-xl text-sm font-bold"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)' }}
              >
                Cancel
              </motion.button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ─── Admin read-only P2P Trades view ──────────────────────────────────────────
const Y = '#fcd535';
const MUTED_C = '#4a5568';
const INPUT_S = { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: '8px 12px', color: '#e2e8f0', fontSize: 13, outline: 'none' };

function AdminBadge({ children, color = Y }) {
  return <span style={{ background: `${color}16`, color, border: `1px solid ${color}30`, borderRadius: 4, padding: '2px 8px', fontSize: 10, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase' }}>{children}</span>;
}

function AdminP2PTradesView() {
  const [escrows, setEscrows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const toast = useToast();

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const disputes = await api.getDisputedEscrows();
      setEscrows(disputes || []);
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }

  const filtered = escrows.filter(e => search ? String(e.tradeId).includes(search) : true);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>P2P Disputes & Escalations</h3>
          <p style={{ fontSize: 12, color: MUTED_C, marginTop: 3 }}>Review and arbitrate disputed peer-to-peer trades</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={load} style={{ ...INPUT_S, width: 'auto', padding: '6px 12px', cursor: 'pointer', color: MUTED_C, fontSize: 12 }}>Refresh</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <label style={{ fontSize: 10, color: MUTED_C, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Trade ID</label>
          <div style={{ position: 'relative' }}>
            <svg style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: MUTED_C }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search trade ID..." style={{ ...INPUT_S, paddingLeft: 30, width: '100%' }} />
          </div>
        </div>
      </div>

      {loading ? <div style={{ color: MUTED_C, padding: 40, textAlign: 'center', fontSize: 13 }}>Loading...</div>
        : filtered.length === 0 ? <div style={{ color: MUTED_C, padding: 40, textAlign: 'center', fontSize: 13 }}>No active disputes</div>
        : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  {['Trade ID', 'Seller', 'Buyer', 'Crypto Amt', 'Fiat Amt', 'Status', 'Reason', 'Actions'].map(h => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: MUTED_C, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(e => (
                  <tr key={e.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', transition: 'background 0.1s' }}
                    onMouseEnter={ev => ev.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={ev => ev.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '10px 12px', color: Y, fontFamily: 'monospace', fontWeight: 700 }}>#{e.tradeId}</td>
                    <td style={{ padding: '10px 12px', color: '#94a3b8' }}>#{e.sellerId}</td>
                    <td style={{ padding: '10px 12px', color: '#94a3b8' }}>#{e.buyerId}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#e2e8f0' }}>{api.fmt(e.sellerAmount)} {e.sellCurrency}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#e2e8f0' }}>{api.fmt(e.buyerAmount)} {e.buyCurrency}</td>
                    <td style={{ padding: '10px 12px' }}><AdminBadge color="#ef4444">{e.state}</AdminBadge></td>
                    <td style={{ padding: '10px 12px', color: '#f87171', fontSize: 11 }}>{e.disputeReason}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => {
                          if(window.confirm('Resolve in favor of BUYER (Release Funds)?')) {
                            api.arbitrateEscrow(e.tradeId, 'Resolved for Buyer', 'RELEASE_TO_BUYER')
                              .then(() => { toast.success('Resolved for Buyer'); load(); })
                              .catch(err => toast.error(err.message));
                          }
                        }} style={{ ...INPUT_S, cursor: 'pointer', padding: '4px 8px', fontSize: 11, color: '#22c55e', borderColor: 'rgba(34,197,94,0.3)' }}>Buyer Win</button>
                        <button onClick={() => {
                          if(window.confirm('Resolve in favor of SELLER (Refund)?')) {
                            api.arbitrateEscrow(e.tradeId, 'Resolved for Seller', 'REFUND_TO_SELLER')
                              .then(() => { toast.success('Resolved for Seller'); load(); })
                              .catch(err => toast.error(err.message));
                          }
                        }} style={{ ...INPUT_S, cursor: 'pointer', padding: '4px 8px', fontSize: 11, color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)' }}>Seller Win</button>
                      </div>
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
