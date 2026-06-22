import { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import EmptyState from '../components/EmptyState';
import QuickConvert from '../components/QuickConvert';

// --- UTILS ---
const CURRENCY_SYMBOLS = { USD: '$', EUR: '€', INR: '₹', GBP: '£', SEK: 'kr', JPY: '¥', AUD: 'A$', CAD: 'C$', CHF: 'Fr', AED: 'د.إ' };
const getSymbol = (c) => CURRENCY_SYMBOLS[c] || c;

const formatRelativeTime = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now - date) / 1000);
  if (diffInSeconds < 60) return `${diffInSeconds} secs ago`;
  const diffInMins = Math.floor(diffInSeconds / 60);
  if (diffInMins < 60) return `${diffInMins} mins ago`;
  const diffInHours = Math.floor(diffInMins / 60);
  if (diffInHours < 24) return `${diffInHours} hr${diffInHours > 1 ? 's' : ''} ago`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays === 1) return `yesterday`;
  return `${diffInDays} days ago`;
};

function useCountUp(target, duration = 1200) {
  const [value, setValue] = useState(0);
  const rafRef = useRef(null);

  useEffect(() => {
    if (target === 0) { setValue(0); return; }
    const start = performance.now();
    const animate = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return value;
}

// --- COMPONENTS ---

function StatCard({ delay, icon, label, value, sub, isNumeric, iconBg, iconGlow, valueClass, sparklineColor }) {
  const numericTarget = isNumeric ? parseFloat(value) || 0 : 0;
  const counted = useCountUp(numericTarget, 1000);

  const displayValue = isNumeric
    ? `${counted >= 1000 ? counted.toLocaleString('en-US', { maximumFractionDigits: 2 }) : counted.toFixed(counted % 1 !== 0 ? 2 : 0)}`
    : value;

  const points = [...Array(20)].map((_, i) => `${i * 5},${Math.random() * 20 + 5}`).join(' ');

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl p-5 flex items-center gap-4 relative overflow-hidden group cursor-default w-full"
      style={{
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(16px)',
        border: '1px solid var(--border-glass)',
        boxShadow: 'var(--shadow-md)',
        transition: 'box-shadow 0.3s ease',
      }}
      onMouseEnter={e => e.currentTarget.style.boxShadow = `var(--shadow-md)`}
      onMouseLeave={e => e.currentTarget.style.boxShadow = 'var(--shadow-sm)'}
    >
      {sparklineColor && (
        <svg className="absolute right-0 bottom-0 w-32 h-16 opacity-20 transition-opacity duration-300 group-hover:opacity-40" viewBox="0 0 100 30" preserveAspectRatio="none">
          <path d={`M0,30 L0,20 L${points} L100,20 L100,30 Z`} fill={`url(#sparkline-grad-${sparklineColor.replace('#', '')})`} />
          <polyline points={`0,20 ${points} 100,20`} fill="none" stroke={sparklineColor} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
          <defs>
            <linearGradient id={`sparkline-grad-${sparklineColor.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={sparklineColor} stopOpacity="1" />
              <stop offset="100%" stopColor={sparklineColor} stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      )}

      <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-xl font-bold relative z-10" style={{ background: iconBg || 'var(--border-focus)', boxShadow: iconGlow ? `0 0 16px ${iconGlow}` : undefined, color: 'var(--text-main)' }}>
        {icon}
      </div>
      <div className="relative z-10 min-w-0">
        <p className="text-xs font-semibold uppercase tracking-widest mb-1 truncate" style={{ color: 'var(--text-muted)' }}>{label}</p>
        <p className={`text-2xl font-extrabold font-mono leading-none mb-1 truncate ${valueClass || 'text-main'}`}>{displayValue}</p>
        <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{sub}</p>
      </div>
    </motion.div>
  );
}

const COLORS = ['#6366f1', '#a855f7', '#0ecb81', '#f97316', '#ec4899', '#0ea5e9', '#eab308'];

const listVariants = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const rowVariants = { hidden: { opacity: 0, x: -12 }, show: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 350, damping: 28 } } };

export default function DashboardPage() {
  const [stats, setStats] = useState({ wallets: 0, currencies: 0, health: 'Checking' });
  const [wallets, setWallets] = useState([]);
  const [portfolioData, setPortfolioData] = useState([]);

  const [tradeSummary, setTradeSummary] = useState({ activeTradesCount: 0, pendingEscrowCount: 0, thirtyDayVolumeUsd: 0 });
  const [trades, setTrades] = useState([]);
  const [ledgers, setLedgers] = useState([]);
  const [usdRates, setUsdRates] = useState({});
  const [loading, setLoading] = useState(true);
  
  const toast = useToast();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  useEffect(() => { loadDashboard(); }, []);

  async function loadDashboard() {
    setLoading(true);
    let walletOk = false, tradeOk = false, ledgerOk = true, authOk = true;
    try {
      if (isAdmin) {
        const [w, l] = await Promise.all([
          api.getAllWallets().then(r => { walletOk = true; return r; }).catch(() => []),
          api.getGlobalAudit(0, 5).then(r => { ledgerOk = true; return r.content || []; }).catch(() => []),
          api.getMetricsUsers().then(() => { authOk = true; }).catch(() => { authOk = false; })
        ]);
        setWallets(w.slice(0, 10));
        setLedgers(l);
        const currs = new Set(w.map(x => x.currency));
        setStats({ wallets: w.length, currencies: currs.size, health: (walletOk && ledgerOk && authOk) ? 'Live' : 'Degraded' });
      } else {
        const [w, t, usdRates, summary] = await Promise.all([
          api.getWallets().then(r => { walletOk = true; return r; }).catch(() => []),
          api.getMyTrades(0, 5).then(r => { tradeOk = true; return r.content || []; }).catch(() => ({ content: [] })),
          api.getOracleRates('USD').then(r => { const rates = r.rates || {}; setUsdRates(rates); return rates; }).catch(() => ({})),
          api.getTradeSummary().catch(() => ({ activeTradesCount: 0, pendingEscrowCount: 0, thirtyDayVolumeUsd: 0 }))
        ]);
        
        const userW = (w || []).filter(x => !x.systemWallet);
        const currs = new Set(userW.map(x => x.currency));
        
        const pData = userW.filter(x => Number(x.availableBalance) > 0).map(wallet => {
            const rate = usdRates[wallet.currency] || 1;
            const usdValue = Number(wallet.availableBalance) / rate;
            return { name: wallet.currency, value: parseFloat(usdValue.toFixed(2)), originalBalance: wallet.availableBalance };
        }).sort((a, b) => b.value - a.value);

        setWallets(userW);
        setPortfolioData(pData);
        setTrades(t || []);
        setTradeSummary(summary);
        setStats({ wallets: userW.length, currencies: currs.size, health: (walletOk && tradeOk) ? 'Live' : 'Degraded' });
      }
    } catch (err) {
      toast.error(err.message);
      setStats(prev => ({ ...prev, health: 'Offline' }));
    } finally {
      setLoading(false);
    }
  }


  const isLive = stats.health === 'Live';

  if (loading) return <div className="page-loader"><div className="spinner" /></div>;

  return (
    <div className="space-y-4 pb-10">
      {/* ── WALLETS ROW ── */}
      <div className="flex gap-4">
        {isAdmin ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
            <StatCard delay={0.05} icon="◈" label="Platform Wallets" value={stats.wallets} sub={`across ${stats.currencies} currencies`} isNumeric iconBg="var(--bg-hover)" iconGlow="var(--border-focus)" sparklineColor="var(--color-accent)" />
            <StatCard delay={0.12} icon="⊕" label="Currencies Active" value={stats.currencies} sub={`of ${api.CURRENCIES.length} available`} isNumeric iconBg="rgba(0,255,163,0.1)" iconGlow="rgba(0,255,163,0.3)" sparklineColor="#0ecb81" />
            <StatCard delay={0.26} icon="●" label="Platform Status" value={stats.health} sub={isLive ? 'all systems operational' : 'one or more services down'} iconBg={isLive ? 'rgba(0,255,163,0.1)' : 'rgba(255,71,87,0.1)'} iconGlow={isLive ? 'rgba(0,255,163,0.5)' : 'rgba(255,71,87,0.5)'} sparklineColor={isLive ? '#0ecb81' : '#f6465d'} />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
            <div className="xl:col-span-3 overflow-hidden relative">
              <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory flex-nowrap w-full pb-2">
                {wallets.map((w, i) => (
                  <div key={w.id} className="w-full sm:w-[calc(50%-8px)] xl:w-[calc(33.333%-10.66px)] flex-shrink-0 snap-start">
                    <StatCard delay={0.05 + Math.min(i, 3) * 0.05} icon={getSymbol(w.currency)} label={`${w.currency} Balance`} value={w.availableBalance} isNumeric sub={`Wallet #${w.id}`} iconBg="var(--bg-hover)" iconGlow="var(--border-focus)" sparklineColor="var(--color-accent)" />
                  </div>
                ))}
              </div>
              {/* Fade out edge for scroll indication */}
              {wallets.length > 3 && (
                <div className="absolute right-0 top-0 bottom-0 w-12 pointer-events-none" style={{ background: 'linear-gradient(to right, transparent, var(--bg-main))' }} />
              )}
            </div>
            
            <div className="xl:col-span-1">
              <StatCard delay={0.26} icon="●" label="System Status" value={stats.health} sub={isLive ? 'all systems operational' : 'one or more services down'} iconBg={isLive ? 'rgba(0,255,163,0.1)' : 'rgba(255,71,87,0.1)'} iconGlow={isLive ? 'rgba(0,255,163,0.5)' : 'rgba(255,71,87,0.5)'} sparklineColor={isLive ? '#0ecb81' : '#f6465d'} />
            </div>
          </div>
        )}
      </div>


      {/* ── STAT TILES ROW ── */}
      {!isAdmin && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x" style={{ background: '#141b27', border: '1px solid #1e2a3a', borderRadius: '12px', borderColor: '#1e2a3a' }}>
          <div className="flex-1 p-6 flex flex-col items-center justify-center">
             <div className="text-[32px] font-semibold mb-1 font-mono" style={{ color: '#fcd535' }}>{tradeSummary.activeTradesCount}</div>
             <div className="text-[12px] uppercase tracking-widest" style={{ color: '#94a3b8' }}>Active Trades</div>
          </div>
          <div className="flex-1 p-6 flex flex-col items-center justify-center">
             <div className="text-[32px] font-semibold mb-1 font-mono" style={{ color: '#fb923c' }}>{tradeSummary.pendingEscrowCount}</div>
             <div className="text-[12px] uppercase tracking-widest" style={{ color: '#94a3b8' }}>Pending Escrow</div>
          </div>
          <div className="flex-1 p-6 flex flex-col items-center justify-center">
             <div className="text-[32px] font-semibold mb-1 font-mono" style={{ color: '#22d3a5' }}>${api.fmt(tradeSummary.thirtyDayVolumeUsd || 0)}</div>
             <div className="text-[12px] uppercase tracking-widest" style={{ color: '#94a3b8' }}>30-Day Volume</div>
          </div>
        </motion.div>
      )}

      {/* ── ASSET ALLOCATION & QUICK CONVERT ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {!isAdmin && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass rounded-2xl p-5 lg:col-span-2 flex flex-col min-h-[320px]">
              <h3 className="font-bold text-sm text-main mb-4 px-2">Asset Allocation (USD)</h3>
              {portfolioData.length > 0 ? (
                <div className="flex-1 flex flex-col px-2 py-4 custom-scrollbar" style={{ maxHeight: '250px', overflowY: 'auto' }}>
                    {portfolioData.map((item) => {
                        const totalPortfolioValue = portfolioData.reduce((sum, i) => sum + i.value, 0);
                        const percentage = totalPortfolioValue > 0 ? ((item.value / totalPortfolioValue) * 100).toFixed(1) : 0;
                        const colorIndex = item.name ? (Math.abs([...item.name].reduce((acc, char) => (acc * 31) + char.charCodeAt(0), 0))) % COLORS.length : 0;
                        const color = COLORS[colorIndex];
                        return (
                            <div key={item.name} className="mb-6 last:mb-0">
                                <div className="flex justify-between items-end mb-2">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-3 h-3 rounded-full shadow-lg" style={{ backgroundColor: color, boxShadow: `0 0 10px ${color}80` }}></div>
                                        <span className="font-bold text-base text-main tracking-wide">{item.name}</span>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-base font-bold font-mono tracking-tight text-main">{api.fmt(item.originalBalance)} {item.name}</div>
                                        <div className="text-[11px] font-semibold tracking-wider uppercase mt-0.5 text-muted">{percentage}% • ${item.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                    </div>
                                </div>
                                <div className="w-full rounded-full h-3 overflow-hidden relative" style={{ background: 'var(--bg-hover)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.2)' }}>
                                    <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} className="h-full rounded-full relative" style={{ backgroundColor: color, boxShadow: `0 0 12px ${color}80` }}>
                                        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)' }}></div>
                                    </motion.div>
                                </div>
                            </div>
                        );
                    })}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 rounded-2xl mt-2 relative overflow-hidden" style={{ background: 'var(--bg-glass-strong)', border: '1px solid var(--border-glass)' }}>
                   <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ background: 'radial-gradient(circle at center, var(--color-accent) 0%, transparent 60%)' }}></div>
                   <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-5 relative z-10" style={{ background: 'linear-gradient(135deg, var(--bg-hover) 0%, var(--bg-main) 100%)', boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.1), 0 8px 16px rgba(0,0,0,0.2)' }}>
                     <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                       <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="var(--color-accent)" strokeWidth="1.5"/>
                       <path d="M16.5 14.5L13.5 11.5L10.5 13.5L7.5 10.5" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                       <path d="M16.5 10.5V14.5H12.5" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                     </svg>
                   </div>
                   <h4 className="text-xl font-bold mb-3 relative z-10 text-main">Unlock Insights</h4>
                   <p className="text-sm text-center mb-8 max-w-sm relative z-10 leading-relaxed text-muted">Your portfolio allocation will visualize here automatically once you fund your first wallet and start trading.</p>
                   <button className="btn-glow py-3 px-8 text-sm font-semibold relative z-10 transition-transform hover:scale-105" onClick={() => navigate('/wallets')}>Fund Your Wallet</button>
                </div>
              )}
          </motion.div>
        )}
        {!isAdmin && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.4 }} className="lg:col-span-1">
            <QuickConvert wallets={wallets} />
          </motion.div>
        )}
      </div>

      {/* ── RECENT TRADES FEED & ADMIN LISTS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {isAdmin ? (
          <>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="glass rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border-glass)' }}>
                <h3 className="font-bold text-sm text-main">All Platform Wallets</h3>
                <button className="btn-ghost-glow text-xs px-3 py-1.5" onClick={() => navigate('/wallets')}>View All →</button>
              </div>
              <div className="p-3">
                {wallets.length ? (
                  <motion.ul variants={listVariants} initial="hidden" animate="show" className="space-y-1">
                    {wallets.slice(0, 5).map(w => (
                      <motion.li key={w.id} variants={rowVariants} className="flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-200" style={{ cursor: 'default' }} whileHover={{ background: 'var(--bg-hover)' }}>
                        <span className="text-sm text-main">{w.currency} <span className="text-muted">({api.currName(w.currency)})</span><span className="ml-2 text-xs text-accent">User #{w.userId}</span></span>
                        <span className="font-mono text-sm font-semibold text-accent">{api.fmt(w.availableBalance)}</span>
                      </motion.li>
                    ))}
                  </motion.ul>
                ) : <EmptyState title="No Platform Wallets" message="No users have created wallets yet." />}
              </div>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.38 }} className="glass rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border-glass)' }}>
                <h3 className="font-bold text-sm text-main">Global Ledger (Recent)</h3>
                <button className="btn-ghost-glow text-xs px-3 py-1.5" onClick={() => navigate('/ledger')}>View All →</button>
              </div>
              <div className="p-3">
                {ledgers.length ? (
                  <motion.ul variants={listVariants} initial="hidden" animate="show" className="space-y-1">
                    {ledgers.map(l => (
                      <motion.li key={l.id} variants={rowVariants} className="flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-200" whileHover={{ background: 'var(--bg-hover)' }}>
                        <span className="text-sm text-main">{l.transactionType} <span className="text-muted">({l.currency})</span></span>
                        <span className={parseFloat(l.amount) > 0 ? "text-emerald-400 font-mono font-semibold text-sm" : "text-rose-400 font-mono font-semibold text-sm"}>{parseFloat(l.amount) > 0 ? '+' : ''}{api.fmt(l.amount)}</span>
                      </motion.li>
                    ))}
                  </motion.ul>
                ) : <div className="text-center py-8 text-sm text-muted">No ledger entries</div>}
              </div>
            </motion.div>
          </>
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.38 }} className="glass rounded-2xl overflow-hidden lg:col-span-2">
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border-glass)' }}>
              <h3 className="font-bold text-sm text-main">Recent Trades</h3>
              <button className="btn-ghost-glow text-xs px-3 py-1.5" onClick={() => navigate('/trades')}>View All →</button>
            </div>
            <div className="p-3">
              {trades.length ? (
                <motion.ul variants={listVariants} initial="hidden" animate="show" className="space-y-1">
                  {trades.map((t, idx) => {
                    const state = t.state?.toLowerCase();
                    const badgeClass = state === 'completed' || state === 'settled' ? 'badge-mint' : state === 'open' ? 'badge-accent' : 'badge-amber';
                    const amountSymbol = getSymbol(t.sellCurrency);
                    
                    return (
                      <motion.li key={t.id} variants={rowVariants} className="flex items-center px-4 py-3 rounded-xl transition-all duration-200 relative gap-4" whileHover={{ background: 'var(--bg-hover)' }}>
                        <div className="w-8 flex justify-center flex-shrink-0">
                          {idx === 0 ? (
                            <span className="relative flex h-2.5 w-2.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                            </span>
                          ) : null}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-bold text-main block">
                            {t.sellCurrency} <span className="opacity-60 font-normal mx-1">→</span> {t.buyCurrency}
                          </span>
                        </div>
                        
                        <div className="flex-1 min-w-0 flex flex-col items-center">
                          <span className="font-mono text-sm font-bold text-main">
                            {api.fmt(t.sellAmount)} {t.sellCurrency}
                          </span>
                          {t.sellCurrency !== 'USD' && (
                            <span className="text-xs text-muted font-mono mt-0.5">
                              ≈ ${api.fmt((t.sellAmount / (usdRates[t.sellCurrency] || 1)).toFixed(2))} USD
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 text-center">
                          <span className="text-xs text-muted whitespace-nowrap">
                            {formatRelativeTime(t.createdAt)}
                          </span>
                        </div>
                        
                        <div className="w-24 flex justify-end flex-shrink-0">
                          <span className={badgeClass}>{t.state === 'PARTIALLY_FILLED' ? 'PART FILLED' : t.state}</span>
                        </div>
                      </motion.li>
                    );
                  })}
                </motion.ul>
              ) : (
                <EmptyState 
                  title="No trades yet — visit the Marketplace to get started"
                  message=""
                  action={<button className="btn-glow w-full sm:w-auto" onClick={() => navigate('/marketplace')}>Marketplace</button>}
                />
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
