import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as api from '../services/api';

const Y = '#fcd535';
const GREEN = '#0ecb81';
const RED = '#f6465d';

const INITIAL_RATES = [
  { pair: 'EUR/USD', rate: 1.0847, decimals: 4, seed: 1.2 },
  { pair: 'GBP/USD', rate: 1.2641, decimals: 4, seed: 2.8 },
  { pair: 'USD/JPY', rate: 151.20, decimals: 2, seed: 4.1 },
  { pair: 'USD/INR', rate: 83.450, decimals: 3, seed: 5.5 },
  { pair: 'AUD/USD', rate: 0.6521, decimals: 4, seed: 7.0 },
  { pair: 'USD/CAD', rate: 1.3530, decimals: 4, seed: 8.3 },
];

function makeSparkline(seed) {
  const pts = [];
  let v = 50;
  for (let i = 0; i < 10; i++) {
    v += Math.sin(seed * (i + 1) * 0.9) * 12;
    v = Math.max(5, Math.min(95, v));
    pts.push(v);
  }
  return pts;
}
const SPARKLINES = INITIAL_RATES.map(r => makeSparkline(r.seed));

// ── Sub-components ────────────────────────────────────────────────────────────

function HubIcon({ size = 16, color = '#0c1016' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <line x1="12" y1="12" x2="12"   y2="3.5"  stroke={color} strokeWidth="2.2" strokeLinecap="round"/>
      <line x1="12" y1="12" x2="19.8" y2="16.5" stroke={color} strokeWidth="2.2" strokeLinecap="round"/>
      <line x1="12" y1="12" x2="4.2"  y2="16.5" stroke={color} strokeWidth="2.2" strokeLinecap="round"/>
      <circle cx="12" cy="12" r="2.8" fill={color}/>
    </svg>
  );
}

function Sparkline({ points, up }) {
  const W = 44, H = 18;
  const min = Math.min(...points), max = Math.max(...points);
  const ny = v => H - ((v - min) / (max - min + 0.001)) * (H - 2) - 1;
  const coords = points.map((v, i) => `${(i / (points.length - 1)) * W},${ny(v)}`).join(' ');
  return (
    <svg width={W} height={H} style={{ flexShrink: 0 }}>
      <polyline points={coords} fill="none"
        stroke={up ? GREEN : RED} strokeWidth="1.4"
        strokeLinecap="round" strokeLinejoin="round" opacity={0.75}/>
    </svg>
  );
}

function CountUp({ to, duration = 1600, delay = 0, fmt }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      const start = performance.now();
      const tick = now => {
        const p = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(eased * to);
        if (p < 1) requestAnimationFrame(tick);
        else setVal(to);
      };
      requestAnimationFrame(tick);
    }, delay);
    return () => clearTimeout(t);
  }, [to, duration, delay]);
  return <>{fmt(val)}</>;
}

