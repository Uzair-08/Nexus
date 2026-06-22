import { useState, useEffect } from 'react';
import * as api from '../services/api';
import { useToast } from '../context/ToastContext';

export default function QuickConvert({ wallets }) {
  const toast = useToast();
  const [fromCurr, setFromCurr] = useState('USD');
  const [toCurr, setToCurr] = useState('EUR');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState(null);
  const [expectedAmount, setExpectedAmount] = useState(null);
  const [loadingRate, setLoadingRate] = useState(false);

  const availableCurrencies = api.CURRENCIES;

  useEffect(() => {
    if (!fromCurr || !toCurr || fromCurr === toCurr || !amount || isNaN(amount) || amount <= 0) {
      setRate(null);
      setExpectedAmount(null);
      return;
    }
    const delayDebounceFn = setTimeout(() => {
      fetchPreview();
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [fromCurr, toCurr, amount]);

  async function fetchPreview() {
    setLoadingRate(true);
    try {
      const res = await api.getConversionPreview(fromCurr, toCurr, amount);
      setRate(res.rate);
      setExpectedAmount(res.expectedAmount);
    } catch (err) {
      toast.error('Failed to get live conversion preview');
      setRate(null);
      setExpectedAmount(null);
    } finally {
      setLoadingRate(false);
    }
  }

  const handleSwap = () => {
    setFromCurr(toCurr);
    setToCurr(fromCurr);
    setAmount('');
    setExpectedAmount(null);
  };

  return (
    <div 
      className="p-5 rounded-2xl flex flex-col h-full"
      style={{
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(16px)',
        border: '1px solid var(--border-glass)',
        boxShadow: 'var(--shadow-md)'
      }}
    >
      <h3 className="text-lg font-bold text-main mb-4 flex items-center gap-2">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg> Quick Convert (Calculator)
      </h3>

      <div className="flex-1 flex flex-col justify-center space-y-4">
        {/* From Input */}
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <span className="text-muted text-sm font-bold">Pay</span>
          </div>
          <input
            type="number"
            className="w-full bg-transparent pl-12 pr-24 py-4 rounded-xl text-right font-mono text-xl font-bold transition-all"
            style={{ 
              background: 'var(--bg-hover)', 
              border: '1px solid var(--border-glass)',
              color: 'var(--text-main)',
              outline: 'none'
            }}
            placeholder="0.00"
            value={amount}
            onChange={e => setAmount(e.target.value)}
          />
          <div className="absolute inset-y-0 right-1 flex items-center">
            <select
              className="appearance-none bg-transparent h-full px-3 py-0 font-bold text-sm cursor-pointer outline-none"
              style={{ color: 'var(--text-main)', borderLeft: '1px solid var(--border-glass)' }}
              value={fromCurr}
              onChange={e => setFromCurr(e.target.value)}
            >
              {availableCurrencies.map(c => <option key={c} value={c} style={{ background: 'var(--bg-main)' }}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Swap Button */}
        <div className="relative flex justify-center -my-2 z-10">
          <button 
            onClick={handleSwap}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 active:scale-95"
            style={{ 
              background: 'var(--bg-main)', 
              border: '1px solid var(--border-glass)',
              color: 'var(--text-muted)'
            }}
          >
            ⇅
          </button>
        </div>

        {/* To Input */}
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <span className="text-muted text-sm font-bold">Receive</span>
          </div>
          <input
            type="text"
            readOnly
            className="w-full bg-transparent pl-20 pr-24 py-4 rounded-xl text-right font-mono text-xl font-bold transition-all"
            style={{ 
              background: 'var(--bg-hover)', 
              border: '1px solid transparent',
              color: 'var(--text-main)',
              outline: 'none',
              opacity: 0.8
            }}
            placeholder="0.00"
            value={expectedAmount ? api.fmt(expectedAmount) : ''}
          />
          <div className="absolute inset-y-0 right-1 flex items-center">
            <select
              className="appearance-none bg-transparent h-full px-3 py-0 font-bold text-sm cursor-pointer outline-none"
              style={{ color: 'var(--text-main)', borderLeft: '1px solid var(--border-glass)' }}
              value={toCurr}
              onChange={e => setToCurr(e.target.value)}
            >
              {availableCurrencies.map(c => <option key={c} value={c} style={{ background: 'var(--bg-main)' }}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Rate Info */}
        <div className="flex justify-between items-center px-1">
          <span className="text-xs text-muted font-semibold">Live Backend Rate</span>
          <span className="text-xs font-mono text-main font-bold">
            {loadingRate ? 'Fetching...' : rate ? `1 ${fromCurr} ≈ ${api.fmt(rate)} ${toCurr}` : '--'}
          </span>
        </div>
      </div>
    </div>
  );
}
