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
  const baseStyle = { borderRadius: '9999px', padding: '2px 10px', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' };
  if (s === 'completed' || s === 'settled') return (
    <span style={{ ...baseStyle, background: 'rgba(0,255,163,0.1)', border: '1px solid rgba(0,255,163,0.3)', color: '#0ecb81', boxShadow: '0 0 12px rgba(0,255,163,0.15)' }}>{state}</span>
  );
  if (s === 'open') return (
    <span style={{ ...baseStyle, background: 'rgba(252,213,53,0.15)', border: '1px solid #fcd535', color: '#fcd535' }}>{state}</span>
  );
  if (s === 'partially_filled') return (
    <span style={{ ...baseStyle, background: 'rgba(251,146,60,0.15)', border: '1px solid #fb923c', color: '#fb923c' }}>Partial</span>
  );
  if (s === 'cancelled') return (
    <span style={{ ...baseStyle, background: 'rgba(255,71,87,0.1)', border: '1px solid rgba(255,71,87,0.3)', color: '#f6465d', boxShadow: '0 0 12px rgba(255,71,87,0.15)' }}>{state}</span>
  );
  return <span style={{ ...baseStyle, background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>{state}</span>;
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
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1e2a3a' }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: 'linear-gradient(90deg, #fcd535, #fb923c)' }}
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

export default function TradesPage() {
  const [tab, setTab] = useState('open');
  const [trades, setTrades] = useState([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [conditionalOrders, setConditionalOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSell, setFilterSell] = useState('');
  const [filterBuy, setFilterBuy] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showOrderBook, setShowOrderBook] = useState(false);
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const createModal = useModal();
  const editModal = useModal();
  const fillModal = useModal();

  if (isAdmin) return <AdminTradesView />;

  const [form, setForm] = useState({ sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: '', exchangeRate: '', expirationHours: '', allowPartialFill: true });
  const [editForm, setEditForm] = useState({ sellAmount: '', exchangeRate: '' });
  const [fillForm, setFillForm] = useState({ fillAmount: '' });

  useEffect(() => { setPage(0); loadTrades(0, filterSell, filterBuy); }, [tab, filterSell, filterBuy]);

  async function loadTrades(pg = page, fs = filterSell, fb = filterBuy) {
    setLoading(true);
    try {
      let data;
      if (tab === 'open') {
        data = await api.getOpenTrades(pg, PAGE_SIZE, fs, fb, 'DIRECT');
        setTrades(data.content || []);
        setTotalPages(data.totalPages || 0);
      } else if (tab === 'my') {
        data = await api.getMyTrades(pg, PAGE_SIZE);
        // In MyTrades, show only DIRECT type trades
        setTrades((data.content || []).filter(t => t.tradeType === 'DIRECT'));
        setTotalPages(data.totalPages || 0);
      } else if (tab === 'conditional') {
        const condData = await api.getConditionalOrders();
        setConditionalOrders(condData || []);
        setTotalPages(1);
      }
      setPage(pg);
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }

  async function handleCreate(e) {
    e.preventDefault();
    try {
      const exp = form.expirationHours ? parseInt(form.expirationHours) : null;
      await api.createDirectTrade(form.sellCurrency, form.buyCurrency, parseFloat(form.sellAmount), parseFloat(form.exchangeRate), exp, form.allowPartialFill);
      toast.success('Direct trade offer created!');
      createModal.close();
      setForm({ sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: '', exchangeRate: '', expirationHours: '', allowPartialFill: true });
      loadTrades(0);
    } catch (err) { toast.error(err.message); }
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

  async function handleDelete(id) {
    if (!confirm('Delete this trade offer?')) return;
    try { await api.deleteTrade(id); toast.info('Trade deleted'); loadTrades(); }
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
  const effectiveFillAmt = fillTrade?.allowPartialFill === false ? fillRemaining : parseFloat(fillForm.fillAmount);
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
          {[['open', 'Marketplace'], ['my', 'My Trades'], ['conditional', ' Auto-Trades']].map(([val, label]) => (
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
          New Trade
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
          {tab === 'my' && (
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="modal-input-glow text-sm py-2"
              style={{ width: '160px' }}
            >
              <option value="All">All</option>
              <option value="Open">Open</option>
              <option value="Partial">Partial</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          )}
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
        <div className="flex flex-col xl:flex-row gap-6 items-start w-full mt-6">
          {/* Order Book Side Panel (Left) */}
          {tab === 'open' && (
            <div className="w-full xl:w-80 flex-shrink-0 sticky top-24 hidden lg:block">
              <h3 className="text-sm font-bold text-main mb-3 uppercase tracking-widest">Order Book</h3>
              <div className="custom-scrollbar" style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' }}>
                <MarketDepth trades={trades} buyCurrency={filterBuy} sellCurrency={filterSell} />
              </div>
            </div>
          )}
          
          <div className="flex-1 w-full min-w-0">
            <AnimatePresence mode="wait">
            {tab === 'conditional' ? (
              conditionalOrders.filter(t => search ? t.id.toString().includes(search) : true).length ? (
                <motion.div
                  key={tab}
                  className="flex flex-col"
                  style={{ gap: '12px' }}
                  variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
                  initial="hidden"
                  animate="show"
                  exit={{ opacity: 0 }}
                >
                  {conditionalOrders
                    .filter(t => search ? t.id.toString().includes(search) : true)
                    .map((t) => (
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
                      >
                        <div className="w-[3px]" style={{ background: '#3b82f6' }} />
                        <div className="flex-1 p-[20px] flex flex-col md:flex-row items-center gap-6">
                          <div className="w-full md:w-1/4 flex flex-col gap-1.5">
                            <span className="font-bold text-main">Auto-Trade #{t.id}</span>
                            <span className="text-xs text-muted">{api.fmtDate(t.createdAt)}</span>
                            <div className="mt-1">
                              <StateBadge state={t.status} />
                            </div>
                          </div>
                          <div className="w-full md:w-2/4 flex flex-col gap-2 md:border-l md:border-r border-dashed px-0 md:px-6 py-2 md:py-0" style={{ borderColor: 'var(--border-glass)' }}>
                            <div className="flex items-end gap-2 mb-1">
                              <span style={{ fontSize: '14px', color: 'var(--text-muted)' }} className="mb-0.5 font-bold">Buy {api.fmt(t.amount)} {t.buyCurrency}</span>
                            </div>
                            <div className="flex justify-between items-center text-xs">
                              <span className="text-muted">Condition</span>
                              <span className="font-bold text-main">{t.sellCurrency}/{t.buyCurrency} goes {t.condition === 'BELOW' ? 'BELOW' : 'ABOVE'} {api.fmt(t.targetRate)}</span>
                            </div>
                          </div>
                          <div className="w-full md:w-1/4 flex flex-col items-end justify-center gap-2">
                            <span className="text-[0.65rem] font-bold text-muted uppercase tracking-widest text-right w-full mb-1">Action</span>
                            {t.status === 'ACTIVE' ? (
                                <motion.button
                                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  className="btn-delete-ghost w-full text-xs py-2"
                                  onClick={async () => {
                                    if (!confirm('Cancel this conditional order?')) return;
                                    try {
                                      await api.cancelConditionalOrder(t.id);
                                      toast.info('Order cancelled');
                                      loadTrades();
                                    } catch(err) { toast.error(err.message); }
                                  }}
                                >
                                  Cancel
                                </motion.button>
                            ) : (
                               <div className="w-full py-2.5 rounded-xl text-center font-bold text-sm" style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)', border: '1px solid var(--border-glass)' }}>
                                {t.status}
                              </div>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                </motion.div>
              ) : (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <EmptyState 
                    title="No conditional orders"
                    message="You haven't set up any auto-trades yet."
                  />
                </motion.div>
              )
            ) : trades.filter(t => search ? t.id.toString().includes(search) : true).length ? (
              <motion.div
                key={tab}
                className="flex flex-col"
                style={{ gap: '12px' }}
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0 }}
              >
                {trades
                  .filter(t => search ? t.id.toString().includes(search) : true)
                  .filter(t => statusFilter === 'All' ? true : t.state?.toLowerCase() === (statusFilter === 'Partial' ? 'partially_filled' : statusFilter.toLowerCase()))
                  .map((t) => {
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

                      <div className="flex-1 p-[20px] flex flex-col md:flex-row items-center gap-6">
                        {/* Left: User & Basic Info */}
                        <div className="w-full md:w-1/4 flex flex-col gap-1.5">
                          <div className="flex items-center gap-2">
                            {isMine && tab === 'my' ? (
                              <>
                                <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'rgba(252,213,53, 0.1)', border: '1px solid rgba(252,213,53, 0.3)', color: '#fcd535', boxShadow: '0 0 10px rgba(252,213,53, 0.15)' }}>
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                  </svg>
                                </div>
                                <span className="font-bold text-white">My Offer</span>
                              </>
                            ) : (
                              <>
                                <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm" style={{ background: 'var(--color-accent)', color: '#1e2329' }}>U{t.sellerId}</div>
                                <span className="font-bold text-main">User #{t.sellerId}</span>
                              </>
                            )}
                          </div>
                          <span className="text-xs text-muted">Trade #{t.id}</span>
                          <div className="mt-1">
                            <StateBadge state={t.state} />
                          </div>
                        </div>

                        {/* Middle: Price & Limits */}
                        <div className="w-full md:w-2/4 flex flex-col gap-2 md:border-l md:border-r border-dashed px-0 md:px-6 py-2 md:py-0" style={{ borderColor: 'var(--border-glass)' }}>
                          <div className="flex items-end gap-2 mb-1">
                            <span style={{ fontFamily: 'inherit', fontSize: '22px', fontWeight: 600, color: '#f8fafc', lineHeight: '1' }}>
                              {t.exchangeRate}
                            </span>
                            <span style={{ fontSize: '14px', color: 'var(--text-muted)' }} className="mb-0.5 font-bold">{t.buyCurrency}</span>
                            <span style={{ fontSize: '14px', color: 'var(--text-muted)' }} className="mx-2 mb-0.5 font-bold">/</span>
                            <span style={{ fontSize: '14px', color: 'var(--text-muted)' }} className="mb-0.5 font-bold">{t.sellCurrency}</span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-muted">Available</span>
                            <span className="font-mono font-bold text-main">{api.fmt(remaining)} {t.sellCurrency}</span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-muted">Limits</span>
                            <span className="font-bold" style={{ color: t.allowPartialFill ? '#94a3b8' : '#64748b' }}>
                              {t.allowPartialFill ? 'Any amount (Partial allowed)' : 'Full amount only'}
                            </span>
                          </div>
                          {isPartial && (
                            <div className="mt-2">
                              <FillProgress sellAmount={t.sellAmount} remainingAmount={t.remainingAmount ?? t.sellAmount} sellCurrency={t.sellCurrency} />
                            </div>
                          )}
                        </div>

                        {/* Right: Actions */}
                        <div className="w-full md:w-1/4 flex flex-col items-end justify-center gap-2">
                          <span className="text-[0.65rem] font-bold text-muted uppercase tracking-widest text-right w-full mb-1">Action</span>
                          {(isOpen || isPartial) ? (
                            isMine ? (
                              <div className="flex flex-col gap-2 w-full">
                                {isOpen && (
                                  <motion.button
                                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                    className="btn-edit-ghost w-full text-xs py-2"
                                    onClick={() => { setEditForm({ sellAmount: t.sellAmount, exchangeRate: t.exchangeRate }); editModal.open(t); }}
                                  >
                                    Edit Offers
                                  </motion.button>
                                )}
                                <motion.button
                                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  className="btn-delete-ghost w-full text-xs py-2"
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
                            <div className="w-full py-2.5 rounded-xl text-center font-bold text-sm" style={{ background: 'rgba(0,255,163,0.1)', color: '#0ecb81', border: '1px solid rgba(0,255,163,0.3)', boxShadow: '0 0 12px rgba(0,255,163,0.15)' }}>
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
                <EmptyState 
                  title="No trades found"
                  message={tab === 'open' ? 'No open offers on the market' : "You haven't created any trades yet"}
                />
              </motion.div>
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
              <select value={form.sellCurrency} onChange={e => setForm({ ...form, sellCurrency: e.target.value })} className="modal-input-glow">
                {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Buy</label>
              <select value={form.buyCurrency} onChange={e => setForm({ ...form, buyCurrency: e.target.value })} className="modal-input-glow">
                {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Sell Amount</label>
            <input type="number" step="0.01" min="0.01" placeholder="100.00" value={form.sellAmount}
              onChange={e => setForm({ ...form, sellAmount: e.target.value })} required className="modal-input-glow" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Exchange Rate</label>
            <input type="number" step="0.00000001" min="0.00000001" placeholder="1.0850" value={form.exchangeRate}
              onChange={e => setForm({ ...form, exchangeRate: e.target.value })} required className="modal-input-glow" />
            <div className="flex justify-between items-center text-sm pt-1">
              <span className="font-semibold text-muted">You will receive</span>
              <span className="font-bold" style={{ color: '#fcd535' }}>
                ≈ {form.sellAmount && form.exchangeRate ? (parseFloat(form.sellAmount) * parseFloat(form.exchangeRate)).toFixed(2) : '0.00'} {form.buyCurrency}
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Expiration (hours, optional)</label>
            <input type="number" min="1" placeholder="48" value={form.expirationHours}
              onChange={e => setForm({ ...form, expirationHours: e.target.value })} className="modal-input-glow" />
          </div>
          {/* Partial Fill Toggle */}
          <div
            className="flex items-center justify-between rounded-xl px-3 py-2.5"
            style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-glass)' }}
          >
            <div>
              <p className="text-sm font-bold" style={{ color: 'var(--text-main)' }}>Allow Partial Fills</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {form.allowPartialFill ? 'Buyers can fill any 5% increment' : 'Buyer must purchase 100% in one transaction'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setForm({ ...form, allowPartialFill: !form.allowPartialFill })}
              style={{
                width: '44px', height: '24px',
                borderRadius: '9999px',
                background: form.allowPartialFill ? '#fcd535' : 'var(--bg-input)',
                border: '1px solid ' + (form.allowPartialFill ? '#fcd535' : 'var(--border-glass)'),
                position: 'relative', cursor: 'pointer', transition: 'all 0.2s',
              }}
            >
              <span style={{
                position: 'absolute', top: '2px',
                left: form.allowPartialFill ? '22px' : '2px',
                width: '18px', height: '18px', borderRadius: '50%',
                background: '#fff', transition: 'left 0.2s',
                boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
              }} />
            </button>
          </div>
          <motion.button type="submit" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="btn-glow w-full">
            Create Offer
          </motion.button>
        </form>
      </Modal>

      <Modal isOpen={editModal.isOpen} onClose={editModal.close} title="Update Trade">
        <form onSubmit={handleEdit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>New Sell Amount</label>
            <input type="number" step="0.01" min="0.01" value={editForm.sellAmount}
              onChange={e => setEditForm({ ...editForm, sellAmount: e.target.value })} required className="modal-input-glow" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>New Exchange Rate</label>
            <input type="number" step="0.0001" min="0.0001" value={editForm.exchangeRate}
              onChange={e => setEditForm({ ...editForm, exchangeRate: e.target.value })} required className="modal-input-glow" />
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
              {fillTrade.allowPartialFill === false ? (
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
                    This trade requires a full fill — you must buy the entire remaining amount
                  </p>
                </div>
              ) : (
                <div>
                  <input
                    type="range"
                    min="5"
                    max={Math.round((fillRemaining / parseFloat(fillTrade.sellAmount)) * 100)}
                    step="5"
                    value={fillForm.fillPct || 5}
                    onChange={e => {
                      const pct = parseInt(e.target.value);
                      const amt = (parseFloat(fillTrade.sellAmount) * (pct / 100)).toFixed(8);
                      setFillForm({ ...fillForm, fillPct: pct, fillAmount: amt.replace(/\.?0+$/, '') });
                    }}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer"
                    style={{ background: 'var(--border-focus)', accentcolor: 'var(--text-accent)' }}
                  />
                  <div className="flex justify-between items-center mt-3">
                    <span className="text-xs font-bold px-2 py-1 rounded-md" style={{ background: 'var(--color-accent)', color: 'var(--text-inverse)' }}>
                      {fillForm.fillPct || 5}% of Total
                    </span>
                    <span className="text-sm font-mono font-bold" style={{ color: 'var(--text-main)' }}>
                      {api.fmt(parseFloat(fillForm.fillAmount || 0))} {fillTrade.sellCurrency}
                    </span>
                  </div>
                </div>
              )}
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

// ─── Admin read-only trades view ────────────────────────────────────────────
const Y = '#fcd535';
const MUTED_C = '#4a5568';
const INPUT_S = { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: '8px 12px', color: '#e2e8f0', fontSize: 13, outline: 'none' };

function AdminBadge({ children, color = Y }) {
  return <span style={{ background: `${color}16`, color, border: `1px solid ${color}30`, borderRadius: 4, padding: '2px 8px', fontSize: 10, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase' }}>{children}</span>;
}

function AdminTradesView() {
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterSell, setFilterSell] = useState('');
  const [filterBuy, setFilterBuy] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const toast = useToast();

  useEffect(() => { load(); }, [filterSell, filterBuy]);

  async function load() {
    setLoading(true);
    try {
      const d = await api.getOpenTrades(0, 200, filterSell, filterBuy, 'DIRECT');
      setTrades(d.content || []);
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }

  const filtered = trades.filter(t => {
    if (search && !String(t.id).includes(search) && !String(t.sellerId).includes(search)) return false;
    if (statusFilter && t.state?.toLowerCase() !== statusFilter.toLowerCase()) return false;
    return true;
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>All Platform Trades</h3>
          <p style={{ fontSize: 12, color: MUTED_C, marginTop: 3 }}>Read-only view of all active marketplace trades</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: MUTED_C }}>{filtered.length} trades</span>
          <button onClick={load} style={{ ...INPUT_S, width: 'auto', padding: '6px 12px', cursor: 'pointer', color: MUTED_C, fontSize: 12 }}>Refresh</button>
        </div>
      </div>

      {/* Filter bar */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <label style={{ fontSize: 10, color: MUTED_C, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Trade ID / Seller ID</label>
          <div style={{ position: 'relative' }}>
            <svg style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: MUTED_C }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by trade ID or seller ID..." style={{ ...INPUT_S, paddingLeft: 30, width: '100%' }} />
          </div>
        </div>
        <div>
          <label style={{ fontSize: 10, color: MUTED_C, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Sell Currency</label>
          <select value={filterSell} onChange={e => setFilterSell(e.target.value)} style={{ ...INPUT_S, minWidth: 100 }}>
            <option value="">All</option>
            {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10, color: MUTED_C, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Buy Currency</label>
          <select value={filterBuy} onChange={e => setFilterBuy(e.target.value)} style={{ ...INPUT_S, minWidth: 100 }}>
            <option value="">All</option>
            {api.CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10, color: MUTED_C, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, display: 'block', marginBottom: 4 }}>Status</label>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ ...INPUT_S, minWidth: 110 }}>
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="partially_filled">Partial</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {(search || filterSell || filterBuy || statusFilter) && (
          <button onClick={() => { setSearch(''); setFilterSell(''); setFilterBuy(''); setStatusFilter(''); }} style={{ ...INPUT_S, width: 'auto', padding: '8px 12px', cursor: 'pointer', color: MUTED_C, alignSelf: 'flex-end', fontSize: 12 }}>Clear Filters</button>
        )}
      </div>

      {loading
        ? <div style={{ color: MUTED_C, padding: 40, textAlign: 'center', fontSize: 13 }}>Loading trades...</div>
        : filtered.length === 0
        ? <div style={{ color: MUTED_C, padding: 40, textAlign: 'center', fontSize: 13 }}>No trades match your filters</div>
        : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  {['Trade ID', 'Seller', 'Pair', 'Rate', 'Amount', 'Remaining', 'Partial', 'Status', 'Created'].map(h => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: MUTED_C, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => (
                  <tr key={t.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', transition: 'background 0.1s' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={{ padding: '10px 12px', color: Y, fontFamily: 'monospace', fontWeight: 700 }}>#{t.id}</td>
                    <td style={{ padding: '10px 12px', color: '#94a3b8' }}>#{t.sellerId}</td>
                    <td style={{ padding: '10px 12px' }}><span style={{ fontWeight: 700, color: '#e2e8f0' }}>{t.sellCurrency}</span><span style={{ color: MUTED_C }}>/</span><span style={{ color: '#94a3b8' }}>{t.buyCurrency}</span></td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#e2e8f0' }}>{t.exchangeRate}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#e2e8f0' }}>{api.fmt(t.sellAmount)}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#94a3b8' }}>{api.fmt(t.remainingAmount ?? t.sellAmount)}</td>
                    <td style={{ padding: '10px 12px', color: MUTED_C, fontSize: 11 }}>{t.allowPartialFill ? 'Yes' : 'No'}</td>
                    <td style={{ padding: '10px 12px' }}><AdminBadge color={t.state === 'OPEN' ? Y : t.state?.includes('COMPLET') || t.state?.includes('SETTL') ? '#22c55e' : t.state === 'CANCELLED' ? '#ef4444' : '#818cf8'}>{t.state}</AdminBadge></td>
                    <td style={{ padding: '10px 12px', color: MUTED_C, fontSize: 11 }}>{t.createdAt ? api.fmtDate(t.createdAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}
