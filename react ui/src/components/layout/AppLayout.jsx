import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Sidebar from './Sidebar';
import TickerTape from '../TickerTape';
import { useWebSocket } from '../../hooks/useWebSocket';
import CommandBar from '../CommandBar';
import NotificationBell from './NotificationBell';
import { useAuth } from '../../context/AuthContext';

const USER_TITLES = {
  '/': 'Dashboard', '/wallets': 'Wallets', '/trades': 'Marketplace',
  '/p2p': 'P2P Trading', '/send': 'Send Money',
  '/scheduled-transfers': 'Scheduled Transfers', '/ledger': 'Ledger',
  '/rates': 'Live Rates', '/admin': 'Admin Panel',
  '/admin/fraud': 'Fraud Dashboard', '/profile': 'Profile',
};

const ADMIN_TITLES = {
  '/': 'Operations Overview', '/admin': 'Operations Overview',
  '/admin/fraud': 'Threat Stream', '/ledger': 'Global Ledger',
  '/rates': 'Market Rates', '/trades': 'All Trades',
  '/p2p': 'P2P Trades', '/profile': 'Profile',
};

const Y = '#fcd535';

function StatusDot({ isConnected }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ width: 6, height: 6, borderRadius: '50%', background: isConnected ? '#22c55e' : '#ef4444', boxShadow: isConnected ? '0 0 6px #22c55e' : 'none' }} />
      <span style={{ fontSize: 11, fontWeight: 500, color: isConnected ? '#22c55e' : '#ef4444' }}>
        {isConnected ? 'Connected' : 'Disconnected'}
      </span>
    </div>
  );
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const { isAdmin } = useAuth();
  const titles = isAdmin ? ADMIN_TITLES : USER_TITLES;
  const title = titles[location.pathname] || 'Project Nexus';
  const { liveTrades, isConnected } = useWebSocket();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-main)' }}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh', minWidth: 0 }} className="md:ml-sidebar">
        <TickerTape liveTrades={liveTrades} />

        <header style={{
          position: 'sticky', top: 0, zIndex: 50,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 24px', height: 56,
          background: 'rgba(9,12,18,0.95)', backdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(252,213,53,0.08)',
          transition: 'all 0.2s',
        }}>
          <button className="md:hidden" style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: 4 }}
            onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Menu">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>

          <AnimatePresence mode="wait">
            <motion.div key={location.pathname} style={{ display: 'flex', alignItems: 'center', gap: 10 }}
              initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}>
              {isAdmin && (
                <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: 2, padding: '3px 7px', borderRadius: 4, background: 'rgba(252,213,53,0.1)', color: Y, border: '1px solid rgba(252,213,53,0.2)', textTransform: 'uppercase' }}>
                  Admin
                </span>
              )}
              <h2 style={{ fontSize: 15, fontWeight: 700, color: '#e2e8f0', letterSpacing: '-0.2px' }}>
                {title}
              </h2>
            </motion.div>
          </AnimatePresence>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <NotificationBell />
            <StatusDot isConnected={isConnected} />
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} style={{ flex: 1, padding: 24 }}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <CommandBar />
    </div>
  );
}
