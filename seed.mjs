// seed.mjs — Nexus Financial Platform comprehensive demo seed script
// Usage: node seed.mjs
// Idempotent: safe to run multiple times; resets fraud state and fetches
// existing wallet IDs on re-run.

import { spawnSync } from 'child_process';

const BASE = 'http://localhost:8080';

// ── Console helpers ──────────────────────────────────────────────────────────
const C = { reset: '\x1b[0m', cyan: '\x1b[36m', green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', magenta: '\x1b[35m', bold: '\x1b[1m' };
const log = {
  info:    (m) => console.log(`${C.cyan}[INFO]${C.reset}  ${m}`),
  ok:      (m) => console.log(`${C.green}[OK]${C.reset}    ${m}`),
  warn:    (m) => console.log(`${C.yellow}[WARN]${C.reset}   ${m}`),
  err:     (m) => console.log(`${C.red}[ERR]${C.reset}    ${m}`),
  section: (t) => console.log(`\n${C.magenta}${C.bold}══════════════════════════════════════\n  ${t}\n══════════════════════════════════════${C.reset}\n`),
};

// ── psql helper — uses spawnSync so no shell quoting issues on Windows ────────
function psql(db, sql) {
  const r = spawnSync('docker', ['exec', 'nexus-postgres', 'psql', '-U', 'postgres', '-d', db, '-c', sql], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'psql error');
  return r.stdout;
}

// ── HTTP helper — never sends body for GET/HEAD ──────────────────────────────
async function api(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const isBodyless = method === 'GET' || method === 'HEAD';
  const res = await fetch(`${BASE}${path}`, {
    method, headers,
    ...(!isBodyless && body != null ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → HTTP ${res.status}: ${text.slice(0, 300)}`);
  try { return JSON.parse(text); } catch { return text; }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ── State ────────────────────────────────────────────────────────────────────
const tokens  = {};
const userIds = {};
const wallets = {};
const summary = { trades: [], schedules: [], alerts: [] };

const USERS = {
  admin:   { email: 'admin@fintech.com',       password: 'Admin@123', name: 'System Administrator' },
  ubaig:   { email: 'ubaig4567@gmail.com',      password: '123456',    name: 'Uzair Baig' },
  uzair:   { email: 'uzair.ahmed@zapcg.com',    password: '123456',    name: 'Uzair Ahmed' },
  alice:   { email: 'alice@demo.com',           password: '123456',    name: 'Alice Johnson' },
  bob:     { email: 'bob@demo.com',             password: '123456',    name: 'Bob Martinez' },
  charlie: { email: 'charlie@demo.com',         password: '123456',    name: 'Charlie Nguyen' },
  diana:   { email: 'diana@demo.com',           password: '123456',    name: 'Diana Patel' },
  eve:     { email: 'eve@demo.com',             password: '123456',    name: 'Eve Thompson' },
};

async function registerOrLogin(handle) {
  const u = USERS[handle];
  wallets[handle] = {};
  try { await api('POST', '/api/auth/register', { fullName: u.name, email: u.email, password: u.password }); } catch (_) {}
  const res = await api('POST', '/api/auth/login', { email: u.email, password: u.password });
  tokens[handle]  = res.token;
  userIds[handle] = res.user.id;
  log.ok(`  ${handle.padEnd(8)} id=${res.user.id}  ${u.email}`);
}

async function loadWallets(handle) {
  try {
    const all = await api('GET', '/api/wallets', null, tokens[handle]);
    if (Array.isArray(all)) for (const w of all) wallets[handle][w.currency] = w.id;
  } catch (_) {}
}

async function ensureWallet(handle, currency) {
  if (wallets[handle][currency]) {
    log.ok(`    ${handle}/${currency} → #${wallets[handle][currency]} (existing)`);
    return wallets[handle][currency];
  }
  try {
    const res = await api('POST', '/api/wallets', { currency }, tokens[handle]);
    wallets[handle][currency] = res.id;
    log.ok(`    ${handle}/${currency} → #${res.id} (new)`);
    return res.id;
  } catch (e) {
    if (e.message.includes('already exists') || e.message.includes('frozen')) {
      await loadWallets(handle);
      if (wallets[handle][currency]) {
        log.ok(`    ${handle}/${currency} → #${wallets[handle][currency]} (fetched)`);
        return wallets[handle][currency];
      }
    }
    log.err(`    ${handle}/${currency}: ${e.message.slice(0, 100)}`);
    return null;
  }
}

async function deposit(handle, currency, amount) {
  const wid = wallets[handle]?.[currency];
  if (!wid) { log.warn(`  skip deposit ${handle}/${currency}: no wallet id`); return; }
  await api('POST', `/api/wallets/${wid}/deposit`, {
    amount, paymentMethod: 'BANK_TRANSFER', paymentDetails: 'IBAN DE89370400440532013000',
  }, tokens[handle]);
  log.ok(`    ${handle}/${currency} +${amount.toLocaleString()}`);
}

// ════════════════════════════════════════════════════════════════════════════
//  1. ADMIN LOGIN
// ════════════════════════════════════════════════════════════════════════════
log.section('1 · Admin Login');
try {
  const res = await api('POST', '/api/auth/login', { email: USERS.admin.email, password: USERS.admin.password });
  tokens.admin  = res.token;
  userIds.admin = res.user.id;
  log.ok(`admin@fintech.com → id=${res.user.id}`);
} catch (e) { log.err(`Admin login failed: ${e.message}`); process.exit(1); }

// ════════════════════════════════════════════════════════════════════════════
//  2. REGISTER / LOGIN ALL USERS
// ════════════════════════════════════════════════════════════════════════════
log.section('2 · Users');
for (const h of ['ubaig', 'uzair', 'alice', 'bob', 'charlie', 'diana', 'eve']) {
  try { await registerOrLogin(h); } catch (e) { log.err(`${h}: ${e.message}`); }
}

// ════════════════════════════════════════════════════════════════════════════
//  RESET — clear all fraud state + unfreeze everyone (idempotent re-run support)
// ════════════════════════════════════════════════════════════════════════════
log.section('Reset — Clear fraud state & unfreeze all users');

// Flush Redis — clears velocity sliding-windows that persist across runs
try {
  const r = spawnSync('docker', ['exec', 'nexus-redis', 'redis-cli', 'FLUSHALL'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  log.ok('Redis FLUSHALL — velocity windows and rate-limit counters cleared');
} catch (e) { log.warn(`Redis flush: ${e.message.slice(0, 100)}`); }

// Truncate fraud tables so previous-run alerts don't cause frozen accounts
try {
  psql('nexus_fraud_db', 'TRUNCATE TABLE fraud_alerts, user_risk_profiles, transaction_history CASCADE');
  log.ok('Fraud state cleared (alerts + risk profiles + transaction history)');
} catch (e) { log.warn(`Fraud table truncate: ${e.message.slice(0, 120)}`); }

// Unfreeze at auth DB level (fraud service API alone doesn't update auth DB)
try {
  psql('nexus_auth_db', "UPDATE users SET active = true, account_status = 'ACTIVE' WHERE role = 'USER'");
  log.ok('Auth DB: all user accounts set to ACTIVE');
} catch (e) { log.warn(`Auth unfreeze: ${e.message.slice(0, 120)}`); }

// Also call the fraud API unfreeze (updates fraud service internal state)
for (const [h, uid] of Object.entries(userIds)) {
  if (h === 'admin') continue;
  try { await api('POST', `/api/fraud/users/${uid}/unfreeze`, null, tokens.admin); } catch (_) {}
}
log.ok('Fraud service unfreeze called for all users');

// ════════════════════════════════════════════════════════════════════════════
//  3. LOAD EXISTING WALLETS + CREATE MISSING ONES
// ════════════════════════════════════════════════════════════════════════════
log.section('3 · Wallets');
for (const h of ['ubaig', 'uzair', 'alice', 'bob', 'charlie', 'diana', 'eve']) await loadWallets(h);

const walletPlan = {
  ubaig:   ['USD', 'EUR', 'PKR', 'INR'],
  uzair:   ['USD', 'EUR', 'GBP'],
  alice:   ['USD', 'EUR', 'CAD'],
  bob:     ['USD', 'GBP'],
  charlie: ['USD', 'EUR'],
  diana:   ['EUR', 'USD'],
  eve:     ['USD', 'JPY'],
};
for (const [handle, currencies] of Object.entries(walletPlan)) {
  for (const cur of currencies) await ensureWallet(handle, cur);
}

// ════════════════════════════════════════════════════════════════════════════
//  4. DEPOSITS
//     charlie already has balance from prior run. Skip charlie deposits to
//     keep its fraud-service lifetime_volume at 0 (just reset) so velocity
//     and structuring patterns cause the freeze, not the volume threshold.
// ════════════════════════════════════════════════════════════════════════════
log.section('4 · Deposits');
const depositPlan = [
  ['ubaig',   'USD',  80000], ['ubaig',  'EUR',  40000], ['ubaig',  'PKR', 5000000], ['ubaig',  'INR', 500000],
  ['uzair',   'USD',  50000], ['uzair',  'EUR',  25000], ['uzair',  'GBP',   20000],
  ['alice',   'USD',  30000], ['alice',  'EUR',  15000], ['alice',  'CAD',   10000],
  ['bob',     'USD',  20000], ['bob',    'GBP',  10000],
  ['charlie', 'USD',  50000], ['charlie', 'EUR', 30000],
  ['diana',   'EUR',  20000], ['diana',  'USD',  10000],
  ['eve',     'USD',  15000], ['eve',    'JPY', 500000],
];
for (const [h, c, a] of depositPlan) {
  try { await deposit(h, c, a); } catch (e) { log.err(`  deposit ${h}/${c}: ${e.message.slice(0, 100)}`); }
}

// Kafka propagation delay — wallet balances update asynchronously via ledger events
log.info('Waiting 5s for deposit events to propagate through Kafka...');
await sleep(5000);

// POST-DEPOSIT RESET: large deposits (ubaig ~$150k, uzair ~$105k USD-equivalent)
// breach the $100k auto-freeze threshold. Unfreeze all accounts and wipe the
// deposit-generated fraud data so charlie's demo section starts from a clean state.
log.info('Post-deposit: unfreezing auto-frozen accounts and clearing deposit fraud data...');
try {
  psql('nexus_auth_db', "UPDATE users SET active = true, account_status = 'ACTIVE' WHERE role = 'USER'");
  log.ok('Auth DB: all accounts reactivated (post-deposit)');
} catch (e) { log.warn(`Post-deposit auth unfreeze: ${e.message.slice(0, 100)}`); }
for (const [h, uid] of Object.entries(userIds)) {
  if (h === 'admin') continue;
  try { await api('POST', `/api/fraud/users/${uid}/unfreeze`, null, tokens.admin); } catch (_) {}
}
try {
  psql('nexus_fraud_db', 'TRUNCATE TABLE fraud_alerts, user_risk_profiles, transaction_history CASCADE');
  log.ok('Fraud state re-cleared — charlie demo will have a clean slate');
} catch (e) { log.warn(`Post-deposit fraud truncate: ${e.message.slice(0, 100)}`); }

// ════════════════════════════════════════════════════════════════════════════
//  5. DIRECT WALLET-TO-WALLET TRANSFERS
// ════════════════════════════════════════════════════════════════════════════
log.section('5 · Direct Transfers');
const transfers = [
  ['ubaig', 'USD', 'uzair',  5000, 'ubaig → uzair $5,000 USD'],
  ['alice', 'USD', 'bob',    2000, 'alice → bob $2,000 USD'],
  ['uzair', 'EUR', 'alice',  3000, 'uzair → alice €3,000 EUR'],
];
for (const [from, cur, to, amt, label] of transfers) {
  const wid = wallets[from]?.[cur];
  if (!wid) { log.warn(`skip: ${label}`); continue; }
  try {
    await api('POST', `/api/wallets/${wid}/transfer-direct`, { destinationUserId: userIds[to], amount: amt }, tokens[from]);
    log.ok(label);
  } catch (e) { log.err(`${label}: ${e.message.slice(0, 120)}`); }
}

// ════════════════════════════════════════════════════════════════════════════
//  6. LIVE EXCHANGE RATES (auth required at gateway level)
// ════════════════════════════════════════════════════════════════════════════
log.section('6 · Live Exchange Rates');
let R = { EUR: 0.874, GBP: 0.755, INR: 94.7, JPY: 161.6 };
try {
  const res = await api('GET', '/api/trades/oracle/rates?base=USD', null, tokens.admin);
  R = res.rates;
  log.ok(`EUR=${R.EUR?.toFixed(4)}  GBP=${R.GBP?.toFixed(4)}  INR=${R.INR?.toFixed(2)}  JPY=${R.JPY?.toFixed(2)}`);
} catch (e) { log.warn(`Rate fetch failed, using fallback: ${e.message.slice(0, 80)}`); }

// ════════════════════════════════════════════════════════════════════════════
//  7. DIRECT P2P TRADES
// ════════════════════════════════════════════════════════════════════════════
log.section('7 · Direct P2P Trades');

// Trade A: ubaig sells 2000 USD → EUR, partial fill
let ubaigTradeId;
try {
  const rate = parseFloat(R.EUR.toFixed(5));
  const t = await api('POST', '/api/trades', {
    sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: 2000, exchangeRate: rate,
    expirationHours: 48, allowPartialFill: true, tradeType: 'DIRECT',
  }, tokens.ubaig);
  ubaigTradeId = t.id;
  summary.trades.push({ id: t.id, desc: `ubaig DIRECT 2000 USD→EUR @ ${rate} (partial fill)` });
  log.ok(`Trade #${t.id}: ubaig DIRECT 2000 USD → EUR @ ${rate}`);
} catch (e) { log.err(`ubaig trade: ${e.message.slice(0, 120)}`); }

if (ubaigTradeId) {
  try {
    await api('POST', `/api/trades/${ubaigTradeId}/partial-accept`, { fillAmount: 500 }, tokens.uzair);
    log.ok(`  uzair partial-accepted 500 USD`);
    await sleep(500);
  } catch (e) { log.err(`  partial-accept: ${e.message.slice(0, 120)}`); }
  try {
    await api('POST', `/api/trades/${ubaigTradeId}/accept`, null, tokens.uzair);
    log.ok(`  uzair full-accepted remaining 1500 USD`);
  } catch (e) { log.err(`  full-accept: ${e.message.slice(0, 120)}`); }
}

// Trade B: alice sells 500 EUR → GBP
let aliceTradeId;
try {
  const eurGbp = parseFloat((R.GBP / R.EUR).toFixed(5));
  const t = await api('POST', '/api/trades', {
    sellCurrency: 'EUR', buyCurrency: 'GBP', sellAmount: 500, exchangeRate: eurGbp,
    expirationHours: 24, allowPartialFill: false, tradeType: 'DIRECT',
  }, tokens.alice);
  aliceTradeId = t.id;
  summary.trades.push({ id: t.id, desc: `alice DIRECT 500 EUR→GBP @ ${eurGbp}` });
  log.ok(`Trade #${t.id}: alice DIRECT 500 EUR → GBP @ ${eurGbp}`);
} catch (e) { log.err(`alice trade: ${e.message.slice(0, 120)}`); }

if (aliceTradeId) {
  try {
    await api('POST', `/api/trades/${aliceTradeId}/accept`, null, tokens.bob);
    log.ok(`  bob accepted trade #${aliceTradeId}`);
  } catch (e) { log.err(`  bob accept: ${e.message.slice(0, 120)}`); }
}

// ════════════════════════════════════════════════════════════════════════════
//  8. ESCROW TRADE — happy path (bob → diana)
// ════════════════════════════════════════════════════════════════════════════
log.section('8 · Escrow Trade — Happy Path');
let happyTradeId;
try {
  const rate = parseFloat(R.EUR.toFixed(5));
  const t = await api('POST', '/api/trades', {
    sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: 1000, exchangeRate: rate,
    expirationHours: 48, allowPartialFill: false, tradeType: 'ESCROW',
    paymentDetails: 'Bank transfer — IBAN: GB29NWBK60161331926819',
  }, tokens.bob);
  happyTradeId = t.id;
  summary.trades.push({ id: t.id, desc: 'bob ESCROW 1000 USD→EUR (completed)' });
  log.ok(`Trade #${t.id}: bob ESCROW 1000 USD → EUR`);
} catch (e) { log.err(`bob escrow: ${e.message.slice(0, 120)}`); }

if (happyTradeId) {
  try { await api('POST', `/api/trades/${happyTradeId}/accept`, null, tokens.diana); log.ok(`  diana accepted`); await sleep(700); }
  catch (e) { log.err(`  diana accept: ${e.message.slice(0, 120)}`); }
  try { await api('POST', `/api/trades/escrow/${happyTradeId}/mark-paid`, null, tokens.diana); log.ok(`  diana marked paid`); await sleep(700); }
  catch (e) { log.err(`  mark-paid: ${e.message.slice(0, 120)}`); }
  try { await api('POST', `/api/trades/escrow/${happyTradeId}/confirm`, null, tokens.bob); log.ok(`  bob confirmed — funds released ✓`); }
  catch (e) { log.err(`  confirm: ${e.message.slice(0, 120)}`); }
}

// ════════════════════════════════════════════════════════════════════════════
//  9. ESCROW TRADE — dispute flow (charlie → alice disputes)
// ════════════════════════════════════════════════════════════════════════════
log.section('9 · Escrow Trade — Dispute Flow');
let disputeTradeId, disputeEscrowId;
try {
  const rate = parseFloat(R.EUR.toFixed(5));
  const t = await api('POST', '/api/trades', {
    sellCurrency: 'USD', buyCurrency: 'EUR', sellAmount: 2000, exchangeRate: rate,
    expirationHours: 72, allowPartialFill: false, tradeType: 'ESCROW',
    paymentDetails: 'Wire — SWIFT: BARCGB22XXX, Account: 12345678',
  }, tokens.charlie);
  disputeTradeId = t.id;
  summary.trades.push({ id: t.id, desc: 'charlie ESCROW 2000 USD→EUR (disputed by alice)' });
  log.ok(`Trade #${t.id}: charlie ESCROW 2000 USD → EUR`);
} catch (e) { log.err(`charlie escrow: ${e.message.slice(0, 120)}`); }

if (disputeTradeId) {
  try { await api('POST', `/api/trades/${disputeTradeId}/accept`, null, tokens.alice); log.ok(`  alice accepted`); await sleep(700); }
  catch (e) { log.err(`  alice accept: ${e.message.slice(0, 120)}`); }
  try { await api('POST', `/api/trades/escrow/${disputeTradeId}/mark-paid`, null, tokens.alice); log.ok(`  alice marked paid`); await sleep(700); }
  catch (e) { log.err(`  mark-paid: ${e.message.slice(0, 120)}`); }
  try {
    const esc = await api('GET', `/api/trades/escrow/${disputeTradeId}`, null, tokens.alice);
    disputeEscrowId = esc.id;
    log.info(`  escrow id=${esc.id} state=${esc.state}`);
  } catch (e) { disputeEscrowId = disputeTradeId; }
  try {
    await api('POST', `/api/trades/escrow/${disputeTradeId}/dispute`, {
      reason: 'Seller not releasing funds — payment sent 48 hours ago',
      evidence: 'SWIFT receipt #TXN-20260623-9921',
    }, tokens.alice);
    log.ok(`  alice raised dispute`);
  } catch (e) { log.err(`  dispute: ${e.message.slice(0, 120)}`); }
  try {
    await api('POST', `/api/trades/escrow/admin/${disputeEscrowId}/arbitrate`, {
      resolution: 'Buyer provided valid payment proof. Releasing funds to buyer.',
      action: 'RELEASE_TO_BUYER',
    }, tokens.admin);
    log.ok(`  admin arbitrated → RELEASE_TO_BUYER`);
  } catch (e) { log.err(`  arbitrate: ${e.message.slice(0, 120)}`); }
}

// ════════════════════════════════════════════════════════════════════════════
//  10. SCHEDULED TRANSFERS
// ════════════════════════════════════════════════════════════════════════════
log.section('10 · Scheduled Transfers');
const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
const in2Days  = new Date(Date.now() + 172_800_000).toISOString();
const schedulePlan = [
  { handle: 'ubaig', cur: 'USD', label: 'ubaig → uzair $500 USD/week',
    body: { receiverUserId: userIds.uzair, amount: 500, currency: 'USD', note: 'Weekly payment', scheduleType: 'WEEKLY', startAt: tomorrow } },
  { handle: 'alice', cur: 'USD', label: 'alice → bob $300 USD/month',
    body: { receiverUserId: userIds.bob, amount: 300, currency: 'USD', note: 'Monthly retainer', scheduleType: 'MONTHLY', startAt: tomorrow } },
  { handle: 'eve', cur: 'USD', label: 'eve → diana $200 USD (once)',
    body: { receiverUserId: userIds.diana, amount: 200, currency: 'USD', note: 'Settlement', scheduleType: 'ONCE', startAt: in2Days } },
];
for (const { handle, cur, body, label } of schedulePlan) {
  const wid = wallets[handle]?.[cur];
  if (!wid) { log.warn(`skip ${label}`); continue; }
  try {
    const res = await api('POST', `/api/wallets/${wid}/scheduled-transfers`, body, tokens[handle]);
    summary.schedules.push({ id: res.id, desc: label });
    log.ok(label);
  } catch (e) { log.err(`${label}: ${e.message.slice(0, 120)}`); }
}

// ════════════════════════════════════════════════════════════════════════════
//  11. KYC — PENDING via psql → admin approve alice / reject charlie
// ════════════════════════════════════════════════════════════════════════════
log.section('11 · KYC');
try {
  psql('nexus_auth_db', `UPDATE users SET kyc_status='PENDING' WHERE email IN ('alice@demo.com', 'charlie@demo.com')`);
  log.ok('alice & charlie → PENDING via DB');
} catch (e) { log.warn(`psql KYC: ${e.message?.slice(0, 100)}`); }
try { await api('POST', `/api/auth/admin/users/${userIds.alice}/kyc-approve`, null, tokens.admin); log.ok('alice → APPROVED'); }
catch (e) { log.err(`alice kyc-approve: ${e.message.slice(0, 80)}`); }
try {
  await api('POST', `/api/auth/admin/users/${userIds.charlie}/kyc-reject`,
    { reason: 'Identity documents could not be verified — address mismatch' }, tokens.admin);
  log.ok('charlie → REJECTED');
} catch (e) { log.err(`charlie kyc-reject: ${e.message.slice(0, 80)}`); }

// ════════════════════════════════════════════════════════════════════════════
//  12. FRAUD DEMO
//      Velocity breach  → >10 txns/60 min      → HIGH alert → auto-freeze
//      Structuring      → 3× $8k–$9,999/24h    → blocked once charlie is frozen
// ════════════════════════════════════════════════════════════════════════════
log.section('12 · Fraud Demo');
const cWid = wallets.charlie?.USD;
if (!cWid) {
  log.err('charlie USD wallet not found — skipping fraud demo');
} else {
  // Velocity breach — >10 txns in 60 min → HIGH alert → auto-freeze
  const velocityTargets = [userIds.diana, userIds.eve, userIds.alice, userIds.uzair];
  log.info(`Velocity breach — 12 × $300 across 4 recipients (auto-freeze expected after ~11th)...`);
  for (let i = 0; i < 12; i++) {
    try {
      await api('POST', `/api/wallets/${cWid}/transfer-direct`,
        { destinationUserId: velocityTargets[i % velocityTargets.length], amount: 300 }, tokens.charlie);
      process.stdout.write(`${C.green}.${C.reset}`);
    } catch (e) { process.stdout.write(`${C.red}x${C.reset}`); }
    await sleep(100);
  }
  console.log();
  log.ok('Velocity breach triggered — charlie should now be frozen');

  await sleep(500);

  // Structuring — charlie already frozen; transfers fail but show fraud protection in action
  const structureTargets = [userIds.diana, userIds.eve, userIds.alice];
  log.info('Structuring attempt — 3 × $8,500 (charlie frozen → shows fraud protection working)...');
  for (let i = 0; i < 3; i++) {
    try {
      await api('POST', `/api/wallets/${cWid}/transfer-direct`,
        { destinationUserId: structureTargets[i], amount: 8500 }, tokens.charlie);
      log.ok(`  structuring ${i + 1}/3: $8,500`);
    } catch (e) { log.warn(`  structuring ${i + 1} blocked (charlie frozen): ${e.message.slice(0, 80)}`); }
    await sleep(300);
  }
  log.ok('Fraud demo complete — charlie CRITICAL + frozen');
}

// ════════════════════════════════════════════════════════════════════════════
//  13. ADMIN REVIEW
// ════════════════════════════════════════════════════════════════════════════
log.section('13 · Admin Review');

try {
  const alerts = await api('GET', '/api/fraud/alerts', null, tokens.admin);
  if (Array.isArray(alerts)) {
    log.ok(`Fraud alerts: ${alerts.length}`);
    summary.alerts = alerts;
  }
} catch (e) { log.err(`fraud/alerts: ${e.message.slice(0, 120)}`); }

try {
  const p = await api('GET', `/api/fraud/profile/${userIds.charlie}`, null, tokens.admin);
  log.ok(`charlie risk: level=${p.riskLevel} score=${p.riskScore} lifetimeVolume=${p.lifetimeVolume}`);
} catch (e) { log.err(`charlie profile: ${e.message.slice(0, 120)}`); }

try {
  const pending = await api('GET', '/api/auth/admin/kyc/pending', null, tokens.admin);
  log.ok(`KYC pending: ${Array.isArray(pending) ? pending.length : '?'} user(s)`);
} catch (e) { log.err(`kyc/pending: ${e.message.slice(0, 120)}`); }

try {
  const liq = await api('GET', '/api/wallets/admin/metrics/liquidity', null, tokens.admin);
  log.ok(`Liquidity: ${JSON.stringify(liq).slice(0, 120)}`);
} catch (e) { log.err(`liquidity: ${e.message.slice(0, 120)}`); }

try {
  const rev = await api('GET', '/api/wallets/admin/metrics/revenue', null, tokens.admin);
  log.ok(`Revenue: ${JSON.stringify(rev).slice(0, 120)}`);
} catch (e) { log.err(`revenue: ${e.message.slice(0, 120)}`); }

// ════════════════════════════════════════════════════════════════════════════
//  SUMMARY
// ════════════════════════════════════════════════════════════════════════════
log.section('SEED COMPLETE');

console.log('  Users:');
for (const h of ['admin', 'ubaig', 'uzair', 'alice', 'bob', 'charlie', 'diana', 'eve']) {
  if (userIds[h]) console.log(`    ${h.padEnd(10)} id=${String(userIds[h]).padEnd(4)}  ${USERS[h].email}`);
}
console.log('\n  Wallets:');
for (const [h, cm] of Object.entries(wallets)) {
  const pairs = Object.entries(cm).map(([c, id]) => `${c}=#${id}`).join('  ');
  if (pairs) console.log(`    ${h.padEnd(10)} ${pairs}`);
}
console.log('\n  Trades:');
for (const t of summary.trades) console.log(`    #${t.id}  ${t.desc}`);
console.log('\n  Schedules:');
for (const s of summary.schedules) console.log(`    ${(s.id?.toString().slice(0, 8) ?? '?') + '…'}  ${s.desc}`);
console.log('\n  Fraud alerts: ' + summary.alerts.length);
for (const a of summary.alerts) console.log(`    [${a.triggerEvent}] userId=${a.userId} — ${(a.description||'').slice(0, 70)}`);
console.log('\n  KYC: alice → VERIFIED | charlie → REJECTED');
console.log(`\n  Admin JWT:\n  ${tokens.admin}\n`);
