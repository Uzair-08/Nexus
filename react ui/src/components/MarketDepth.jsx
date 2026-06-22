import { useMemo } from 'react';
import * as api from '../services/api';

export default function MarketDepth({ trades, buyCurrency, sellCurrency }) {
  // We only care about open or partially filled trades that match the pair
  const activeTrades = trades.filter(t => 
    (t.state === 'OPEN' || t.state === 'PARTIALLY_FILLED') &&
    ((t.sellCurrency === sellCurrency && t.buyCurrency === buyCurrency) || (!sellCurrency && !buyCurrency))
  );

  const { asks, bids } = useMemo(() => {
    // In a real order book:
    // Asks = Sell Orders (People wanting to sell the base asset)
    // Bids = Buy Orders (People wanting to buy the base asset)
    // Since this is P2P arbitrary pairs, we'll just sort by exchange rate.
    // Let's sort all by exchange rate. Lower rates at top, higher at bottom, or split into "bids" and "asks"
    // arbitrarily around the median if no pair is specified.

    let sorted = [...activeTrades].sort((a, b) => parseFloat(a.exchangeRate) - parseFloat(b.exchangeRate));
    
    // Split in half for visual effect if we have many
    const mid = Math.floor(sorted.length / 2);
    let topHalf = sorted.slice(0, mid).reverse(); // Asks (red)
    let bottomHalf = sorted.slice(mid); // Bids (green)

    // Calculate cumulative totals for depth bars
    let askTotal = 0;
    const askLevels = topHalf.map(t => {
        const amt = parseFloat(t.remainingAmount ?? t.sellAmount);
        askTotal += amt;
        return { rate: parseFloat(t.exchangeRate), amount: amt, total: askTotal };
    });

    let bidTotal = 0;
    const bidLevels = bottomHalf.map(t => {
        const amt = parseFloat(t.remainingAmount ?? t.sellAmount);
        bidTotal += amt;
        return { rate: parseFloat(t.exchangeRate), amount: amt, total: bidTotal };
    });

    // Normalize for bar widths (max 100%)
    const maxTotal = Math.max(askTotal, bidTotal, 1);

    return { 
        asks: askLevels.map(a => ({ ...a, width: (a.total / maxTotal) * 100 })), 
        bids: bidLevels.map(b => ({ ...b, width: (b.total / maxTotal) * 100 })) 
    };
  }, [activeTrades]);

  if (activeTrades.length === 0) return null;

  return (
    <div className="w-full flex flex-col font-mono text-xs rounded-xl overflow-hidden" style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)' }}>
      <div className="flex justify-between items-center p-3 text-[#4b5563] border-b uppercase" style={{ borderColor: 'var(--border-glass)', fontSize: '11px', letterSpacing: '0.8px', fontWeight: 'bold' }}>
        <span>Price</span>
        <span>Amount</span>
        <span>Total</span>
      </div>

      <div className="flex flex-col flex-1 overflow-y-auto max-h-96 custom-scrollbar">
        {/* Asks (Sells) - Red */}
        <div className="flex flex-col justify-end">
            {asks.map((ask, i) => (
              <div key={i} className="relative flex justify-between px-3 py-1.5 group cursor-pointer hover:bg-slate-800/50">
                <div className="absolute top-0 right-0 bottom-0 opacity-10 transition-opacity group-hover:opacity-20" style={{ width: `${ask.width}%`, background: '#f6465d' }} />
                <span className="relative z-10 font-bold" style={{ color: '#f6465d' }}>{ask.rate.toFixed(4)}</span>
                <span className="relative z-10 text-main">{api.fmt(ask.amount)}</span>
                <span className="relative z-10 text-muted">{api.fmt(ask.total)}</span>
              </div>
            ))}
        </div>

        {/* Spread / Current Price indicator */}
        <div className="py-2 px-3 text-center border-y" style={{ borderColor: 'var(--border-glass)', background: 'rgba(252,213,53,0.03)' }}>
            <span className="font-extrabold text-sm" style={{ color: '#94a3b8' }}>
                {activeTrades.length > 0 ? (parseFloat(activeTrades[0].exchangeRate)).toFixed(4) : '--'}
            </span>
            <span className="text-[10px] ml-2" style={{ color: '#94a3b8' }}>Spread {asks.length && bids.length ? Math.abs(asks[0].rate - bids[0].rate).toFixed(4) : '--'}</span>
        </div>

        {/* Bids (Buys) - Green */}
        <div className="flex flex-col">
            {bids.map((bid, i) => (
              <div key={i} className="relative flex justify-between px-3 py-1.5 group cursor-pointer hover:bg-slate-800/50">
                <div className="absolute top-0 right-0 bottom-0 opacity-10 transition-opacity group-hover:opacity-20" style={{ width: `${bid.width}%`, background: '#22d3a5' }} />
                <span className="relative z-10 font-bold" style={{ color: '#22d3a5' }}>{bid.rate.toFixed(4)}</span>
                <span className="relative z-10 text-main">{api.fmt(bid.amount)}</span>
                <span className="relative z-10 text-muted">{api.fmt(bid.total)}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