function PasswordStrength({ password }) {
  if (!password) return null;
  const score = [
    password.length >= 8,
    password.length >= 12,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  const colors = [RED, RED, '#f97316', Y, GREEN, GREEN];
  const labels = ['', 'Too short', 'Weak', 'Fair', 'Strong', 'Excellent'];
  return (
    <div style={{ marginTop: 7 }}>
      <div style={{ display: 'flex', gap: 3 }}>
        {[1,2,3,4,5].map(i => (
          <div key={i} style={{
            height: 3, flex: 1, borderRadius: 2,
            background: i <= score ? colors[score] : '#1e2a3a',
            transition: 'background 0.3s ease',
          }}/>
        ))}
      </div>
      {score > 0 && (
        <div style={{ fontSize: 10, color: colors[score], marginTop: 4, fontWeight: 500 }}>
          {labels[score]}
        </div>
      )}
    </div>
  );
}

function ConstellationCanvas() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let raf;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener('resize', resize);
    const N = 55;
    let W = canvas.width, H = canvas.height;
    const particles = Array.from({ length: N }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.22,
      r: Math.random() * 1.1 + 0.4,
    }));
    const draw = () => {
      W = canvas.width; H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1;
        if (p.y < 0 || p.y > H) p.vy *= -1;
      }
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const d = Math.sqrt(dx*dx + dy*dy);
          if (d < 115) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(252,213,53,${0.10 * (1 - d / 115)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(252,213,53,0.42)';
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return (
    <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}/>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const { login, register } = useAuth();
  const toast = useToast();
  const [isLogin, setIsLogin]       = useState(true);
  const [loading, setLoading]       = useState(false);
  const [form, setForm]             = useState({ fullName: '', email: '', password: '' });
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [tempToken, setTempToken]   = useState('');
  const [otpCode, setOtpCode]       = useState('');
  const [btnHover, setBtnHover]     = useState(false);

  // ── Live rate state ──
  const [rates, setRates] = useState(() =>
    INITIAL_RATES.map(r => ({
      ...r,
      display: r.rate.toFixed(r.decimals),
      changePct: r.seed > 5 ? -0.11 : +0.12,
      up: r.seed <= 5,
    }))
  );
  const [flashing, setFlashing] = useState({});

  // ── Live trade counter ──
  const [liveTrades, setLiveTrades] = useState(241);

  useEffect(() => {
    // Rate tick every 3.5 s
    const rateTimer = setInterval(() => {
      const flashed = {};
      setRates(prev => prev.map(r => {
        const delta = (Math.random() - 0.47) * 0.0008 * r.rate;
        const newRate = Math.max(0.0001, r.rate + delta);
        const up = delta > 0;
        flashed[r.pair] = up ? 'up' : 'down';
        return { ...r, rate: newRate, display: newRate.toFixed(r.decimals), changePct: (delta / r.rate) * 100, up };
      }));
      setFlashing(flashed);
      setTimeout(() => setFlashing({}), 500);
    }, 3500);

    // Live trade counter every 2–5 s
    const tradeTimer = setInterval(() => {
      setLiveTrades(v => v + Math.floor(Math.random() * 3 + 1));
    }, 2800);

    return () => { clearInterval(rateTimer); clearInterval(tradeTimer); };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (requiresOtp) {
        await api.login2fa(tempToken, otpCode);
        toast.success('Login successful!');
        setTimeout(() => window.location.href = '/', 100);
        return;
      }
      if (isLogin) {
        const res = await api.login(form.email, form.password);
        if (res.requiresOtp) {
          setRequiresOtp(true); setTempToken(res.tempToken);
          toast.success('Please enter your 2FA code');
        } else {
          toast.success('Welcome back!');
          setTimeout(() => window.location.href = '/', 100);
        }
      } else {
        await register(form.fullName, form.email, form.password);
        toast.success('Account created!');
        setTimeout(() => window.location.href = '/', 100);
      }
    } catch (err) { toast.error(err.message); }
    finally { setLoading(false); }
  };

  const onChange = e => setForm({ ...form, [e.target.name]: e.target.value });

  const STATS = [
    { label: 'Currencies',  to: 161,  fmt: v => `${Math.floor(v)}+`,           delay: 100 },
    { label: 'Daily Volume',to: 2.4,  fmt: v => `$${v.toFixed(1)}M`,           delay: 250 },
    { label: 'Uptime',      to: 99.9, fmt: v => `${v.toFixed(1)}%`,            delay: 400 },
    { label: 'Live Trades', to: null, fmt: null,                                delay: 0   },
  ];

  return (
    <>
      <style>{`
        @keyframes grad-sweep {
          0%   { background-position: 0% 50%; }
          50%  { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes pulse-dot {
          0%,100% { opacity:1; transform:scale(1); }
          50%      { opacity:0.45; transform:scale(0.75); }
        }
        @keyframes shimmer-btn {
          0%   { left:-20%; }
          60%  { left:120%; }
          100% { left:120%; }
        }
        .modal-input-glow:focus {
          outline: none;
          border-color: ${Y} !important;
          box-shadow: 0 0 0 3px rgba(252,213,53,0.15), 0 0 12px rgba(252,213,53,0.08) !important;
        }
      `}</style>

      <div style={{ minHeight: '100vh', display: 'flex', background: '#0b0e11', fontFamily: 'Inter,system-ui,sans-serif', WebkitFontSmoothing: 'antialiased' }}>

        {/* ══ LEFT: hero + public data ══ */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '48px 52px', borderRight: '1px solid rgba(255,255,255,0.06)', position: 'relative', overflow: 'hidden', minWidth: 0 }}>

          <ConstellationCanvas />

          {/* content sits above canvas */}
          <div style={{ position: 'relative', zIndex: 1 }}>

            {/* Brand */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 48 }}>
              <div style={{ width: 38, height: 38, borderRadius: 9, background: Y, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 16px rgba(252,213,53,0.5), 0 0 32px rgba(252,213,53,0.2)', flexShrink: 0 }}>
                <HubIcon size={22} color="#0c1016"/>
              </div>
              <div>
                <div style={{ fontSize: 17, fontWeight: 800, color: Y, letterSpacing: '-0.3px', lineHeight: 1.1 }}>Nexus</div>
                <div style={{ fontSize: 9.5, color: '#4a5d70', letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 1 }}>Financial Platform</div>
              </div>
            </div>

            {/* Gradient headline */}
            <h2 style={{
              fontSize: 31, fontWeight: 800, lineHeight: 1.22, marginBottom: 14, maxWidth: 400,
              background: 'linear-gradient(90deg, #fcd535 0%, #ffffff 45%, #fcd535 80%, #ffffff 100%)',
              backgroundSize: '200% 200%',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
              animation: 'grad-sweep 5s ease infinite',
            }}>
              Multi-currency trading<br/>built for everyone.
            </h2>
            <p style={{ fontSize: 13.5, color: '#4a5d70', lineHeight: 1.75, marginBottom: 40, maxWidth: 370 }}>
              Send money, trade currencies P2P, and manage wallets across 161+ global currencies — all in one place.
            </p>

            {/* Stats */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 36 }}>
              {STATS.map((s, i) => (
                <div key={s.label} style={{ background: 'rgba(20,28,38,0.85)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 10, padding: '13px 16px', flex: 1, backdropFilter: 'blur(8px)' }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: Y, fontFamily: 'monospace', letterSpacing: '-0.5px', lineHeight: 1 }}>
                    {s.to !== null
                      ? <CountUp to={s.to} delay={s.delay} fmt={s.fmt}/>
                      : <motion.span key={liveTrades} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>{liveTrades}</motion.span>
                    }
                  </div>
                  <div style={{ fontSize: 10.5, color: '#4a5d70', marginTop: 4 }}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Market snapshot header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: GREEN, display: 'inline-block', boxShadow: `0 0 6px ${GREEN}`, animation: 'pulse-dot 2s ease-in-out infinite', flexShrink: 0 }}/>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', color: '#4a5d70' }}>Market snapshot · live</span>
            </div>

            {/* Rate rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {rates.map((r, i) => {
                const flash = flashing[r.pair];
                const pct = r.changePct;
                const pctStr = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
                return (
                  <div key={r.pair} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '8px 14px', borderRadius: 8,
                    background: 'rgba(20,28,38,0.8)', border: '1px solid rgba(255,255,255,0.04)',
                    borderLeft: `3px solid ${r.up ? GREEN : RED}`,
                    backdropFilter: 'blur(6px)',
                    transition: 'background 0.2s',
                  }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6a7d90', fontFamily: 'monospace', width: 70, flexShrink: 0 }}>{r.pair}</span>
                    <motion.span
                      key={r.display}
                      initial={{ opacity: 0.4, y: flash === 'up' ? -4 : flash === 'down' ? 4 : 0 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3 }}
                      style={{ fontSize: 13, fontWeight: 700, color: flash ? (r.up ? GREEN : RED) : '#ccd6e0', fontFamily: 'monospace', flex: 1, transition: 'color 0.4s' }}
                    >
                      {r.display}
                    </motion.span>
                    <Sparkline points={SPARKLINES[i]} up={r.up}/>
                    <span style={{
                      fontSize: 10, fontWeight: 700,
                      padding: '2px 8px', borderRadius: 999, flexShrink: 0,
                      background: r.up ? 'rgba(14,203,129,0.10)' : 'rgba(246,70,93,0.10)',
                      color: r.up ? GREEN : RED,
                      border: `1px solid ${r.up ? 'rgba(14,203,129,0.20)' : 'rgba(246,70,93,0.20)'}`,
                      fontFamily: 'monospace',
                    }}>
                      {pctStr}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ══ RIGHT: auth form ══ */}
        <div style={{ width: 420, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 32px', background: '#0b0e11' }}>
          <motion.div
            style={{ width: '100%' }}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.38, ease: 'easeOut' }}
          >
            {/* Glassmorphism card */}
            <div style={{
              background: 'rgba(10,14,22,0.82)',
              backdropFilter: 'blur(24px)',
              border: '1px solid rgba(252,213,53,0.07)',
              borderRadius: 20,
              padding: '32px 28px 28px',
              boxShadow: '0 8px 40px rgba(0,0,0,0.45), 0 0 0 1px rgba(252,213,53,0.03) inset, 0 0 60px rgba(252,213,53,0.02)',
            }}>

              {/* Logo with golden halo */}
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                <div style={{ position: 'relative', display: 'inline-flex', marginBottom: 16 }}>
                  {/* Halo */}
                  <div style={{ position: 'absolute', inset: -14, borderRadius: '50%', background: 'radial-gradient(circle, rgba(252,213,53,0.22) 0%, transparent 70%)', filter: 'blur(6px)', pointerEvents: 'none' }}/>
                  <motion.div
                    style={{ width: 50, height: 50, borderRadius: 13, background: Y, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}
                    animate={{ boxShadow: [
                      '0 0 20px rgba(252,213,53,0.4), 0 0 40px rgba(252,213,53,0.12)',
                      '0 0 28px rgba(252,213,53,0.6), 0 0 56px rgba(252,213,53,0.20)',
                      '0 0 20px rgba(252,213,53,0.4), 0 0 40px rgba(252,213,53,0.12)',
                    ]}}
                    transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                  >
                    <HubIcon size={30} color="#0c1016"/>
                  </motion.div>
                </div>

                <h1 style={{ fontSize: 19, fontWeight: 800, color: '#dde8f0', letterSpacing: '-0.3px', marginBottom: 5 }}>
                  {requiresOtp ? 'Two-factor auth' : isLogin ? 'Welcome back' : 'Create account'}
                </h1>
                <p style={{ fontSize: 12.5, color: '#4a5d70' }}>
                  {requiresOtp
                    ? 'Enter the 6-digit code from your authenticator'
                    : isLogin ? 'Sign in to your Nexus account' : 'Join Nexus Financial Platform'}
                </p>
              </div>

              {/* Tab toggle */}
              {!requiresOtp && (
                <div style={{ display: 'flex', gap: 4, padding: 4, background: '#141c26', borderRadius: 10, marginBottom: 22, border: '1px solid rgba(255,255,255,0.06)' }}>
                  {['Sign In', 'Register'].map((label, i) => {
                    const active = (i === 0) === isLogin;
                    return (
                      <button key={label} onClick={() => setIsLogin(i === 0)} style={{
                        flex: 1, padding: '8px 0', borderRadius: 7, border: 'none', cursor: 'pointer',
                        fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                        color: active ? '#0c1016' : '#4a5d70',
                        background: active ? Y : 'transparent',
                        boxShadow: active ? '0 2px 10px rgba(252,213,53,0.28)' : 'none',
                        transition: 'all 0.18s',
                      }}>
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {requiresOtp ? (
                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: '#4a5d70', marginBottom: 6 }}>Authenticator Code</label>
                    <input type="text" value={otpCode} onChange={e => setOtpCode(e.target.value)}
                      placeholder="123456" required maxLength={6}
                      className="modal-input-glow"
                      style={{ width: '100%', textAlign: 'center', letterSpacing: 8, fontSize: 18 }}/>
                  </div>
                ) : (
                  <>
                    <AnimatePresence>
                      {!isLogin && (
                        <motion.div key="fname" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }}>
                          <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: '#4a5d70', marginBottom: 6 }}>Full Name</label>
                          <input type="text" name="fullName" value={form.fullName} onChange={onChange} placeholder="John Doe" required className="modal-input-glow" style={{ width: '100%' }}/>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div>
                      <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: '#4a5d70', marginBottom: 6 }}>Email</label>
                      <input type="email" name="email" value={form.email} onChange={onChange} placeholder="you@example.com" required className="modal-input-glow" style={{ width: '100%' }}/>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: '#4a5d70', marginBottom: 6 }}>Password</label>
                      <input type="password" name="password" value={form.password} onChange={onChange} placeholder="••••••••" required className="modal-input-glow" style={{ width: '100%' }}/>
                      {!isLogin && <PasswordStrength password={form.password}/>}
                    </div>
                  </>
                )}

                {/* Submit button with shimmer */}
                <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 10, marginTop: 4 }}>
                  <motion.button
                    type="submit"
                    disabled={loading}
                    className="btn-glow"
                    style={{ width: '100%', position: 'relative', overflow: 'hidden' }}
                    whileHover={{ scale: loading ? 1 : 1.015 }}
                    whileTap={{ scale: loading ? 1 : 0.985 }}
                    onMouseEnter={() => setBtnHover(true)}
                    onMouseLeave={() => setBtnHover(false)}
                  >
                    {btnHover && !loading && (
                      <span style={{
                        position: 'absolute', top: 0, bottom: 0, width: 64,
                        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent)',
                        transform: 'skewX(-18deg)',
                        animation: 'shimmer-btn 1.1s ease forwards',
                        pointerEvents: 'none',
                      }}/>
                    )}
                    {loading
                      ? <span className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" style={{ display: 'inline-block' }}/>
                      : requiresOtp ? 'Verify Code' : isLogin ? 'Sign In' : 'Create Account'}
                  </motion.button>
                </div>
              </form>

              {!requiresOtp && (
                <p style={{ textAlign: 'center', fontSize: 12, marginTop: 18, color: '#4a5d70' }}>
                  {isLogin ? "Don't have an account? " : 'Already have an account? '}
                  <button onClick={() => setIsLogin(!isLogin)} style={{ color: Y, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12 }}>
                    {isLogin ? 'Register here' : 'Sign in'}
                  </button>
                </p>
              )}

            </div>
          </motion.div>
        </div>

      </div>
    </>
  );
}
