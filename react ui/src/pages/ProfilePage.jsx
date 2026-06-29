import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as api from '../services/api';
import { motion, AnimatePresence } from 'framer-motion';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  
  const [sessions, setSessions] = useState([]);
  const [loginHistory, setLoginHistory] = useState([]);
  
  // Forms state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  
  const [qrUrl, setQrUrl] = useState('');
  const [twoFaOtp, setTwoFaOtp] = useState('');
  const [showTwoFaModal, setShowTwoFaModal] = useState(false);
  const [kycUploading, setKycUploading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [sess, hist] = await Promise.all([
        api.getSessions(),
        api.getLoginHistory(),
      ]);
      setSessions(sess);
      setLoginHistory(hist);
    } catch (e) {
      toast.error('Failed to load profile data');
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api.updateProfile(fullName, oldPassword, newPassword);
      updateUser(data.user);
      toast.success('Profile updated');
      setOldPassword('');
      setNewPassword('');
    } catch (err) {
      toast.error(err.message || 'Failed to update');
    } finally {
      setLoading(false);
    }
  };

  const handleSetup2FA = async () => {
    try {
      const res = await api.setup2fa();
      setQrUrl(res.qrUrl);
      setShowTwoFaModal(true);
    } catch (e) {
      toast.error('Failed to initiate 2FA setup');
    }
  };

  const handleVerify2FA = async () => {
    try {
      await api.verify2fa(twoFaOtp);
      updateUser({ ...user, twoFactorEnabled: true });
      setShowTwoFaModal(false);
      toast.success('2FA enabled successfully');
    } catch (e) {
      toast.error('Invalid 2FA Code');
    }
  };

  const handleDisable2FA = async () => {
    if (!window.confirm('Are you sure you want to disable 2FA?')) return;
    try {
      await api.disable2fa();
      updateUser({ ...user, twoFactorEnabled: false });
      toast.success('2FA disabled');
    } catch (e) {
      toast.error('Failed to disable 2FA');
    }
  };

  const handleRevokeSession = async (id) => {
    try {
      await api.revokeSession(id);
      setSessions(sessions.filter(s => s.sessionId !== id));
      toast.success('Session revoked');
    } catch (e) {
      toast.error('Failed to revoke session');
    }
  };

  const handleDeactivate = async () => {
    if (!window.confirm('WARNING: This will permanently deactivate your account. Continue?')) return;
    try {
      await api.deactivateAccount();
      api.logout();
      window.location.href = '/';
    } catch (e) {
      toast.error('Deactivation failed');
    }
  };

  // Derive initials from full name
  const initials = (user?.fullName || 'U')
    .split(' ')
    .map(w => w.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');

  return (
    <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-6 p-4">
      
      <div className="w-full md:w-64 shrink-0 space-y-2">
        {['overview', 'security', 'activity'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`w-full text-left px-4 py-3 rounded-xl font-semibold capitalize transition-all ${
              activeTab === tab 
                ? 'bg-accent/20 text-accent border border-accent/30 shadow-[0_0_15px_rgba(252,213,53,0.15)]' 
                : 'text-muted hover:bg-white/5'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-6">
        
        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            {/* Profile Header */}
            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-[#1e2a3a]">
              <div className="flex items-start gap-6">
                {/* Static initials avatar */}
                <div className="w-24 h-24 rounded-full border-2 border-accent/50 shadow-[0_0_20px_rgba(252,213,53,0.2)] bg-[#1e2a3a] flex items-center justify-center flex-shrink-0">
                  <span className="text-3xl font-bold text-accent">{initials}</span>
                </div>
                <div className="flex-1">
                  <h2 className="text-2xl font-bold text-main">{user?.fullName}</h2>
                  <p className="text-muted">{user?.email}</p>
                  <p className="text-xs text-muted mt-1">Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—'}</p>
                </div>
              </div>
            </div>

            {/* KYC Status */}
            {(() => {
              const status = user?.kycStatus || 'NONE';
              const cfg = {
                NONE:     { label: 'Not Verified',   color: '#94a3b8', bg: 'rgba(148,163,184,0.08)', border: 'rgba(148,163,184,0.2)', icon: '○', hint: 'Submit identity documents to unlock higher limits.' },
                PENDING:  { label: 'Under Review',   color: '#fcd535', bg: 'rgba(252,213,53,0.08)',  border: 'rgba(252,213,53,0.25)', icon: '◑', hint: 'Your documents have been submitted and are being reviewed.' },
                VERIFIED: { label: 'Verified',       color: '#22d3a5', bg: 'rgba(34,211,165,0.08)', border: 'rgba(34,211,165,0.25)', icon: '✓', hint: 'Your identity has been verified. Full platform access granted.' },
                REJECTED: { label: 'Rejected',       color: '#ef4444', bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.25)',  icon: '✕', hint: user?.kycRejectionReason || 'Verification failed. Please contact support.' },
              }[status] || { label: status, color: '#94a3b8', bg: 'rgba(148,163,184,0.08)', border: 'rgba(148,163,184,0.2)', icon: '?', hint: '' };
              const canUpload = status === 'NONE' || status === 'REJECTED';
              const handleKycUpload = async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setKycUploading(true);
                try {
                  const data = await api.uploadKyc(file);
                  updateUser({ ...user, kycStatus: 'PENDING' });
                  toast.success('Document submitted — under review');
                } catch (err) {
                  toast.error(err.message || 'Upload failed');
                } finally {
                  setKycUploading(false);
                  e.target.value = '';
                }
              };
              return (
                <div className="p-6 md:p-8 rounded-2xl bg-[#141b27]" style={{ border: `1px solid ${cfg.border}` }}>
                  <h3 className="text-lg font-bold text-main mb-4">KYC Verification</h3>
                  <div className="flex items-center gap-4 p-4 rounded-xl" style={{ background: cfg.bg, border: `1px solid ${cfg.border}` }}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0" style={{ background: `${cfg.color}22`, color: cfg.color, border: `1px solid ${cfg.color}44` }}>
                      {cfg.icon}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-sm" style={{ color: cfg.color }}>{cfg.label}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-widest" style={{ background: `${cfg.color}22`, color: cfg.color }}>{status}</span>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{cfg.hint}</p>
                    </div>
                    {canUpload && (
                      <label className={`shrink-0 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition-all ${kycUploading ? 'opacity-50 pointer-events-none' : ''}`}
                             style={{ background: `${cfg.color}22`, color: cfg.color, border: `1px solid ${cfg.color}44` }}>
                        {kycUploading ? 'Uploading…' : status === 'REJECTED' ? 'Re-upload' : 'Upload Document'}
                        <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleKycUpload} disabled={kycUploading} />
                      </label>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Edit Profile */}
            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-[#1e2a3a]">
              <h3 className="text-lg font-bold text-main mb-4">Edit Profile</h3>
              <form onSubmit={handleUpdateProfile} className="space-y-4 max-w-md">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-widest text-muted mb-1">Full Name</label>
                  <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} className="input-glow w-full" />
                </div>
                <button type="submit" disabled={loading} className="btn-glow px-6 py-2">Save Changes</button>
              </form>
            </div>

            {/* Danger Zone */}
            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-red-500/20">
              <h3 className="text-lg font-bold text-red-400 mb-4">Danger Zone</h3>
              <div className="flex items-center justify-between p-4 bg-[#0c1117] rounded-xl border border-red-500/10">
                <div>
                  <div className="font-semibold text-main text-sm">Deactivate Account</div>
                  <p className="text-xs text-muted mt-1">Permanently deactivate your account. This cannot be undone.</p>
                </div>
                <button onClick={handleDeactivate} className="px-4 py-2 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 transition text-sm font-semibold">
                  Deactivate
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'security' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            
            {/* 2FA */}
            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-[#1e2a3a]">
              <h3 className="text-lg font-bold text-main mb-4">Two-Factor Authentication (2FA)</h3>
              <div className="flex items-center justify-between p-4 bg-[#0c1117] rounded-xl border border-[#1e2a3a]">
                <div>
                  <div className="font-semibold text-main">Authenticator App</div>
                  <p className="text-xs text-muted mt-1">Add an extra layer of security to your account.</p>
                </div>
                {user?.twoFactorEnabled ? (
                  <button onClick={handleDisable2FA} className="px-4 py-2 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 transition text-sm font-semibold">Disable 2FA</button>
                ) : (
                  <button onClick={handleSetup2FA} className="btn-glow px-4 py-2 text-sm">Enable 2FA</button>
                )}
              </div>
            </div>

            {/* Change Password */}
            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-[#1e2a3a]">
              <h3 className="text-lg font-bold text-main mb-4">Change Password</h3>
              <form onSubmit={handleUpdateProfile} className="space-y-4 max-w-md">
                <input type="password" placeholder="Current Password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} className="input-glow w-full" />
                <input type="password" placeholder="New Password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="input-glow w-full" />
                <button type="submit" disabled={loading} className="btn-glow px-6 py-2">Update Password</button>
              </form>
            </div>
          </motion.div>
        )}

        {activeTab === 'activity' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-[#1e2a3a]">
              <h3 className="text-lg font-bold text-main mb-4">Active Sessions</h3>
              <div className="space-y-3">
                {sessions.length === 0 && <p className="text-sm text-muted">No active sessions found.</p>}
                {sessions.map(s => (
                  <div key={s.sessionId} className="flex items-center justify-between p-4 bg-[#0c1117] rounded-xl border border-[#1e2a3a]">
                    <div>
                      <div className="font-semibold text-main text-sm">{s.userAgent}</div>
                      <div className="text-xs text-muted mt-1">IP: {s.ipAddress} • Last Active: {new Date(s.lastActiveAt).toLocaleString()}</div>
                    </div>
                    {!s.revoked && (
                      <button onClick={() => handleRevokeSession(s.sessionId)} className="text-xs font-semibold text-red-400 hover:text-red-300 transition">Revoke</button>
                    )}
                    {s.revoked && <span className="text-xs text-red-500 font-bold">REVOKED</span>}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 md:p-8 rounded-2xl bg-[#141b27] border border-[#1e2a3a]">
              <h3 className="text-lg font-bold text-main mb-4">Recent Logins</h3>
              <div className="space-y-3">
                {loginHistory.length === 0 && <p className="text-sm text-muted">No login history yet.</p>}
                {loginHistory.map(h => (
                  <div key={h.id} className="flex items-center justify-between p-4 bg-[#0c1117] rounded-xl border border-[#1e2a3a]">
                    <div>
                      <div className="font-semibold text-main text-sm">{h.device}</div>
                      <div className="text-xs text-muted mt-1">IP: {h.ipAddress} • {new Date(h.timestamp).toLocaleString()}</div>
                    </div>
                    <span className={`text-xs font-bold ${h.status.includes('Success') ? 'text-green-400' : 'text-red-400'}`}>{h.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

      </div>

      {/* 2FA Modal */}
      <AnimatePresence>
        {showTwoFaModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-[#141b27] p-8 rounded-3xl border border-[#1e2a3a] w-full max-w-sm text-center">
              <h3 className="text-xl font-bold text-main mb-2">Setup 2FA</h3>
              <p className="text-sm text-muted mb-6">Scan the QR code below with your Authenticator app, then enter the 6-digit code to verify.</p>
              <div className="bg-white p-4 rounded-xl inline-block mb-6">
                <img src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrUrl)}`} alt="QR Code" />
              </div>
              <input type="text" value={twoFaOtp} onChange={e => setTwoFaOtp(e.target.value)} placeholder="123456" className="input-glow text-center tracking-widest text-2xl mb-6 w-full" maxLength={6} />
              <div className="flex gap-3">
                <button onClick={() => setShowTwoFaModal(false)} className="flex-1 py-2 rounded-xl bg-white/5 text-main font-semibold">Cancel</button>
                <button onClick={handleVerify2FA} className="flex-1 py-2 rounded-xl btn-glow font-semibold">Verify</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
