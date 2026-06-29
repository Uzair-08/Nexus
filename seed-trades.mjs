// seed-trades.mjs — create 10 marketplace DIRECT trades without triggering fraud
import { execSync } from 'child_process';

const BASE = 'http://localhost:8080';

const log = {
  info:  (m) => console.log(`\x1b[36m[INFO]\x1b[0m  ${m}`),
  ok:    (m) => console.log(`\x1b[32m[OK]\x1b[0m    ${m}`),
  warn:  (m) => console.log(`\x1b[33m[WARN]\x1b[0m  ${m}`),
  error: (m) => console.log(`\x1b[31m[ERR]\x1b[0m   ${m}`),
};

async function api(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

async function registerOrLogin(user) {
  try {
    const d = await api('POST', '/api/auth/register', user);
    return { token: d.token, userId: d.user.id };
  } catch {
    const d = await api('POST', '/api/auth/login', { email: user.email, password: user.password });
    return { token: d.token, userId: d.user.id };
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// 5 traders × 2 wallets × small deposits (max $2k each — well under all fraud thresholds)
const TRADERS = [
  { fullName: 'Trader One',   email: 'trader1@demo.com', password: '123456' },
  { fullName: 'Trader Two',   email: 'trader2@demo.com', password: '123456' },
  { fullName: 'Trader Three', email: 'trader3@demo.com', password: '123456' },
  { fullName: 'Trader Four',  email: 'trader4@demo.com', password: '123456' },
  { fullName: 'Trader Five',  email: 'trader5@demo.com', password: '123456' },
];

// 10 diverse trades: [traderIndex, sellCurrency, buyCurrency, sellAmount, partialFill]
const TRADE_PLAN = [
  [0, 'EUR', 'USD', 500,  true],
  [0, 'GBP', 'USD', 300,  false],
  [1, 'JPY', 'USD', 50000, true],
  [1, 'CAD', 'EUR', 800,  false],
  [2, 'AUD', 'GBP', 600,  true],
  [2, 'CHF', 'USD', 400,  false],
  [3, 'INR', 'USD', 40000, true],
  [3, 'SGD', 'EUR', 700,  false],
  [4, 'MXN', 'USD', 8000, true],
  [4, 'AED', 'USD', 1000, false],
];

// Wallets needed per trader (sellCurrency of their trades)
const WALLETS_NEEDED = [
  ['EUR', 'GBP'],   // trader 0
  ['JPY', 'CAD'],   // trader 1
  ['AUD', 'CHF'],   // trader 2
  ['INR', 'SGD'],   // trader 3
  ['MXN', 'AED'],   // trader 4
];

// Small deposit amounts per currency (safe, well under $10k USD equiv)
const DEPOSIT_AMOUNTS = {
  EUR: 600, GBP: 400, JPY: 60000, CAD: 900,
  AUD: 700, CHF: 500, INR: 50000, SGD: 800,
  MXN: 10000, AED: 1200,
};

(async () => {
  log.info('=== Seeding 10 marketplace trades ===');

  // 1. Register/login all traders
  log.info('Registering traders...');
  const sessions = [];
  for (const t of TRADERS) {
    const s = await registerOrLogin(t);
    sessions.push(s);
    log.ok(`${t.email} → userId=${s.userId}`);
  }

  // 2. Fetch oracle rates once
  log.info('Fetching oracle rates...');
  const ratesRes = await api('GET', '/api/trades/oracle/rates?base=USD', null, sessions[0].token);
  const usdRates = ratesRes.rates; // { EUR: 0.92, GBP: 0.78, ... }

  function getRate(sell, buy) {
    // rate = how many BUY per 1 SELL
    if (sell === 'USD') return usdRates[buy] ?? 1;
    const sellToUsd = sell === 'USD' ? 1 : (1 / (usdRates[sell] ?? 1));
    const usdToBuy  = buy  === 'USD' ? 1 : (usdRates[buy]  ?? 1);
    return parseFloat((sellToUsd * usdToBuy).toFixed(6));
  }

  // 3. Create wallets and deposit for each trader
  log.info('Creating wallets and depositing...');
  const walletMap = {}; // "traderIdx:currency" → walletId

  for (let i = 0; i < TRADERS.length; i++) {
    const { token, userId } = sessions[i];
    const currencies = WALLETS_NEEDED[i];

    // Fetch existing wallets to avoid duplicate creation
    const existing = await api('GET', '/api/wallets', null, token);
    const existingCurrencies = new Set(existing.map(w => w.currency));

    for (const cur of currencies) {
      let walletId;
      const found = existing.find(w => w.currency === cur);
      if (found) {
        walletId = found.id;
        log.info(`  ${TRADERS[i].email}: existing ${cur} wallet #${walletId}`);
      } else {
        const w = await api('POST', '/api/wallets', { currency: cur }, token);
        walletId = w.id;
        log.ok(`  ${TRADERS[i].email}: created ${cur} wallet #${walletId}`);
      }
      walletMap[`${i}:${cur}`] = walletId;

      // Deposit only if balance is low
      const bal = parseFloat(found?.availableBalance ?? '0');
      const needed = DEPOSIT_AMOUNTS[cur] ?? 500;
      if (bal < needed * 0.5) {
        await api('POST', `/api/wallets/${walletId}/deposit`, {
          amount: needed,
          paymentMethod: 'BANK_TRANSFER',
          paymentDetails: `Seed deposit for ${cur} wallet`,
        }, token);
        log.ok(`  Deposited ${needed} ${cur}`);
        await sleep(300);
      } else {
        log.info(`  ${cur} already funded (${bal}), skipping deposit`);
      }
    }
  }

  // Wait for Kafka to propagate balances
  log.info('Waiting 6s for balance propagation...');
  await sleep(6000);

  // 4. Create 10 trades
  log.info('Creating trades...');
  const created = [];
  for (const [ti, sell, buy, amount, partial] of TRADE_PLAN) {
    const { token } = sessions[ti];
    const walletId = walletMap[`${ti}:${sell}`];
    if (!walletId) { log.warn(`No wallet for trader ${ti} ${sell}, skipping`); continue; }

    const rate = getRate(sell, buy);
    try {
      const trade = await api('POST', '/api/trades', {
        sellCurrency: sell,
        buyCurrency: buy,
        sellAmount: amount,
        exchangeRate: rate,
        tradeType: 'DIRECT',
        allowPartialFill: partial,
        expirationHours: 72,
      }, token);
      log.ok(`Trade #${trade.id}: sell ${amount} ${sell} → ${buy} @ ${rate} (partial=${partial})`);
      created.push(trade.id);
    } catch (e) {
      log.error(`Failed ${sell}→${buy}: ${e.message}`);
    }
    await sleep(200);
  }

  log.info(`\n=== Done! Created ${created.length}/10 DIRECT trades: [${created.join(', ')}] ===`);

  // 5. Create 5 ESCROW trades for the P2P section
  log.info('\nCreating 5 ESCROW trades for P2P marketplace...');

  // Escrow trades: [traderIndex, sellCurrency, buyCurrency, sellAmount, paymentDetails]
  const ESCROW_PLAN = [
    [0, 'EUR', 'USD', 200, 'Bank Transfer — IBAN: DE89 3704 0044 0532 0130 00'],
    [1, 'CAD', 'GBP', 250, 'Wise transfer to: trader2@demo.com'],
    [2, 'CHF', 'EUR', 180, 'SEPA transfer — BIC: UBSWCHZH80A'],
    [3, 'INR', 'USD', 15000, 'UPI ID: trader4@okaxis'],
    [4, 'AED', 'EUR', 400, 'Bank transfer — SWIFT: ADIBAEADADX'],
  ];

  const escrowCreated = [];
  for (const [ti, sell, buy, amount, paymentDetails] of ESCROW_PLAN) {
    const { token } = sessions[ti];
    const walletId = walletMap[`${ti}:${sell}`];
    if (!walletId) { log.warn(`No wallet for trader ${ti} ${sell}, skipping`); continue; }

    const rate = getRate(sell, buy);
    try {
      const trade = await api('POST', '/api/trades', {
        sellCurrency: sell,
        buyCurrency: buy,
        sellAmount: amount,
        exchangeRate: rate,
        tradeType: 'ESCROW',
        allowPartialFill: false,
        expirationHours: 72,
        paymentDetails,
      }, token);
      log.ok(`Escrow Trade #${trade.id}: sell ${amount} ${sell} → ${buy} @ ${rate}`);
      escrowCreated.push(trade.id);
    } catch (e) {
      log.error(`Failed escrow ${sell}→${buy}: ${e.message}`);
    }
    await sleep(200);
  }

  log.info(`\n=== Done! Created ${escrowCreated.length}/5 ESCROW trades: [${escrowCreated.join(', ')}] ===`);
  log.info('\nAll done! Check /trades for DIRECT and /p2p for ESCROW trades.');
})();
