import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import * as api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function SendPage() {
  const toast = useToast();
  const { user } = useAuth();
  
  // Steps: 1=Find, 2=Amount, 3=Confirm, 4=Success
  const [step, setStep] = useState(1);
  
  // Step 1: Search
  const [searchMethod, setSearchMethod] = useState('email'); // email or id
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [foundUser, setFoundUser] = useState(null);
  
  // Step 2: Amount
  const [wallets, setWallets] = useState([]);
  const [loadingWallets, setLoadingWallets] = useState(true);
  const [selectedWalletId, setSelectedWalletId] = useState('');
  const [amount, setAmount] = useState('');
  
  // Step 3: Confirm
  const [sending, setSending] = useState(false);

  // Right column: Recent recipients & History
  const [recentRecipients, setRecentRecipients] = useState([]);
  const [transferHistory, setTransferHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    fetchWallets();
    if (user?.id) {
      try {
        const stored = JSON.parse(localStorage.getItem(`recentRecipients_${user.id}`) || '[]');
        setRecentRecipients(stored);
      } catch(e) {}
    }
  }, [user]);

  const fetchWallets = async () => {
    try {
      const data = await api.request('GET', '/api/wallets');
      setWallets(data || []);
      if (data && data.length > 0) {
        if (!selectedWalletId) setSelectedWalletId(data[0].id.toString());
        fetchTransferHistory(data);
      }
    } catch (e) {
      console.error('Failed to load wallets');
    } finally {
      setLoadingWallets(false);
    }
  };

  const fetchTransferHistory = async (userWallets) => {
    setLoadingHistory(true);
    try {
      let allEntries = [];
      for (const w of userWallets) {
        try {
          const data = await api.getLedger(w.id, 0, 20);
          if (data && data.content) {
            const transfers = data.content.filter(e => 
              e.description && e.description.toLowerCase().includes('transfer')
            ).map(e => ({ ...e, walletCurrency: w.currency }));
            allEntries = allEntries.concat(transfers);
          }
        } catch (err) {}
      }
      allEntries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setTransferHistory(allEntries.slice(0, 10));
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setSearching(true);
    setFoundUser(null);
    try {
      const u = await api.request('GET', `/api/auth/users/search?query=${encodeURIComponent(searchQuery)}`);
      setFoundUser(u);
      setStep(2); // Auto-advance to step 2 when found
    } catch (err) {
      toast.error('Recipient not found. Please check the ID or Email.');
    } finally {
      setSearching(false);
    }
  };

  const handleSetMax = () => {
    const w = wallets.find(w => w.id.toString() === selectedWalletId);
    if (w) setAmount(w.availableBalance.toString());
  };

  const handleSetAmount = (val) => {
    setAmount(val.toString());
  };

  const handleConfirmStep = (e) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    const w = wallets.find(w => w.id.toString() === selectedWalletId);
    if (w && parseFloat(amount) > w.availableBalance) {
      toast.error('Insufficient funds');
      return;
    }
    setStep(3);
  };

  const handleSend = async () => {
    if (!foundUser || !selectedWalletId || !amount) return;
    setSending(true);
    try {
      await api.request('POST', `/api/wallets/${selectedWalletId}/transfer-direct`, {
        destinationUserId: foundUser.id,
        amount: parseFloat(amount)
      });
      setStep(4);
      
      const newRecipient = {
        id: foundUser.id,
        name: foundUser.fullName || foundUser.name || 'Unknown',
        email: foundUser.email || '',
        initial: (foundUser.fullName || foundUser.name || '?').charAt(0).toUpperCase()
      };
      
      const existing = JSON.parse(localStorage.getItem(`recentRecipients_${user?.id}`) || '[]');
      const updated = [newRecipient, ...existing.filter(u => u.id !== newRecipient.id)].slice(0, 10);
      localStorage.setItem(`recentRecipients_${user?.id}`, JSON.stringify(updated));
      setRecentRecipients(updated);

      fetchWallets();
    } catch (err) {
      toast.error('Failed to send funds. ' + (err.message || 'Check your balance.'));
    } finally {
      setSending(false);
    }
  };

  const resetFlow = () => {
    setSearchQuery('');
    setFoundUser(null);
    setAmount('');
    setStep(1);
  };

  const handleSelectRecipient = (r) => {
    setFoundUser({ id: r.id, fullName: r.name, email: r.email });
    setSearchQuery(r.email || r.id.toString());
    setStep(2);
  };

  const selectedWallet = wallets.find(w => w.id.toString() === selectedWalletId);
  const isInsufficient = selectedWallet && amount && parseFloat(amount) > selectedWallet.availableBalance;

  // Render Step Indicator
  const renderStepIndicator = () => (
    <div className="flex items-center justify-between relative w-full">
      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-[2px]" style={{ background: 'var(--border-glass)' }} />
      
      {[1, 2, 3].map((num, idx) => {
        const labels = ['Find Recipient', 'Enter Amount', 'Confirm'];
        const isActive = step === num;
        const isPast = step > num || step === 4;
        
        let color = '#4b5563'; // muted
        let bg = 'var(--bg-glass-strong)';
        let border = 'var(--border-glass)';
        
        if (isActive) { color = '#fcd535'; border = '#fcd535'; }
        else if (isPast) { color = '#22d3a5'; border = '#22d3a5'; bg = 'rgba(34,211,165,0.1)'; }

        return (
          <div key={num} className="relative z-10 flex flex-col items-center">
            <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm mb-2 transition-colors"
                 style={{ background: bg, border: `1px solid ${border}`, color, boxShadow: isActive ? '0 0 16px rgba(252,213,53,0.2)' : 'none' }}>
              {isPast ? '' : num}
            </div>
            <span className="text-[10px] uppercase tracking-widest font-bold whitespace-nowrap" style={{ color: isActive ? '#fcd535' : 'var(--text-muted)' }}>
              {labels[idx]}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="w-full max-w-[1200px] mx-auto pb-12 pt-4">

      {/* Top Row: 3 Features (Full Width) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full mb-8">
        <div className="flex items-start gap-4 p-5 rounded-2xl transition-colors hover:bg-slate-800/40" style={{ border: '1px solid rgba(252,213,53,0.1)', background: 'linear-gradient(145deg, rgba(252,213,53,0.05) 0%, transparent 100%)' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(252,213,53,0.1)', border: '1px solid rgba(252,213,53,0.2)', color: '#fcd535', boxShadow: '0 0 12px rgba(252,213,53,0.15)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
          </div>
          <div>
            <p className="font-bold text-[15px] text-white">Instant</p>
            <p className="text-xs text-muted mt-1 leading-relaxed">Transfers settle immediately between wallets.</p>
          </div>
        </div>

        <div className="flex items-start gap-4 p-5 rounded-2xl transition-colors hover:bg-slate-800/40" style={{ border: '1px solid rgba(252,213,53,0.1)', background: 'linear-gradient(145deg, rgba(252,213,53,0.05) 0%, transparent 100%)' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 font-extrabold text-lg" style={{ background: 'rgba(252,213,53,0.1)', border: '1px solid rgba(252,213,53,0.2)', color: '#fcd535', boxShadow: '0 0 12px rgba(252,213,53,0.15)' }}>
            0%
          </div>
          <div>
            <p className="font-bold text-[15px] text-white">Zero commission fees</p>
            <p className="text-xs text-muted mt-1 leading-relaxed">We don't charge any fees for internal transfers.</p>
          </div>
        </div>

        <div className="flex items-start gap-4 p-5 rounded-2xl transition-colors hover:bg-slate-800/40" style={{ border: '1px solid rgba(252,213,53,0.1)', background: 'linear-gradient(145deg, rgba(252,213,53,0.05) 0%, transparent 100%)' }}>
          <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(252,213,53,0.1)', border: '1px solid rgba(252,213,53,0.2)', color: '#fcd535', boxShadow: '0 0 12px rgba(252,213,53,0.15)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <div>
            <p className="font-bold text-[15px] text-white">Secure</p>
            <p className="text-xs text-muted mt-1 leading-relaxed">End-to-end encrypted and ledger verified.</p>
          </div>
        </div>
      </div>

      <div className="w-full relative flex flex-col gap-4 mb-8">
        {step < 4 ? (
          <>
                {renderStepIndicator()}
                
                {/* Step 1: Find Recipient */}
                <div className={`transition-opacity duration-300 w-full ${step === 1 ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                  <div className="w-full" style={{ background: '#141b27', border: step === 1 ? '1px solid rgba(252,213,53,0.3)' : '1px solid #1e2a3a', borderRadius: '12px', padding: '24px', boxShadow: step === 1 ? '0 0 20px rgba(252,213,53,0.06)' : 'none' }}>
                    <div style={{ fontSize: '11px', fontWeight: 600, color: '#fcd535', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>
                      STEP 1 — FIND RECIPIENT
                    </div>
                    
                    {!foundUser ? (
                      <form onSubmit={handleSearch} className="space-y-3">
                        <div className="flex items-center gap-4 mb-2">
                          <button type="button" onClick={() => setSearchMethod('email')} className={`text-xs font-bold px-3 py-1.5 rounded-full ${searchMethod === 'email' ? 'bg-slate-800 text-white' : 'text-muted'}`}>By Email</button>
                          <button type="button" onClick={() => setSearchMethod('id')} className={`text-xs font-bold px-3 py-1.5 rounded-full ${searchMethod === 'id' ? 'bg-slate-800 text-white' : 'text-muted'}`}>By User ID</button>
                        </div>
                        
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={searchMethod === 'email' ? 'Enter recipient email...' : 'Enter User ID...'}
                            className="w-full rounded-xl py-3 pl-4 pr-16 text-sm focus:outline-none transition-all"
                            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-glass)', color: 'white', boxShadow: '0 0 0 1px transparent' }}
                            onFocus={e => e.currentTarget.style.boxShadow = '0 0 0 1px rgba(252,213,53,0.5)'}
                            onBlur={e => e.currentTarget.style.boxShadow = '0 0 0 1px transparent'}
                          />
                          <button
                            type="submit" disabled={searching || !searchQuery.trim()}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center transition-transform hover:scale-105 disabled:opacity-50"
                            style={{ background: '#fcd535', color: '#000' }}
                          >
                            {searching ? <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" /> : '→'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-black" style={{ background: '#fcd535' }}>
                            {foundUser.fullName.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-white">{foundUser.fullName}</p>
                            <p className="text-xs text-muted">{foundUser.email}</p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <button onClick={() => { setFoundUser(null); setStep(1); }} className="text-xs text-muted hover:text-white underline">Change</button>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-500/20">
                             Verified user
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 2: Enter Amount */}
                {step >= 2 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: step === 2 ? 1 : 0.4 }} className={`w-full transition-opacity duration-300 ${step > 2 ? 'pointer-events-none' : ''}`}>
                    <div className="w-full" style={{ background: '#141b27', border: step === 2 ? '1px solid rgba(252,213,53,0.3)' : '1px solid #1e2a3a', borderRadius: '12px', padding: '24px', boxShadow: step === 2 ? '0 0 20px rgba(252,213,53,0.06)' : 'none' }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#fcd535', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>
                        STEP 2 — ENTER AMOUNT
                      </div>
                      
                      <form onSubmit={handleConfirmStep} className="space-y-4">
                        <div>
                          <label style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8', letterSpacing: '1px', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>FROM WALLET</label>
                          <select
                            value={selectedWalletId}
                            onChange={(e) => setSelectedWalletId(e.target.value)}
                            className="w-full rounded-xl px-4 py-3 text-sm font-semibold focus:outline-none appearance-none cursor-pointer"
                            style={{ background: '#1e2a3a', border: '1px solid rgba(252,213,53,0.3)', color: '#f1f5f9', boxShadow: '0 0 0 1px transparent', backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23f7c948' stroke-width='2.5'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 14px center' }}
                            required
                          >
                            {loadingWallets ? (
                              <option>Loading wallets...</option>
                            ) : wallets.length === 0 ? (
                              <option>No wallets found</option>
                            ) : wallets.map(w => (
                              <option key={w.id} value={w.id}>
                                {w.currency} Wallet — {api.fmt(w.availableBalance)} {w.currency} available
                              </option>
                            ))}
                          </select>
                        </div>
                        
                        <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted">{selectedWallet?.currency}</span>
                          <input
                            type="number" step="0.01" min="0.01" value={amount} onChange={e => setAmount(e.target.value)}
                            className="w-full rounded-xl py-4 pl-16 pr-4 text-3xl font-extrabold focus:outline-none transition-colors"
                            style={{ background: 'var(--bg-input)', border: `1px solid ${isInsufficient ? '#ef4444' : 'var(--border-glass)'}`, color: isInsufficient ? '#ef4444' : 'white' }}
                            placeholder="0.00" autoFocus
                          />
                        </div>
                        
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-muted">Recipient gets: <span className="text-white font-bold">{amount || '0.00'} {selectedWallet?.currency}</span></span>
                          <span style={{ color: isInsufficient ? '#ef4444' : 'var(--text-muted)' }}>
                            Available balance: {api.fmt(selectedWallet?.availableBalance || 0)}
                          </span>
                        </div>
                        
                        <div className="flex gap-2 pt-2">
                          {[10, 50, 100, 250].map(val => {
                            const sym = { USD: '$', EUR: '€', INR: '₹', GBP: '£', SEK: 'kr', AUD: 'A$' }[selectedWallet?.currency] || '$';
                            return (
                              <button key={val} type="button" onClick={() => handleSetAmount(val)} className="flex-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-muted transition-colors">{sym}{val}</button>
                            );
                          })}
                          <button type="button" onClick={handleSetMax} className="flex-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition-colors">Max</button>
                        </div>
                        
                        {step === 2 && (
                          <button type="submit" disabled={!amount || isInsufficient} className="w-full mt-4 py-3 rounded-xl font-bold transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50" style={{ background: 'rgba(252,213,53,0.1)', color: '#fcd535', border: '1px solid rgba(252,213,53,0.3)' }}>
                            Continue
                          </button>
                        )}
                      </form>
                    </div>
                  </motion.div>
                )}

                {/* Step 3: Confirm */}
                {step === 3 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1 }} className="w-full transition-opacity duration-300">
                    <div className="w-full" style={{ background: '#141b27', border: '1px solid rgba(252,213,53,0.3)', borderRadius: '12px', padding: '24px', boxShadow: '0 0 20px rgba(252,213,53,0.06)' }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#fcd535', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>
                        STEP 3 — CONFIRM TRANSFER
                      </div>
                      
                      <div className="space-y-3 p-4 rounded-xl bg-black/20 border border-white/5">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted">From</span>
                          <span className="font-bold">{selectedWallet?.currency} Wallet</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted">To</span>
                          <span className="font-bold text-right">{foundUser?.fullName}<br/><span className="text-xs font-normal text-muted">{foundUser?.email}</span></span>
                        </div>
                        <div className="w-full h-[1px] bg-white/5 my-2" />
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted">Amount</span>
                          <span className="font-bold text-lg">{api.fmt(amount)} {selectedWallet?.currency}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted">Fee</span>
                          <span className="font-bold text-green-400">0.00</span>
                        </div>
                      </div>
                      
                      <button onClick={handleSend} disabled={sending} className="w-full py-4 mt-6 rounded-xl text-black font-extrabold flex justify-center items-center gap-2 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50" style={{ background: '#fcd535' }}>
                        {sending ? <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" /> : (
                          <>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            Send Now
                          </>
                        )}
                      </button>
                      <p className="text-center text-xs text-muted font-medium mt-4">Secured transfer · Instant settlement · Zero fees</p>
                    </div>
                  </motion.div>
                )}
              </>
            ) : (
              // Step 4: Success State
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center justify-center w-full text-center" style={{ minHeight: '400px' }}>
                <div className="relative mb-6">
                  <div className="absolute inset-0 rounded-full animate-ping" style={{ background: 'rgba(34,211,165,0.2)' }} />
                  <div className="w-20 h-20 rounded-full flex items-center justify-center relative z-10" style={{ background: '#22d3a5' }}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  </div>
                </div>
                <h2 className="text-2xl font-extrabold text-white mb-2">Transfer Successful!</h2>
                <p className="text-muted text-sm mb-8 max-w-sm">
                  You sent <span className="text-white font-bold">{api.fmt(amount)} {selectedWallet?.currency}</span> to <span className="text-white font-bold">{foundUser?.fullName}</span>. The funds are available immediately.
                </p>
                <div className="flex gap-4 w-full max-w-sm">
                  <button onClick={resetFlow} className="flex-1 py-3 rounded-xl font-bold text-sm transition-colors" style={{ background: 'transparent', border: '1px solid #fcd535', color: '#fcd535' }}>
                    Send Another
                  </button>
                  <a href="/ledger" className="flex-1 py-3 rounded-xl font-bold text-sm flex items-center justify-center text-black" style={{ background: '#fcd535' }}>
                    View in Ledger
                  </a>
                </div>
              </motion.div>
            )}
        </div>

        {/* Bottom Section: Side by Side Recent Recipients and Transfers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 w-full">
          
          {/* Recent Recipients */}
          <div className="rounded-[16px] p-6 flex flex-col w-full h-[380px]" style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)' }}>
            <h3 className="font-bold text-main mb-4 flex items-center gap-2 flex-shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fcd535" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              Recent Recipients
            </h3>
            
            {recentRecipients.length > 0 ? (
              <div className="overflow-y-auto flex-1 pr-2" style={{ scrollbarWidth: 'thin', scrollbarColor: '#fcd535 #1e2a3a' }}>
                <div className="flex flex-col">
                  {recentRecipients.filter(r => r.id !== user?.id).slice(0, 10).map((r, i) => (
                    <div key={i} className="flex items-center justify-between py-3 border-b last:border-b-0 cursor-pointer hover:bg-slate-800/50 transition-colors" style={{ borderColor: '#1e2a3a' }} onClick={() => handleSelectRecipient(r)}>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-black" style={{ background: '#fcd535' }}>{r.initial}</div>
                        <div>
                          <p className="text-sm font-bold text-white">{r.name}</p>
                          <p className="text-xs text-muted">{r.email}</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold" style={{ color: '#fcd535' }}>Send again →</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-6 px-4">
                <div className="w-16 h-16 mx-auto mb-3 opacity-20 bg-slate-700 rounded-full flex items-center justify-center">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                </div>
                <p className="text-sm text-muted">Your recent recipients will appear here after your first transfer.</p>
              </div>
            )}
          </div>

          {/* Transfer History */}
          <div className="rounded-[16px] p-6 flex flex-col w-full h-[380px]" style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)' }}>
            <h3 className="font-bold text-main mb-4 flex items-center gap-2 flex-shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22d3a5" strokeWidth="2.5"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
              Recent Transfers
            </h3>
          
          {loadingHistory ? (
            <div className="py-6 text-center text-sm text-muted">Loading history...</div>
          ) : transferHistory.length > 0 ? (
            <div className="overflow-y-auto flex-1 w-full">
              <div className="flex flex-col">
                {transferHistory.slice(0, 10).map((t, i) => {
                  const isCredit = t.entryType === 'CREDIT';
                  const sym = { USD: '$', EUR: '€', INR: '₹', GBP: '£', SEK: 'kr', AUD: 'A$' }[t.walletCurrency] || '$';
                  const desc = t.description.length > 40 ? t.description.substring(0, 40) + '...' : t.description;
                  const d = new Date(t.createdAt);
                  const formattedDate = d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
                  return (
                    <div key={i} className="flex items-center justify-between py-4 border-b last:border-b-0 hover:bg-slate-800/50 transition-colors px-2" style={{ borderColor: '#1e2a3a' }}>
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm" style={{ background: isCredit ? 'rgba(34,211,165,0.1)' : 'rgba(246,70,93,0.1)', color: isCredit ? '#22d3a5' : '#f6465d' }}>
                          {isCredit ? '↓' : '↑'}
                        </div>
                        <div>
                          <p className="text-[15px] font-bold text-white" title={t.description}>{desc}</p>
                          <p className="text-xs text-muted mt-0.5">{formattedDate}</p>
                        </div>
                      </div>
                      <span className="text-[15px] font-bold font-mono" style={{ color: isCredit ? '#22d3a5' : '#f6465d' }}>
                        {isCredit ? '+' : '-'}{sym}{api.fmt(t.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-center py-8 px-4">
              <div className="w-16 h-16 mx-auto mb-3 opacity-20 bg-slate-700 rounded-full flex items-center justify-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <p className="text-sm text-muted">Your transfer history will appear here.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
