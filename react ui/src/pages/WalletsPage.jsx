import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';
import Modal, { useModal } from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import DepositModal from '../components/DepositModal';

const CURRENCY_ICONS = {
  USD: '$', EUR: '€', GBP: '£', JPY: '¥', INR: '₹',
  BTC: '₿',   ETH: 'Ξ',   AUD: 'A$', CAD: 'C$', CHF: 'CHF',
  CNY: '¥', HKD: 'HK$', NZD: 'NZ$', SEK: 'kr', KRW: '₩',
  SGD: 'S$', NOK: 'kr', MXN: '$', RUB: '₽', ZAR: 'R',
  TRY: '₺', BRL: 'R$', AED: 'د.إ', SAR: '﷼', MYR: 'RM',
};

const CURRENCY_COLORS = [
  '#fcd535', '#0ecb81', '#0ea5e9', '#ec4899', '#f97316', '#a855f7', '#10b981', '#6366f1'
];

const SearchIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

export default function WalletsPage() {
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const toast = useToast();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const createModal = useModal();
  const depositModal = useModal();
  const withdrawModal = useModal();

  const [newCurrency, setNewCurrency] = useState('USD');
  const [txAmount, setTxAmount] = useState('');

  useEffect(() => { loadWallets(); }, []);

  async function loadWallets() {
    setLoading(true);
    try {
      const data = isAdmin ? await api.getAllWallets() : await api.getWallets();
      setWallets((data || []).filter(w => !w.systemWallet));
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  }

  async function handleCreateWallet(e) {
    e.preventDefault();
    try {
      await api.createWallet(newCurrency);
      toast.success(`${newCurrency} wallet created!`);
      createModal.close();
      loadWallets();
    } catch (err) { toast.error(err.message); }
  }

  async function handleWithdraw(e) {
    e.preventDefault();
    const dest = e.target.elements.dest.value;
    if (!dest) {
      document.getElementById('dest-error').textContent = 'Destination is required';
      return;
    }
    try {
      await api.withdraw(withdrawModal.modalData.id, parseFloat(txAmount));
      toast.success('Withdrawal successful!');
      withdrawModal.close(); setTxAmount('');
      loadWallets();
    } catch (err) { toast.error(err.message); }
  }

  if (loading) return <div className="page-loader"><div className="spinner" /></div>;

  const containerVariants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.07 } },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 24, scale: 0.96 },
    show:   { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 300, damping: 28 } },
    exit:   { opacity: 0, scale: 0.94, transition: { duration: 0.15 } },
  };

  // Filter wallets by currency code or currency name (case insensitive)
  const filteredWallets = wallets.filter(w => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const currencyMatch = w.currency?.toLowerCase().includes(q);
    const nameMatch = (api.currName(w.currency) || '').toLowerCase().includes(q);
    const idMatch = isAdmin ? w.id?.toString().includes(q) : false;
    return currencyMatch || nameMatch || idMatch;
  });

  const totalBalance = wallets.length;

  return (
    <div className="space-y-6 pb-[40px]">

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--bg-accent-gradient)', boxShadow: 'var(--shadow-glow)' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
                <rect x="2" y="7" width="20" height="14" rx="3"/>
                <path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/>
                <line x1="12" y1="12" x2="12" y2="16"/>
                <line x1="10" y1="14" x2="14" y2="14"/>
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-bold text-main">My Wallets</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {totalBalance} wallet{totalBalance !== 1 ? 's' : ''} active {isAdmin && '· Global View'}
              </p>
            </div>
          </div>
        </div>

        {!isAdmin && (
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            className="btn-glow flex items-center gap-2"
            onClick={() => createModal.open()}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            New Wallet
          </motion.button>
        )}
      </div>

      {/* ── Search bar ── */}
      <div className="relative" style={{ maxWidth: '400px' }}>
        <div
          className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: 'var(--text-muted)' }}
        >
          <SearchIcon />
        </div>
        <input
          type="text"
          placeholder={isAdmin ? 'Search by currency, name or wallet ID…' : 'Search by currency or name (e.g. INR, Rupee)…'}
          className="input-glow text-sm w-full"
          style={{ paddingLeft: '2.4rem' }}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {search && (
          <button
            className="absolute right-3 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
            onClick={() => setSearch('')}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        )}
      </div>

      {/* ── Wallet Grid ── */}
      <AnimatePresence mode="wait">
        {filteredWallets.length ? (
          <motion.div
            key="grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch"
            variants={containerVariants}
            initial="hidden"
            animate="show"
          >
            {filteredWallets.map((w, i) => {
              const wColor = CURRENCY_COLORS[i % CURRENCY_COLORS.length];
              const icon = CURRENCY_ICONS[w.currency] || '$';

              return (
                <motion.div
                  key={w.id}
                  variants={cardVariants}
                  layout
                  whileHover={{ y: -5, boxShadow: '0 0 28px rgba(252,213,53, 0.18)', backgroundColor: '#1a2333' }}
                  className="rounded-2xl overflow-hidden relative cursor-default h-full flex flex-col"
                  style={{
                    background: '#141b27',
                    border: '1px solid #1e2a3a',
                    boxShadow: '0 0 18px rgba(252,213,53, 0.08)',
                    transition: 'all 0.3s ease',
                  }}
                >
                  <div className="h-[2px] w-full" style={{ background: 'linear-gradient(to right, #fcd535, #fb923c)' }} />

                  <div className="p-5 flex-1 flex flex-col gap-4">
                    {/* Currency header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0"
                          style={{
                            background: 'var(--bg-hover)',
                            border: '1px solid var(--border-glass)',
                          }}
                        >
                          {icon}
                        </div>
                        <div>
                          <p className="font-bold text-base text-main leading-tight">{w.currency}</p>
                          <p className="text-xs leading-tight" style={{ color: 'var(--text-muted)' }}>{api.currName(w.currency)}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className="text-xs font-mono px-2 py-0.5 rounded-md"
                          style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}
                        >
                          W#{w.id}
                        </span>
                        {isAdmin && (
                          <span className="block text-xs font-semibold mt-1" style={{ color: 'var(--text-muted)' }}>User #{w.userId}</span>
                        )}
                      </div>
                    </div>

                    {/* Divider */}
                    <div style={{ height: '1px', background: 'var(--bg-hover)' }} />

                    {/* Balance */}
                    <div>
                      <p className="text-[0.65rem] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>
                        Available Balance
                      </p>
                      <p
                        className="font-mono text-3xl font-extrabold leading-tight"
                        style={{
                          color: 'var(--text-main)',
                          letterSpacing: '-0.01em',
                        }}
                      >
                        {Number(w.availableBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-xs mt-0.5 font-semibold" style={{ color: 'var(--text-muted)' }}>{w.currency}</p>
                    </div>

                    {/* Status badge */}
                    {w.active === false && (
                      <div
                        className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg"
                        style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}
                      >
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-400" />
                        Frozen
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex gap-2 pt-1 mt-auto">
                      {!isAdmin && (
                        <>
                          <motion.button
                            whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                            className="btn-deposit-themed flex-1 text-xs py-2 rounded-xl"
                            onClick={() => { setTxAmount(''); depositModal.open(w); }}
                          >
                            ↓ Deposit
                          </motion.button>
                          <motion.button
                            whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                            className="btn-withdraw-themed flex-1 text-xs py-2 rounded-xl"
                            onClick={() => { setTxAmount(''); withdrawModal.open(w); }}
                          >
                            ↑ Withdraw
                          </motion.button>
                        </>
                      )}
                      <motion.button
                        whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                        className="btn-ghost-glow text-xs py-2 px-3 rounded-xl flex-1"
                        onClick={() => navigate(`/ledger?wallet=${w.id}`)}
                      >
                        History
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {search ? (
              <EmptyState 
                title="No Wallets Found"
                message={<>No wallet matches "<span className="text-main">{search}</span>"</>}
                action={
                  <button
                    className="mt-4 text-xs font-semibold text-accent hover:opacity-80 transition-opacity"
                    onClick={() => setSearch('')}
                  >
                    Clear search
                  </button>
                }
              />
            ) : (
              <EmptyState 
                title="No wallets yet"
                message="Create your first wallet to start managing your finances"
                action={<button className="btn-glow" onClick={() => createModal.open()}>Create Wallet</button>}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Modals ── */}
      <Modal isOpen={createModal.isOpen} onClose={createModal.close} title="Create New Wallet">
        <form onSubmit={handleCreateWallet} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Currency</label>
            <select
              value={newCurrency}
              onChange={e => setNewCurrency(e.target.value)}
              className="modal-input-glow"
            >
              {api.CURRENCIES.map(c => <option key={c} value={c}>{c} — {api.currName(c)}</option>)}
            </select>
          </div>
          
          <div className="mt-4 p-5 rounded-2xl" style={{ background: '#141b27', border: '1px solid #1e2a3a', boxShadow: '0 0 18px rgba(252,213,53, 0.08)' }}>
             <div className="flex items-center gap-3 mb-4">
               <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0" style={{ background: '#1a2333', border: '1px solid #1e2a3a' }}>
                 {CURRENCY_ICONS[newCurrency] || '$'}
               </div>
               <div>
                 <p className="font-bold text-base text-main leading-tight">{newCurrency}</p>
                 <p className="text-xs leading-tight" style={{ color: 'var(--text-muted)' }}>{api.currName(newCurrency)}</p>
               </div>
             </div>
             <div>
               <p className="text-[0.65rem] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--text-muted)' }}>Starting Balance</p>
               <p className="font-mono text-3xl font-extrabold leading-tight text-main tracking-tight">0.00</p>
               <p className="text-xs mt-0.5 font-semibold" style={{ color: 'var(--text-muted)' }}>{newCurrency}</p>
             </div>
          </div>
          <motion.button
            type="submit"
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            className="btn-deposit-themed w-full"
          >
            Create Wallet
          </motion.button>
        </form>
      </Modal>

      <DepositModal 
        isOpen={depositModal.isOpen} 
        onClose={depositModal.close} 
        wallet={depositModal.modalData} 
        onSuccess={loadWallets}
      />

      <Modal isOpen={withdrawModal.isOpen} onClose={withdrawModal.close} title={`Withdraw ${withdrawModal.modalData?.currency || ''}`}>
        <form onSubmit={handleWithdraw} className="space-y-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>Amount</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
                {CURRENCY_ICONS[withdrawModal.modalData?.currency] || '$'}
              </span>
                <input
                  type="number" step="0.01" min="0.01" placeholder="0.00"
                  value={txAmount} onChange={e => setTxAmount(e.target.value)} required
                  className="modal-input-glow pl-9 font-mono"
                />
            </div>
            <div className="text-right mt-1">
              <span className="text-[10px] font-semibold tracking-wide uppercase" style={{ color: 'var(--text-muted)' }}>
                Available: {Number(withdrawModal.modalData?.availableBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {withdrawModal.modalData?.currency}
              </span>
            </div>
          </div>
          
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
              Destination {['BTC', 'ETH'].includes(withdrawModal.modalData?.currency) ? 'Address' : 'Bank Account'}
            </label>
            <input
              id="withdraw-dest"
              name="dest"
              type="text" 
              placeholder={['BTC', 'ETH'].includes(withdrawModal.modalData?.currency) ? "e.g. 0x123...abc" : "Enter IBAN or account number"}
              className="modal-input-glow text-sm font-mono"
              onChange={() => document.getElementById('dest-error').textContent = ''}
            />
            <p id="dest-error" className="text-red-500 text-xs mt-1 font-semibold"></p>
            <p className="text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>
              Format: 14-34 digits for IBAN or local account number.
            </p>
          </div>

          <motion.button
            type="submit"
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            className="btn-withdraw-themed w-full text-sm font-bold py-3 mt-2 rounded-xl"
          >
            ↑ Confirm Withdrawal
          </motion.button>
        </form>
      </Modal>
    </div>
  );
}
