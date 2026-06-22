import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

const INITIAL_PAIRS = [
  { pair: 'EUR/USD', price: 1.0825, change: -0.15 },
  { pair: 'GBP/USD', price: 1.2640, change: 0.05 },
  { pair: 'USD/JPY', price: 151.20, change: -0.30 },
  { pair: 'AUD/USD', price: 0.6520, change: 0.85 },
  { pair: 'USD/CAD', price: 1.3530, change: 0.12 },
  { pair: 'USD/CHF', price: 0.8985, change: -0.22 },
  { pair: 'NZD/USD', price: 0.5980, change: 0.40 },
  { pair: 'EUR/GBP', price: 0.8560, change: -0.05 },
];

export default function TickerTape({ liveTrades = [] }) {
  const [pairs, setPairs] = useState(INITIAL_PAIRS);
  const fallbackInterval = useRef(null);
  const wsClient = useRef(null);

  useEffect(() => {
    let retryCount = 0;
    const WS_URL = import.meta.env.VITE_WS_TRADES_URL || 'http://localhost:8080/ws/trades';

    const startFallback = () => {
      if (fallbackInterval.current) return;
      fallbackInterval.current = setInterval(() => {
        setPairs(current => current.map(p => {
          if (Math.random() > 0.3) return p;
          const volatility = p.price > 1000 ? 0.001 : 0.0005;
          const changeFactor = 1 + (Math.random() * volatility * 2 - volatility);
          const newPrice = p.price * changeFactor;
          const basePrice = p.price / (1 + (p.change / 100));
          const newChange = ((newPrice - basePrice) / basePrice) * 100;
          return { ...p, price: newPrice, change: newChange };
        }));
      }, 3000);
    };

    const connectWebSocket = () => {
      const client = new Client({
        webSocketFactory: () => new SockJS(WS_URL),
        reconnectDelay: 5000,
        onConnect: () => {
          retryCount = 0;
          if (fallbackInterval.current) {
            clearInterval(fallbackInterval.current);
            fallbackInterval.current = null;
          }
          // The instruction requested /topic/live-rates, but the backend broadcasts to /topic/trades
          // We will subscribe to both just in case
          const handleUpdate = (message) => {
            if (message.body) {
              try {
                const data = JSON.parse(message.body);
                // TradeExecutedEvent has sellCurrency, buyCurrency, price
                if (data.sellCurrency && data.buyCurrency && data.price) {
                  const pairName1 = `${data.sellCurrency}/${data.buyCurrency}`;
                  const pairName2 = `${data.buyCurrency}/${data.sellCurrency}`;
                  
                  setPairs(current => current.map(p => {
                    if (p.pair === pairName1) {
                      const oldPrice = p.price;
                      const newPrice = data.price;
                      const change = oldPrice ? ((newPrice - oldPrice) / oldPrice) * 100 : 0;
                      return { ...p, price: newPrice, change };
                    }
                    if (p.pair === pairName2) {
                      const oldPrice = p.price;
                      const newPrice = 1 / data.price;
                      const change = oldPrice ? ((newPrice - oldPrice) / oldPrice) * 100 : 0;
                      return { ...p, price: newPrice, change };
                    }
                    return p;
                  }));
                }
              } catch (e) {
                console.error('Error parsing ticker update', e);
              }
            }
          };

          client.subscribe('/topic/live-rates', handleUpdate);
          client.subscribe('/topic/trades', handleUpdate);
        },
        onDisconnect: () => {
          retryCount++;
          if (retryCount >= 3) startFallback();
        },
        onStompError: () => {
          retryCount++;
          if (retryCount >= 3) startFallback();
        }
      });

      client.activate();
      wsClient.current = client;
    };

    connectWebSocket();

    return () => {
      if (wsClient.current) wsClient.current.deactivate();
      if (fallbackInterval.current) clearInterval(fallbackInterval.current);
    };
  }, []);

  const fmt = (val) => {
    if (val > 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (val > 1) return val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    return val.toLocaleString('en-US', { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  };

  const formattedLive = liveTrades.map(t => ({
    pair: `${t.sellCurrency}/${t.buyCurrency}`,
    price: t.price,
    change: 0,
    isLive: true
  }));

  const displayList = [...formattedLive, ...pairs, ...pairs, ...pairs];

  return (
    <div 
      className="w-full h-8 overflow-hidden flex items-center relative z-[150]"
      style={{ 
        background: 'var(--bg-main)', 
        borderBottom: '1px solid var(--border-glass)',
      }}
    >
      <div className="absolute left-0 top-0 bottom-0 w-8 z-10" style={{ background: 'linear-gradient(to right, var(--bg-main), transparent)' }} />
      <div className="absolute right-0 top-0 bottom-0 w-8 z-10" style={{ background: 'linear-gradient(to left, var(--bg-main), transparent)' }} />
      
      <div className="flex whitespace-nowrap animate-marquee">
        {displayList.map((p, idx) => {
          const isUp = p.change >= 0;
          return (
            <div key={`${p.pair}-${idx}-${p.isLive}`} className="inline-flex items-center gap-2 px-6">
              {p.isLive && <span className="text-[0.6rem] bg-accent text-black px-1 rounded font-bold animate-pulse">LIVE</span>}
              <span className="text-[0.65rem] font-bold text-muted">{p.pair}</span>
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={p.price}
                  initial={{ y: -5, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="font-mono text-[0.7rem] font-bold"
                  style={{ color: p.isLive ? '#fcd535' : (isUp ? '#0ecb81' : '#f6465d') }}
                >
                  {fmt(p.price)}
                </motion.span>
              </AnimatePresence>
              {!p.isLive && (
                <span className="font-mono text-[0.65rem] font-semibold" style={{ color: isUp ? '#0ecb81' : '#f6465d' }}>
                  {isUp ? '+' : ''}{p.change.toFixed(2)}%
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
