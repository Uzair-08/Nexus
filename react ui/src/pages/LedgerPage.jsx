import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import EmptyState from '../components/EmptyState';

const PAGE_SIZE = 10;

function formatRelativeTime(dateStr) {
  return new Date(dateStr).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function LedgerPage() {
  const [searchParams] = useSearchParams();
  const [wallets, setWallets] = useState([]);
  const [selectedWallet, setSelectedWallet] = useState('all');
  const [entries, setEntries] = useState([]);
  const [allEntries, setAllEntries] = useState([]);
  const [timeRange, setTimeRange] = useState('all'); // 'all', 'today', 'week', 'month'
  const [totalEntries, setTotalEntries] = useState(0);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [copiedRef, setCopiedRef] = useState(null);
  const toast = useToast();
  const { isAdmin } = useAuth();

  useEffect(() => { loadWallets(); }, []);

  async function loadWallets() {
    try {
      const data = isAdmin ? await api.getAllWallets() : await api.getWallets();
      const userW = (data || []).filter(w => !w.systemWallet);
      setWallets(userW);
      const preselect = searchParams.get('wallet');
      if (isAdmin && !preselect) {
        setSelectedWallet('all');
        loadAllEntries(null, 0);
      } else if (preselect) { 
        setSelectedWallet(preselect); 
        loadEntries(preselect, 0); 
      }
      else { loadAllEntries(userW, 0); }
    } catch (err) { toast.error(err.message); }
  }

  async function loadAllEntries(wList) {
    setLoading(true);
    try {
      if (isAdmin) {
        const data = await api.getGlobalAudit(0, 500); // Admin can just get 500 global entries locally to support time filtering
        setAllEntries(data.content || []);
        setPage(0);
        return;
      }
      const list = wList || wallets;
      const results = await Promise.all(list.map(w => api.getLedger(w.id, 0, 200).catch(() => ({ content: [] }))));
      let all = [];
      results.forEach(r => { if (r && r.content) all = all.concat(r.content); });
      all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setAllEntries(all);
      setPage(0);
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }

  async function loadEntries(walletId) {
    if (!walletId || walletId === 'all') { loadAllEntries(null); return; }
    setLoading(true);
    try {
      const data = await api.getLedger(walletId, 0, 500);
      setAllEntries(data.content || []);
      setPage(0);
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }

  function handleWalletChange(e) {
    const id = e.target.value;
    setSelectedWallet(id);
    loadEntries(id);
  }

  useEffect(() => {
    if (wallets.length > 0 && selectedWallet === 'all' && allEntries.length === 0 && !searchParams.get('wallet')) {
      loadAllEntries(wallets);
    }
  }, [wallets]);

  // Handle local filtering and pagination
  useEffect(() => {
    const now = new Date();
    const filtered = allEntries.filter(e => {
      if (timeRange === 'all') return true;
      const d = new Date(e.createdAt);
      if (timeRange === 'today') return d.toDateString() === now.toDateString();
      if (timeRange === 'week') {
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return d >= oneWeekAgo;
      }
      if (timeRange === 'month') {
        const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        return d >= oneMonthAgo;
      }
      return true;
    });

    setTotalEntries(filtered.length);
    setTotalPages(Math.ceil(filtered.length / PAGE_SIZE));
    
    // Safety check if current page is now out of bounds due to filtering
    const safePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
    if (safePage !== page) setPage(safePage);
    
    setEntries(filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE));
  }, [allEntries, timeRange, page]);

  const rowVariants = {
    hidden: { opacity: 0, x: -8 },
    show:   { opacity: 1, x: 0 },
  };

  const handleCopyRef = (ref) => {
    navigator.clipboard.writeText(ref);
    setCopiedRef(ref);
    setTimeout(() => setCopiedRef(null), 1500);
  };

  // Compute summary off the FULL filtered dataset, not just the current page
  const filteredForSummary = allEntries.filter(e => {
    if (timeRange === 'all') return true;
    const now = new Date();
    const d = new Date(e.createdAt);
    if (timeRange === 'today') return d.toDateString() === now.toDateString();
    if (timeRange === 'week') return d >= new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    if (timeRange === 'month') return d >= new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return true;
  });
  
  const totalCredits = filteredForSummary.filter(e => e.entryType === 'CREDIT').reduce((sum, e) => sum + e.amount, 0);
  const totalDebits = filteredForSummary.filter(e => e.entryType === 'DEBIT').reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const netChange = totalCredits - totalDebits;

  return (
    <div className="space-y-5">
      
      <div className="flex flex-row items-center gap-4 w-full">
        <select
            className="select-glow"
            style={{ maxWidth: 300 }}
            value={selectedWallet}
            onChange={handleWalletChange}
          >
            <option value="all">{isAdmin ? 'Global Audit (All Wallets)' : 'All Wallets'}</option>
            {wallets.map(w => (
              <option key={w.id} value={w.id}>
                {w.currency} ({api.currName(w.currency)})
              </option>
            ))}
          </select>

          <select
            className="select-glow"
            style={{ maxWidth: 160 }}
            value={timeRange}
            onChange={e => { setTimeRange(e.target.value); setPage(0); }}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
          </select>
      </div>

      {entries.length > 0 && (
        <div style={{ background: '#141b27', border: '1px solid #1e2a3a', borderRadius: '12px', padding: '16px 24px' }} className="flex justify-between items-center mb-6">
          <div className="flex-1 flex flex-col items-center">
            <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#4b5563', marginBottom: '4px' }}>Total Credits</span>
            <span style={{ color: '#22d3a5', fontWeight: 'bold' }}>+{totalCredits.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="w-[1px] h-10 bg-[#1e2a3a]" />
          <div className="flex-1 flex flex-col items-center">
            <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#4b5563', marginBottom: '4px' }}>Total Debits</span>
            <span style={{ color: '#f87171', fontWeight: 'bold' }}>-{totalDebits.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="w-[1px] h-10 bg-[#1e2a3a]" />
          <div className="flex-1 flex flex-col items-center">
            <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#4b5563', marginBottom: '4px' }}>Net Balance Change</span>
            <span style={{ color: netChange >= 0 ? '#fcd535' : '#f87171', fontWeight: 'bold' }}>
              {netChange > 0 ? '+' : ''}{netChange.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <div className="page-loader"><div className="spinner" /></div>
      ) : entries.length ? (
        <>
          
          <div
            className="overflow-x-auto rounded-2xl"
            style={{
              background: '#141b27',
              border: '1px solid #1e2a3a',
            }}
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid #1e2a3a' }}>
                  {['ID', isAdmin ? 'Wallet ID' : null, 'Type', 'Amount', 'Description', 'Reference', 'Date'].filter(Boolean).map((h) => {
                    const isRightAligned = h === 'Amount';
                    return (
                      <th
                        key={h}
                        className={`px-4 py-3 text-[0.7rem] font-bold uppercase tracking-widest ${isRightAligned ? 'text-right' : 'text-left'}`}
                        style={{ color: '#94a3b8', background: 'rgba(30,42,58,0.3)', width: h === 'Reference' ? '120px' : 'auto' }}
                      >
                        {h}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <motion.tbody
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
                initial="hidden"
                animate="show"
              >
                {entries.map((e, i) => {
                  const isCredit = e.entryType === 'CREDIT';
                  const badgeStyle = isCredit 
                    ? { background: 'rgba(34,211,165,0.12)', color: '#22d3a5', border: '1px solid rgba(34,211,165,0.25)', borderRadius: '6px', fontSize: '11px', fontWeight: 600, padding: '3px 8px' }
                    : { background: 'rgba(248,113,113,0.12)', color: '#f87171', border: '1px solid rgba(248,113,113,0.25)', borderRadius: '6px', fontSize: '11px', fontWeight: 600, padding: '3px 8px' };
                  
                  const hasMoreDecimals = e.amount % 1 !== 0 && e.amount.toString().split('.')[1]?.length > 2;
                  const amtStr = e.amount.toLocaleString('en-US', { minimumFractionDigits: hasMoreDecimals ? 4 : 2, maximumFractionDigits: hasMoreDecimals ? 4 : 2 });

                  return (
                    <motion.tr
                      key={e.id}
                      variants={rowVariants}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                      className="group transition-all duration-150"
                      style={{ borderBottom: '1px solid #1e2a3a' }}
                      onMouseEnter={ev => { ev.currentTarget.style.background = 'rgba(252,213,53,0.03)'; }}
                      onMouseLeave={ev => { ev.currentTarget.style.background = ''; }}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-[#94a3b8]">{e.id}</td>
                      {isAdmin && <td className="px-4 py-3 font-mono text-xs font-semibold text-white">#{e.walletId}</td>}
                      <td className="px-4 py-3">
                        <span style={badgeStyle}>{e.entryType}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-sm" style={{ color: isCredit ? '#22d3a5' : '#f87171' }}>
                        {isCredit ? '+' : '-'}{amtStr}
                      </td>
                      <td className="px-4 py-3 text-sm text-white">{e.description || '—'}</td>
                      <td className="px-4 py-3" style={{ width: '120px' }}>
                        {e.referenceId ? (
                          <div className="flex items-center gap-1.5 text-[#94a3b8] cursor-pointer hover:text-white transition-colors relative" onClick={() => handleCopyRef(e.referenceId)}>
                            <span className="text-xs">View Ref</span>
                            <span title={e.referenceId} className="text-sm">⧉</span>
                            {copiedRef === e.referenceId && (
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-white text-black text-xs font-bold px-2 py-1 rounded shadow-lg pointer-events-none">Copied!</div>
                            )}
                          </div>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#94a3b8]" title={e.createdAt}>{formatRelativeTime(e.createdAt)}</td>
                    </motion.tr>
                  );
                })}
              </motion.tbody>
            </table>
          </div>

          {totalEntries > 0 && (
            <div className="flex justify-between items-center mt-4">
              <div className="text-sm" style={{ color: '#94a3b8' }}>
                Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalEntries)} of {totalEntries} entries
              </div>
              <div className="flex gap-2">
                <button
                  className="px-[14px] py-[6px] rounded-lg text-[#f1f5f9] transition-colors disabled:opacity-50"
                  style={{ border: '1px solid #1e2a3a', background: 'transparent' }}
                  onMouseEnter={e => { if (!e.currentTarget.disabled) { e.currentTarget.style.borderColor = '#fcd535'; e.currentTarget.style.color = '#fcd535'; } }}
                  onMouseLeave={e => { if (!e.currentTarget.disabled) { e.currentTarget.style.borderColor = '#1e2a3a'; e.currentTarget.style.color = '#f1f5f9'; } }}
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <button
                  className="px-[14px] py-[6px] rounded-lg text-[#f1f5f9] transition-colors disabled:opacity-50"
                  style={{ border: '1px solid #1e2a3a', background: 'transparent' }}
                  onMouseEnter={e => { if (!e.currentTarget.disabled) { e.currentTarget.style.borderColor = '#fcd535'; e.currentTarget.style.color = '#fcd535'; } }}
                  onMouseLeave={e => { if (!e.currentTarget.disabled) { e.currentTarget.style.borderColor = '#1e2a3a'; e.currentTarget.style.color = '#f1f5f9'; } }}
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <EmptyState 
          title="No Ledger Entries"
          message="No transaction history to display"
        />
      )}
    </div>
  );
}
