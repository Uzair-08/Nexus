import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';

export default function RatesPage() {
  const [base, setBase] = useState('USD');
  const [rates, setRates] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [selectedCurrency, setSelectedCurrency] = useState(null);
  const [timeRange, setTimeRange] = useState('7d');
  const [trendData, setTrendData] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const toast = useToast();

  const PAGE_SIZE = 24;
  const bases = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CHF', 'AUD', 'CAD'];

  useEffect(() => { setCurrentPage(1); loadRates(); }, [base]);

  useEffect(() => {
    if (selectedCurrency && rates[selectedCurrency]) {
      setTrendData(generateTrendData(rates[selectedCurrency], timeRange));
    }
  }, [selectedCurrency, timeRange, rates]);

  function generateTrendData(currentRate, range) {
    const data = [];
    const now = new Date();
    let currentVal = parseFloat(currentRate);
    
    let points = 30;
    let timeStep = 24 * 60 * 60 * 1000;
    let format = { month: 'short', day: 'numeric' };
    let volatility = 0.01;
    
    if (range === '24h') {
        points = 24;
        timeStep = 60 * 60 * 1000;
        format = { hour: 'numeric', minute: '2-digit' };
        volatility = 0.005;
    } else if (range === '7d') {
        points = 14;
        timeStep = 12 * 60 * 60 * 1000;
        volatility = 0.01;
    } else if (range === '30d') {
        points = 30;
        volatility = 0.02;
    }
    
    let startRate = currentVal;
    for (let i = 0; i < points; i++) {
        startRate -= (Math.random() - 0.5) * volatility * startRate;
    }
    
    let simVal = startRate;
    for (let i = points; i > 0; i--) {
        const date = new Date(now.getTime() - i * timeStep);
        let timeLabel = range === '24h' 
            ? date.toLocaleTimeString(undefined, format) 
            : date.toLocaleDateString(undefined, format);

        const open = simVal;
        const close = open + (Math.random() - 0.5) * volatility * open;
        const maxDelta = Math.abs(open - close) + (Math.random() * volatility * open);
        const high = Math.max(open, close) + maxDelta * Math.random();
        const low = Math.min(open, close) - maxDelta * Math.random();

        data.push({
            time: timeLabel,
            open, high, low, close,
            // Recharts Bar needs an array [bottom, top] to plot a floating bar.
            // We use [low, high] for the Y-scale domain, but for the Bar we pass the whole object.
            range: [low, high]
        });
        simVal = close;
    }
    
    return data;
  }

  const CustomCandlestick = (props) => {
    const { x, y, width, height, low, high, open, close } = props;
    const isGrowing = close >= open;
    const color = isGrowing ? '#0ecb81' : '#f6465d';
    
    // We get total height mapped to [low, high] from the Y-Axis.
    // The scale function isn't directly exposed here, but we can estimate:
    const ratio = height / Math.abs(high - low);
    const topY = y;
    
    const openY = topY + (high - Math.max(open, close)) * ratio;
    const closeY = topY + (high - Math.min(open, close)) * ratio;
    const bodyHeight = Math.max(2, closeY - openY);
    
    const wickX = x + width / 2;

    return (
      <g stroke={color} fill={color}>
        {/* Wick */}
        <line x1={wickX} y1={y} x2={wickX} y2={y + height} strokeWidth={1} />
        {/* Body */}
        <rect x={x} y={openY} width={width} height={bodyHeight} />
      </g>
    );
  };

  async function loadRates() {
    setLoading(true);
    try {
      const data = await api.getOracleRates(base);
      setRates(data.rates || {});
      setLastUpdate(new Date().toLocaleTimeString());
    } catch (err) {
      toast.error('Could not load rates: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  const filteredRates = Object.entries(rates)
    .filter(([k]) => k !== base)
    .filter(([code]) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return code.toLowerCase().includes(q) || (api.currName(code) || '').toLowerCase().includes(q);
    });

  // ── Pagination (24 per page) ──
  const totalPages = Math.max(1, Math.ceil(filteredRates.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRates = filteredRates.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const showingFrom = filteredRates.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const showingTo = Math.min(safePage * PAGE_SIZE, filteredRates.length);

  // page numbers: up to 5 centered on current, with ellipsis sentinels (-1)
  const pageNumbers = (() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const out = [1];
    let lo = Math.max(2, safePage - 1);
    let hi = Math.min(totalPages - 1, safePage + 1);
    if (safePage <= 3) { lo = 2; hi = 4; }
    if (safePage >= totalPages - 2) { lo = totalPages - 3; hi = totalPages - 1; }
    if (lo > 2) out.push(-1);
    for (let i = lo; i <= hi; i++) out.push(i);
    if (hi < totalPages - 1) out.push(-1);
    out.push(totalPages);
    return out;
  })();

  const cardVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.94 },
    show:   { opacity: 1, y: 0,  scale: 1,    transition: { type: 'spring', stiffness: 300, damping: 26 } },
  };

  
  const getAccentColor = (code) => {
    const sum = code.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const colors = [
      '#6366f1', '#a855f7', '#ec4899', '#00ffa3', '#00c8ff',
      '#fbbf24', '#f97316', '#06b6d4', '#10b981', '#f43f5e',
    ];
    return colors[sum % colors.length];
  };

  return (
    <div className="space-y-5">
      
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="select-glow"
          style={{ maxWidth: 220 }}
          value={base}
          onChange={e => setBase(e.target.value)}
        >
          {bases.map(b => <option key={b} value={b}>{b} — {api.currName(b)}</option>)}
        </select>

        <div className="relative flex-1" style={{ minWidth: 200 }}>
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            width="14" height="14" viewBox="0 0 24 24" fill="none"
            stroke="#475569" strokeWidth="2" strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="text"
            className="input-glow pl-9"
            placeholder="Search currency (e.g. EUR, Rupee)..."
            value={search}
            onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
          />
        </div>

        <motion.button
          whileHover={{ scale: 1.04, rotate: 180 }}
          whileTap={{ scale: 0.96 }}
          transition={{ duration: 0.3 }}
          onClick={loadRates}
          className="btn-ghost-glow px-4 py-2.5 text-sm"
        >
          ↻ Refresh
        </motion.button>

        {lastUpdate && (
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Updated: <span style={{ color: 'var(--text-muted)' }}>{lastUpdate}</span>
          </span>
        )}
      </div>

      <AnimatePresence>
        {selectedCurrency && trendData.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
            animate={{ opacity: 1, height: 'auto', marginBottom: 20 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl p-5" style={{
                background: 'var(--bg-glass)',
                backdropFilter: 'blur(16px)',
                border: `1px solid ${getAccentColor(selectedCurrency)}40`,
            }}>
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold"
                       style={{ background: `${getAccentColor(selectedCurrency)}20`, color: getAccentColor(selectedCurrency) }}>
                    {selectedCurrency.substring(0, 2)}
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-main">{selectedCurrency} / {base}</h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{api.currName(selectedCurrency)} Trend</p>
                  </div>
                </div>
                <div className="flex bg-slate-800/50 rounded-lg p-1">
                  {['24h', '7d', '30d'].map(r => (
                    <button
                      key={r}
                      onClick={() => setTimeRange(r)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${timeRange === r ? 'bg-[var(--color-accent)] text-inverse text-inverse' : 'text-muted hover:text-main'}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              
              <div style={{ width: '100%', height: 260, minHeight: 260 }}>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={trendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="time" stroke="#64748b" fontSize={12} tickMargin={10} minTickGap={20} />
                    <YAxis 
                      stroke="#64748b" 
                      fontSize={12} 
                      domain={['dataMin - (dataMin * 0.005)', 'dataMax + (dataMax * 0.005)']} 
                      width={80} 
                    />
                    <Tooltip 
                      contentStyle={{ background: '#0b0e11', border: '1px solid #334155', borderRadius: '8px' }}
                      itemStyle={{ color: 'var(--text-main)', fontWeight: 'bold' }}
                      labelStyle={{ color: 'var(--text-muted)', marginBottom: '4px' }}
                      formatter={(value, name, props) => {
                        const { open, high, low, close } = props.payload;
                        return [
                          `O: ${open.toFixed(4)} H: ${high.toFixed(4)} L: ${low.toFixed(4)} C: ${close.toFixed(4)}`,
                          ''
                        ];
                      }}
                    />
                    <Bar 
                      dataKey="range" 
                      shape={(props) => <CustomCandlestick {...props} {...props.payload} />}
                      isAnimationActive={false} 
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      
      {loading ? (
        <div className="page-loader"><div className="spinner" /></div>
      ) : filteredRates.length ? (
        <>
        <motion.div
          key={safePage}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
          initial="hidden"
          animate="show"
        >
          {paginatedRates.map(([code, value]) => {
            const color = getAccentColor(code);
            const isSmallNum = parseFloat(value) < 0.01;
            const precision = ['JPY', 'KRW', 'IDR', 'VND'].includes(code) ? 2 : 6;

            return (
              <motion.div
                key={code}
                variants={cardVariants}
                whileHover={{
                  y: -4,
                  boxShadow: `0 8px 32px rgba(0,0,0,0.4), 0 0 20px ${color}30`,
                  transition: { duration: 0.2 },
                }}
                className="p-4 rounded-2xl text-center cursor-default"
                style={{
                  background: 'var(--bg-glass)',
                  backdropFilter: 'blur(16px)',
                  border: `1px solid ${selectedCurrency === code ? color : color + '25'}`,
                  boxShadow: selectedCurrency === code ? `0 0 20px ${color}40` : '0 2px 16px rgba(0,0,0,0.3)',
                  transition: 'all 0.3s ease',
                  cursor: 'pointer'
                }}
                onClick={() => setSelectedCurrency(code)}
              >
                
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center mx-auto mb-2 text-xs font-bold"
                  style={{
                    background: `${color}18`,
                    border: `1px solid ${color}40`,
                    color,
                    textShadow: `0 0 8px ${color}`,
                  }}
                >
                  {code.substring(0, 2)}
                </div>

                <p className="font-bold text-sm mb-0.5" style={{ color }}>
                  {code}
                </p>
                <p className="text-[0.65rem] mb-2" style={{ color: 'var(--text-muted)' }}>
                  {api.currName(code)}
                </p>
                <p
                  className="font-mono font-bold text-base leading-none mb-1"
                  style={{ color: 'var(--text-main)' }}
                >
                  {parseFloat(value).toFixed(precision)}
                </p>
                <p className="text-[0.62rem]" style={{ color: 'var(--text-muted)' }}>
                  1 {base} = {parseFloat(value).toFixed(4)} {code}
                </p>
              </motion.div>
            );
          })}
        </motion.div>

        {/* ── Pagination ── */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginTop: 18 }}>
          <div style={{ fontSize: 12, color: '#6b7280' }}>
            Showing {showingFrom}–{showingTo} of {filteredRates.length} currencies
          </div>
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={safePage === 1}
                style={{
                  padding: '6px 12px', fontSize: 13, borderRadius: 8, cursor: safePage === 1 ? 'not-allowed' : 'pointer',
                  background: 'transparent', color: '#9ca3af', border: '0.5px solid #ffffff18',
                  opacity: safePage === 1 ? 0.4 : 1,
                }}
              >
                Prev
              </button>

              {pageNumbers.map((n, i) =>
                n === -1 ? (
                  <span key={`e${i}`} style={{ padding: '6px 6px', fontSize: 13, color: '#6b7280' }}>…</span>
                ) : (
                  <button
                    key={n}
                    onClick={() => setCurrentPage(n)}
                    style={{
                      padding: '6px 12px', fontSize: 13, borderRadius: 8, cursor: 'pointer', minWidth: 38,
                      fontWeight: n === safePage ? 500 : 400,
                      background: n === safePage ? '#f5c842' : 'transparent',
                      color: n === safePage ? '#1a1a1a' : '#9ca3af',
                      border: n === safePage ? 'none' : '0.5px solid #ffffff18',
                    }}
                  >
                    {n}
                  </button>
                )
              )}

              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                style={{
                  padding: '6px 12px', fontSize: 13, borderRadius: 8, cursor: safePage === totalPages ? 'not-allowed' : 'pointer',
                  background: 'transparent', color: '#9ca3af', border: '0.5px solid #ffffff18',
                  opacity: safePage === totalPages ? 0.4 : 1,
                }}
              >
                Next
              </button>
            </div>
          )}
        </div>
        </>
      ) : (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="flex flex-col items-center justify-center py-24 rounded-2xl"
          style={{ background: 'var(--bg-glass)', border: '1px dashed var(--border-glass)' }}
        >
          <div className="text-5xl mb-4 opacity-20">◎</div>
          <h3 className="text-lg font-bold text-muted mb-2">No rates match "{search}"</h3>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Try a different search term</p>
        </motion.div>
      )}
    </div>
  );
}
