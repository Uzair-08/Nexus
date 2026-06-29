import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';

// ── Tokens ─────────────────────────────────────────────────────────────────
const Y      = '#fcd535';
const BG     = 'linear-gradient(170deg, #131a24 0%, #0c1016 100%)';
const BORDER = 'rgba(252,213,53,0.12)';
const MUTED  = '#4e5d70';
const HOVER_TEXT = '#9aabb8';

// ── User nav ─────────────────────────────────────────────────────────────────
const USER_NAV = [
  { to: '/', label: 'Dashboard', end: true,
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg> },
  { to: '/wallets', label: 'Wallets',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/></svg> },
  { to: '/trades', label: 'Marketplace',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 3L4 7l4 4"/><path d="M4 7h16"/><path d="M16 21l4-4-4-4"/><path d="M20 17H4"/></svg> },
  { to: '/p2p', label: 'P2P Trading',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
  { to: '/send', label: 'Send Money',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg> },
  { to: '/scheduled-transfers', label: 'Scheduled',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> },
  { to: '/ledger', label: 'Ledger',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
  { to: '/rates', label: 'Live Rates',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg> },
];

// ── Admin nav ─────────────────────────────────────────────────────────────────
const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', end: true,
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg> },
  { to: '/admin/fraud', label: 'Threat Stream', badge: 'LIVE',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> },
  { to: '/rates', label: 'Market Rates',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg> },
  { to: '/ledger', label: 'Global Ledger',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
  { to: '/trades', label: 'All Trades',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 3L4 7l4 4"/><path d="M4 7h16"/><path d="M16 21l4-4-4-4"/><path d="M20 17H4"/></svg> },
  { to: '/p2p', label: 'P2P Trades',
    icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> },
];

function NavItem({ item, onClose }) {
  const [hovered, setHovered] = useState(false);

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClose}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={({ isActive }) => ({
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '9px 12px',
        borderRadius: 7,
        textDecoration: 'none',
        fontSize: 13,
        fontWeight: isActive ? 600 : 400,
        color: isActive ? Y : hovered ? HOVER_TEXT : MUTED,
        background: isActive
          ? 'rgba(252,213,53,0.10)'
          : hovered ? 'rgba(252,213,53,0.04)' : 'transparent',
        borderLeft: isActive ? `3px solid ${Y}` : '3px solid transparent',
        boxShadow: isActive ? `0 0 12px rgba(252,213,53,0.08), inset 0 0 20px rgba(252,213,53,0.04)` : 'none',
        textShadow: isActive ? `0 0 8px rgba(252,213,53,0.4)` : 'none',
        transition: 'color 0.15s, background 0.15s, box-shadow 0.15s',
        letterSpacing: '0.01em',
        marginLeft: -1,
      })}
    >
      <span style={{ flexShrink: 0, opacity: 'inherit' }}>{item.icon}</span>
      <span style={{ flex: 1 }}>{item.label}</span>
      {item.badge && (
        <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: 1.5, padding: '2px 5px', borderRadius: 4, background: 'rgba(252,213,53,0.12)', color: Y, border: `1px solid rgba(252,213,53,0.25)`, textShadow: '0 0 6px rgba(252,213,53,0.5)' }}>
          {item.badge}
        </span>
      )}
    </NavLink>
  );
}

export default function Sidebar({ isOpen, onClose }) {
  const { user, isAdmin, logout } = useAuth();
  const initials = (user?.fullName || user?.email || 'U').charAt(0).toUpperCase();
  const navItems = isAdmin ? ADMIN_NAV : USER_NAV;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div className="fixed inset-0 bg-black/70 z-[90] md:hidden"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose} />
        )}
      </AnimatePresence>

      <aside
        className={`fixed top-0 left-0 bottom-0 z-[100] sidebar-w flex flex-col transition-all duration-300 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
        style={{ background: BG, borderRight: `1px solid ${BORDER}` }}
      >
        {/* Brand */}
        <div style={{ padding: '20px 16px 16px', borderBottom: `1px solid ${BORDER}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: Y, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 0 16px rgba(252,213,53,0.45), 0 0 32px rgba(252,213,53,0.15)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <line x1="12" y1="12" x2="12" y2="3.5" stroke="#0c1016" strokeWidth="2.2" strokeLinecap="round"/>
                <line x1="12" y1="12" x2="19.8" y2="16.5" stroke="#0c1016" strokeWidth="2.2" strokeLinecap="round"/>
                <line x1="12" y1="12" x2="4.2" y2="16.5" stroke="#0c1016" strokeWidth="2.2" strokeLinecap="round"/>
                <circle cx="12" cy="12" r="2.8" fill="#0c1016"/>
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: Y, letterSpacing: '-0.3px', lineHeight: 1.1 }}>Nexus</div>
              <div style={{ fontSize: 10, color: MUTED, letterSpacing: 1.4, textTransform: 'uppercase', marginTop: 2 }}>
                {isAdmin ? 'Admin Console' : 'Financial Platform'}
              </div>
            </div>
          </div>
        </div>

        {/* Admin mode indicator */}
        {isAdmin && (
          <div style={{ margin: '10px 12px 0', padding: '6px 10px', background: 'rgba(252,213,53,0.06)', border: `1px solid rgba(252,213,53,0.16)`, borderRadius: 6, display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 0 12px rgba(252,213,53,0.06)' }}>
            <div style={{ width: 5, height: 5, borderRadius: '50%', background: Y, flexShrink: 0 }} className="animate-pulse" />
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, color: Y, textTransform: 'uppercase' }}>Admin — Read Only</span>
          </div>
        )}

        {/* Nav */}
        <nav style={{ flex: 1, padding: '12px 8px 8px', display: 'flex', flexDirection: 'column', gap: 1, overflowY: 'auto' }}>
          {navItems.map(item => (
            <NavItem key={item.to + item.label} item={item} onClose={onClose} />
          ))}
        </nav>

        {/* User footer */}
        <div style={{ padding: '10px 8px 12px', borderTop: `1px solid ${BORDER}` }}>
          <NavLink
            to="/profile"
            onClick={onClose}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 7, textDecoration: 'none', transition: 'background 0.15s' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(252,213,53,0.05)'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
          >
            <div style={{ width: 30, height: 30, borderRadius: 7, background: Y, color: '#0c1016', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13, flexShrink: 0 }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#c8d4de', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.fullName || user?.email}
              </div>
              <div style={{ fontSize: 10, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.9, marginTop: 1 }}>
                {user?.role} · ID {user?.id}
              </div>
            </div>
          </NavLink>

          {/* Sign out — text link, not a button */}
          <button
            onClick={logout}
            style={{ marginTop: 2, width: '100%', padding: '6px 10px', borderRadius: 7, border: 'none', background: 'transparent', color: MUTED, fontSize: 12, fontWeight: 500, cursor: 'pointer', transition: 'color 0.15s, background 0.15s', letterSpacing: '0.01em', display: 'flex', alignItems: 'center', gap: 8 }}
            onMouseEnter={e => { e.currentTarget.style.color = '#e05c6a'; e.currentTarget.style.background = 'rgba(240,80,100,0.06)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = MUTED; e.currentTarget.style.background = 'transparent'; }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
