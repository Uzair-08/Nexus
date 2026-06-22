import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  getWallets, 
  getScheduledTransfers, 
  createScheduledTransfer, 
  cancelScheduledTransfer, 
  pauseScheduledTransfer, 
  resumeScheduledTransfer,
  request,
  fmt
} from '../services/api';

export default function ScheduledTransfersPage() {
  const [wallets, setWallets] = useState([]);
  const [selectedWalletId, setSelectedWalletId] = useState('');
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form State
  const [receiverWalletId, setReceiverWalletId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [scheduleType, setScheduleType] = useState('ONCE');
  const [startAt, setStartAt] = useState('');
  const [endDate, setEndDate] = useState('');
  const [formMsg, setFormMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [foundUser, setFoundUser] = useState(null);

  // UI State - always show the list by default
  const [showList, setShowList] = useState(true);

  useEffect(() => {
    getWallets().then(data => {
      setWallets(data);
      if (data.length > 0) {
        setSelectedWalletId(data[0].id);
      }
    }).catch(err => {
      setError('Failed to load wallets');
    });
  }, []);

  useEffect(() => {
    if (wallets.length > 0) {
      loadTransfers();
    }
  }, [wallets]);

  const loadTransfers = async () => {
    setLoading(true);
    try {
      // Fetch schedules for ALL wallets and merge them
      const allWallets = wallets.length > 0 ? wallets : await getWallets();
      const results = await Promise.all(
        allWallets.map(w =>
          getScheduledTransfers(w.id).catch(() => [])
        )
      );
      // Flatten, deduplicate by id, and sort by nextRunAt
      const merged = Object.values(
        results.flat().reduce((acc, t) => { acc[t.id] = t; return acc; }, {})
      ).sort((a, b) => new Date(a.nextRunAt) - new Date(b.nextRunAt));
      setTransfers(merged);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load transfers');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setFoundUser(null);
    try {
      const u = await request('GET', `/api/auth/users/search?query=${encodeURIComponent(searchQuery)}`);
      setFoundUser(u);
      setReceiverWalletId(u.defaultWalletId || u.id);
    } catch (err) {
      alert('Recipient not found.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    let finalReceiverId = receiverWalletId;
    
    // Auto-search if they typed an email but didn't click the arrow
    if (!finalReceiverId && searchQuery.trim()) {
      setIsSubmitting(true);
      try {
        const u = await request('GET', `/api/auth/users/search?query=${encodeURIComponent(searchQuery)}`);
        setFoundUser(u);
        finalReceiverId = u.defaultWalletId || u.id;
        setReceiverWalletId(finalReceiverId);
      } catch (err) {
        setFormMsg('Recipient not found. Please check the email/ID.');
        setIsSubmitting(false);
        return;
      }
    }

    if (!selectedWalletId || !finalReceiverId) {
      setFormMsg('Please select a recipient first.');
      return;
    }

    setIsSubmitting(true);
    setFormMsg('');
    const selectedWallet = wallets.find(w => w.id.toString() === selectedWalletId.toString());
    const payload = {
      receiverUserId: parseInt(finalReceiverId),
      amount: parseFloat(amount),
      currency: selectedWallet?.currency || 'USD',
      note,
      scheduleType,
      startAt: new Date(startAt).toISOString(),
      endDate: endDate ? new Date(endDate).toISOString() : null
    };

    createScheduledTransfer(selectedWalletId, payload).then(() => {
      setFormMsg('Transfer scheduled!');
      setReceiverWalletId('');
      setAmount('');
      setNote('');
      setStartAt('');
      setEndDate('');
      loadTransfers();
    }).catch(err => {
      setFormMsg(err.message || 'Failed to schedule transfer');
    }).finally(() => setIsSubmitting(false));
  };

  const handleAction = (transfer, action) => {
    if (action === 'cancel' && !window.confirm('Are you sure? This cannot be undone.')) return;
    // Use the actual wallet the transfer was created from
    const walletId = transfer.senderWalletId || selectedWalletId;
    let promise;
    if (action === 'cancel') promise = cancelScheduledTransfer(walletId, transfer.id);
    else if (action === 'pause') promise = pauseScheduledTransfer(walletId, transfer.id);
    else if (action === 'resume') promise = resumeScheduledTransfer(walletId, transfer.id);

    promise.then(() => {
      loadTransfers();
    }).catch(err => {
      alert('Action failed: ' + (err.message || ''));
    });
  };

  const getStatusBadge = (status) => {
    if (status === 'ACTIVE') return <span className="badge-mint">ACTIVE</span>;
    if (status === 'PAUSED') return <span className="badge-amber">PAUSED</span>;
    if (status === 'CANCELLED') return <span className="badge-coral">CANCELLED</span>;
    return <span className="badge-accent">{status}</span>;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      
      {error && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 rounded-xl border" style={{ borderColor: 'var(--border-danger)', background: 'var(--bg-danger-hover)', color: 'var(--text-danger)' }}>
          {error}
        </motion.div>
      )}

      {/* ── Main Content ── */}
      <div className="flex flex-col gap-6">
        
        {/* Create Schedule Form */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ background: '#141b27', border: '1px solid #1e2a3a', borderRadius: '16px', padding: '28px', boxShadow: '0 0 24px rgba(252,213,53,0.06)' }}
        >
          <div className="flex justify-between items-center mb-[20px]">
            <h2 style={{ fontSize: '16px', fontWeight: 500, color: '#f1f5f9' }}>Create New Schedule</h2>
            <button 
              type="button"
              onClick={loadTransfers} 
              className="px-4 py-1.5 rounded-lg font-bold transition-colors text-sm"
              style={{ background: 'rgba(252,213,53,0.1)', color: '#fcd535' }}
            >
              ↻ Refresh
            </button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>From Wallet</label>
              <select 
                value={selectedWalletId} 
                onChange={e => setSelectedWalletId(e.target.value)}
                className="w-full bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all"
              >
                {wallets.map(w => {
                  const sym = { USD: '$', EUR: '€', INR: '₹', GBP: '£', SEK: 'kr', AUD: 'A$' }[w.currency] || '$';
                  return (
                    <option key={w.id} value={w.id}>
                      {sym} {w.currency} Wallet — {w.availableBalance.toLocaleString('en-US', {minimumFractionDigits: 2})}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>To Recipient</label>
                {!foundUser ? (
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={searchQuery} 
                      onChange={e => setSearchQuery(e.target.value)} 
                      placeholder="Enter email or User ID" 
                      className="flex-1 bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all"
                      onKeyDown={e => { if(e.key === 'Enter') { e.preventDefault(); handleSearch(e); } }}
                    />
                    <button type="button" onClick={handleSearch} disabled={searching} className="px-4 rounded-lg flex items-center justify-center transition-colors" style={{ background: '#1e2a3a', color: '#fcd535' }}>
                      {searching ? <div className="spinner w-4 h-4" /> : '→'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between p-[10px_14px] bg-[#141b27] border border-[#1e2a3a] rounded-lg">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-white">{foundUser.fullName || foundUser.name || `User #${foundUser.id}`}</span>
                      <span className="text-xs text-[#94a3b8]">{foundUser.email || `ID: ${foundUser.id}`}</span>
                    </div>
                    <button type="button" onClick={() => {setFoundUser(null); setReceiverWalletId(''); setSearchQuery('');}} className="text-[#f87171] text-xs font-bold px-2 py-1 bg-[#f87171]/10 rounded">Clear</button>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>Amount</label>
                <input type="number" step="0.01" min="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className="w-full bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all" placeholder="0.00" />
              </div>
            </div>
            
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-1.5">
                <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>Note</label>
                <input type="text" placeholder="What's this for?" value={note} onChange={e => setNote(e.target.value)} className="w-full bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all" />
              </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-[#1e2a3a] mt-4">
              <div className="space-y-1.5">
                <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>Repeat Frequency</label>
                <select required value={scheduleType} onChange={e => setScheduleType(e.target.value)} className="w-full bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all">
                  <option value="ONCE">Once (one-time future transfer)</option>
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                </select>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>Start Date</label>
                  <input type="datetime-local" required value={startAt} onChange={e => setStartAt(e.target.value)} className="w-full bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all [color-scheme:dark]" />
                </div>
                <div className="space-y-1.5">
                  <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '6px', display: 'block' }}>End Date (Opt)</label>
                  <input type="datetime-local" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full bg-[#141b27] border border-[#1e2a3a] rounded-lg text-[#f1f5f9] p-[10px_14px] focus:outline-none focus:border-[#fcd535] focus:shadow-[0_0_0_3px_rgba(252,213,53,0.10)] transition-all [color-scheme:dark]" />
                </div>
              </div>
            </div>

            <div className="pt-4 mt-2">
              <button type="submit" disabled={isSubmitting} className="w-full transition-colors hover:opacity-90 disabled:opacity-50" style={{ background: '#fcd535', color: '#0c1117', fontWeight: 600, fontSize: '15px', borderRadius: '10px', padding: '14px' }}>
                {isSubmitting ? 'Scheduling...' : 'Schedule Transfer'}
              </button>
              {formMsg && (
                <div className={`mt-3 text-center text-sm font-bold ${formMsg === 'Transfer scheduled!' ? 'text-[#22d3a5]' : 'text-[#f87171]'}`}>
                  {formMsg}
                </div>
              )}
            </div>
          </form>
        </motion.div>

        {/* Schedules List */}
        <AnimatePresence>
          {showList && (
            <motion.div 
              initial={{ opacity: 0, height: 0, overflow: 'hidden' }}
              animate={{ opacity: 1, height: 'auto', overflow: 'visible' }}
              exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
            >
              <div 
                className="flex flex-col w-full"
                style={{ background: '#141b27', border: '1px solid #1e2a3a', borderRadius: '16px', padding: '28px', boxShadow: '0 0 24px rgba(252,213,53,0.06)' }}
              >
          <div className="flex items-center justify-between mb-5">
            <h2 style={{ fontSize: '16px', fontWeight: 500, color: '#f1f5f9' }}>Your Schedules</h2>
            <span style={{ background: 'rgba(252,213,53,0.15)', color: '#fcd535', border: '1px solid rgba(252,213,53,0.3)', borderRadius: '6px', fontSize: '11px', padding: '3px 8px' }}>
              {transfers.length} TOTAL
            </span>
          </div>
          
          <div className="flex-1 overflow-y-auto space-y-0 border border-[#1e2a3a] rounded-xl overflow-hidden">
            {loading ? (
              <div className="flex justify-center py-10"><div className="spinner"></div></div>
            ) : transfers.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-12 px-6">
                <div className="w-16 h-16 mx-auto mb-4 opacity-20 bg-slate-700 rounded-full flex items-center justify-center">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                </div>
                <div className="text-white text-[15px] font-medium mb-2">No scheduled transfers yet</div>
                <div className="text-[#94a3b8] text-[13px]">Set up recurring or one-time future transfers to automate your payments.</div>
              </div>
            ) : (
              <AnimatePresence>
                {transfers.map((t, idx) => {
                   const sym = { USD: '$', EUR: '€', INR: '₹', GBP: '£', SEK: 'kr', AUD: 'A$' }[t.currency] || '$';
                   return (
                  <motion.div 
                    key={t.id} 
                    initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ delay: idx * 0.05 }}
                    className="p-4 flex justify-between items-start" 
                    style={{ borderBottom: idx < transfers.length - 1 ? '1px solid #1e2a3a' : 'none', background: 'transparent' }}
                  >
                    <div className="space-y-2">
                       <div className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded inline-block" style={{
                         background: t.scheduleType === 'ONCE' ? 'rgba(34,211,165,0.15)' : t.scheduleType === 'WEEKLY' ? 'rgba(252,213,53,0.15)' : 'rgba(251,146,60,0.15)',
                         color: t.scheduleType === 'ONCE' ? '#22d3a5' : t.scheduleType === 'WEEKLY' ? '#fcd535' : '#fb923c'
                       }}>{t.scheduleType}</div>
                       <div>
                         <div className="font-bold text-white text-sm">To User #{t.receiverWalletId}</div>
                         {t.note && <div className="text-xs text-[#94a3b8]">Note: {t.note}</div>}
                       </div>
                    </div>
                    <div className="text-right flex flex-col justify-between items-end">
                       <div className="font-bold text-white text-lg">{sym}{fmt(t.amount)}</div>
                       <div className="text-xs text-[#94a3b8] mt-1 mb-3">Next: {new Date(t.nextRunAt).toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})}</div>
                       <button onClick={() => handleAction(t, 'cancel')} className="text-[#f87171] text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded border border-[#f87171]/40 hover:bg-[#f87171]/10 transition-colors">Cancel</button>
                    </div>
                  </motion.div>
                )})}
              </AnimatePresence>
            )}
          </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
