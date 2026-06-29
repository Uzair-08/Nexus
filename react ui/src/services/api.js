

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080';


export const getToken = () => localStorage.getItem('ft_token');
export const setToken = (t) => localStorage.setItem('ft_token', t);
export const clearToken = () => { localStorage.removeItem('ft_token'); localStorage.removeItem('ft_user'); };
export const getUser = () => { try { return JSON.parse(localStorage.getItem('ft_user')); } catch { return null; } };
export const setUser = (u) => localStorage.setItem('ft_user', JSON.stringify(u));
export const isLoggedIn = () => !!getToken();


let onUnauthorized = null;
export const setOnUnauthorized = (fn) => { onUnauthorized = fn; };

export async function request(method, path, body, noAuth = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (!noAuth && getToken()) headers['Authorization'] = 'Bearer ' + getToken();
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(BASE + path, opts);
  if (res.status === 401) {
    if (path.includes('/api/auth/login')) {
      const textResponse = await res.text();
      let errorMsg = 'No user exists with these credentials.';
      try {
         const data = JSON.parse(textResponse);
         if (data.message || data.error) errorMsg = data.message || data.error;
      } catch (e) {}
      throw new Error(errorMsg);
    }
    clearToken();
    if (onUnauthorized) onUnauthorized();
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new Error('Session expired. Please log in again.');
  }
  // 403 = business logic forbidden (frozen account, wrong role, etc.) — do NOT log out
  if (res.status === 403) {
    const text403 = await res.text();
    let msg403 = 'Access denied.';
    try { const d = JSON.parse(text403); msg403 = d.message || d.error || msg403; } catch {}
    throw new Error(msg403);
  }
  if (res.status === 204) return null;

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }

  if (!res.ok) {
    const msg = (data && (data.message || data.error)) || text || `Error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}


export async function register(fullName, email, password) {
  const data = await request('POST', '/api/auth/register', { fullName, email, password }, true);
  setToken(data.token); setUser(data.user);
  return data;
}

export async function login(email, password) {
  const data = await request('POST', '/api/auth/login', { email, password }, true);
  if (data.requiresOtp) return data;
  setToken(data.token); setUser(data.user);
  return data;
}

export async function login2fa(tempToken, otpCode) {
  const data = await request('POST', '/api/auth/login/2fa', { tempToken, otpCode }, true);
  setToken(data.token); setUser(data.user);
  return data;
}

export async function updateProfile(fullName, oldPassword, newPassword) {
  const data = await request('PATCH', '/api/auth/profile', { fullName, oldPassword, newPassword });
  setToken(data.token); setUser(data.user);
  return data;
}

export async function uploadAvatar(file) {
  const fd = new FormData(); fd.append('file', file);
  const headers = { 'Authorization': 'Bearer ' + getToken() };
  const res = await fetch(BASE + '/api/auth/profile/avatar', { method: 'PUT', headers, body: fd });
  if (!res.ok) throw new Error('Avatar upload failed');
  return res.json();
}

export async function uploadKyc(file) {
  const fd = new FormData(); fd.append('file', file);
  const headers = { 'Authorization': 'Bearer ' + getToken() };
  const res = await fetch(BASE + '/api/auth/profile/kyc', { method: 'POST', headers, body: fd });
  if (!res.ok) throw new Error('KYC upload failed');
  return res.ok;
}

export const sendPhoneOtp = (phoneNumber) => request('POST', '/api/auth/profile/phone/send-otp', { phoneNumber });
export const verifyPhoneOtp = (otpCode) => request('POST', '/api/auth/profile/phone/verify', { otpCode });
export const setup2fa = () => request('POST', '/api/auth/profile/2fa/setup');
export const verify2fa = (otpCode) => request('POST', '/api/auth/profile/2fa/verify', { otpCode });
export const disable2fa = () => request('DELETE', '/api/auth/profile/2fa');

export const getSessions = () => request('GET', '/api/auth/profile/sessions');
export const revokeSession = (id) => request('DELETE', `/api/auth/profile/sessions/${id}`);
export const getLoginHistory = () => request('GET', '/api/auth/profile/login-history');

export const getTraderStats = () => request('GET', '/api/auth/profile/stats');
export const updatePreferences = (data) => request('PUT', '/api/auth/profile/preferences', data);
export const updateNotifications = (data) => request('PUT', '/api/auth/profile/notifications', data);

export const exportProfileData = () => request('GET', '/api/auth/profile/export');
export const deactivateAccount = () => request('POST', '/api/auth/profile/deactivate');

export function logout() { clearToken(); }

export async function refreshToken() {
  const data = await request('POST', '/api/auth/refresh', null);
  setToken(data.token);
  setUser(data.user);
  return data;
}


export function getTokenExpiryMs() {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.exp ? payload.exp * 1000 : null;
  } catch { return null; }
}


export const getWallets = () => request('GET', '/api/wallets');
export const getWallet = (id) => request('GET', '/api/wallets/' + id);
export const createWallet = (currency) => request('POST', '/api/wallets', { currency });
export const deposit = (walletId, amount, paymentMethod, paymentDetails) => request('POST', `/api/wallets/${walletId}/deposit`, { amount, paymentMethod, paymentDetails });
export const withdraw = (walletId, amount) => request('POST', `/api/wallets/${walletId}/withdraw`, { amount });


export const getOpenTrades = (page = 0, size = 10, sellCurr = '', buyCurr = '', tradeType = 'DIRECT') => {
  let url = `/api/trades?page=${page}&size=${size}&tradeType=${tradeType}`;
  if (sellCurr) url += `&sellCurrency=${sellCurr}`;
  if (buyCurr) url += `&buyCurrency=${buyCurr}`;
  return request('GET', url);
};
export const getMyTrades = (page = 0, size = 10) => request('GET', `/api/trades/my?page=${page}&size=${size}`);
export const getTrade = (id) => request('GET', '/api/trades/' + id);
export const getTradeFills = (id) => request('GET', `/api/trades/${id}/fills`);

// DIRECT trade: instant wallet-to-wallet exchange
export const createDirectTrade = (sellCurrency, buyCurrency, sellAmount, exchangeRate, expirationHours, allowPartialFill = true) =>
  request('POST', '/api/trades', { sellCurrency, buyCurrency, sellAmount, exchangeRate, expirationHours, allowPartialFill, tradeType: 'DIRECT' });

// ESCROW trade: external payment with seller's funds locked in escrow until confirmation
export const createEscrowTrade = (sellCurrency, buyCurrency, sellAmount, exchangeRate, expirationHours, paymentDetails) =>
  request('POST', '/api/trades', { sellCurrency, buyCurrency, sellAmount, exchangeRate, expirationHours, allowPartialFill: false, tradeType: 'ESCROW', paymentDetails });

// Generic createTrade (for backwards compat) — maps tradeType param
export const createTrade = (sellCurrency, buyCurrency, sellAmount, exchangeRate, expirationHours, allowPartialFill = true, tradeType = 'DIRECT', paymentDetails = null) =>
  request('POST', '/api/trades', { sellCurrency, buyCurrency, sellAmount, exchangeRate, expirationHours, allowPartialFill, tradeType, paymentDetails });

export const acceptTrade = (id) => request('POST', `/api/trades/${id}/accept`);
export const partialAcceptTrade = (id, fillAmount) => request('POST', `/api/trades/${id}/partial-accept`, { fillAmount });
export const updateTrade = (id, sellAmount, exchangeRate) => request('PUT', `/api/trades/${id}`, { sellAmount, exchangeRate });
export const deleteTrade = (id) => request('DELETE', `/api/trades/${id}`);
export const getTradeSummary = () => request('GET', '/api/trades/me/summary');
export const getOracleRates = (base) => request('GET', `/api/trades/oracle/rates?base=${base}`);
export const getConversionPreview = (fromCurrency, toCurrency, amount) => request('GET', `/api/trades/convert/preview?fromCurrency=${fromCurrency}&toCurrency=${toCurrency}&amount=${amount}`);

// Direct wallet-to-wallet P2P transfer (no escrow, no marketplace)
export const directTransfer = (fromWalletId, destinationUserId, amount) => request('POST', `/api/wallets/${fromWalletId}/transfer`, { destinationUserId, amount });

// AI Co-Pilot
export const aiChat = (message, history) => request('POST', '/api/ai/chat', { message, history });
export const aiExecute = (intents) => request('POST', '/api/ai/execute', { intents });
export const getConditionalOrders = () => request('GET', '/api/ai/orders');
export const cancelConditionalOrder = (id) => request('DELETE', `/api/ai/orders/${id}`);

// Escrow
export const getEscrow = (tradeId) => request('GET', `/api/trades/escrow/${tradeId}`);
export const markEscrowPaid = (tradeId) => request('POST', `/api/trades/escrow/${tradeId}/mark-paid`);
export const confirmEscrow = (tradeId) => request('POST', `/api/trades/escrow/${tradeId}/confirm`);
export const disputeEscrow = (tradeId, reason, evidence) => request('POST', `/api/trades/escrow/${tradeId}/dispute`, { reason, evidence });
export const getMyEscrows = () => request('GET', '/api/trades/escrow/my');
export const getDisputedEscrows = () => request('GET', '/api/trades/escrow/admin/disputes');
export const arbitrateEscrow = (escrowId, resolution, action) => request('POST', `/api/trades/escrow/admin/${escrowId}/arbitrate`, { resolution, action });

// Trade Rings (CircularSettlement) removed — dead endpoint, no active UI

// Ledger
export const getLedger = (walletId, page = 0, size = 20) => request('GET', `/api/ledger/wallet/${walletId}?page=${page}&size=${size}`);
export const getPortfolioHistory = (range) => request('GET', `/api/ledger/portfolio/history?range=${range}`);
export const getAuditLedger = (page = 0, size = 10) => request('GET', `/api/ledger/admin/audit?page=${page}&size=${size}`);


export const getMetricsUsers = () => request('GET', '/api/auth/admin/metrics/users');
export const getLiquidity = () => request('GET', '/api/wallets/admin/metrics/liquidity');
export const getRevenue = () => request('GET', '/api/wallets/admin/metrics/revenue');
export const getRiskProfile = (userId) => request('GET', `/api/fraud/profile/${userId}`);
export const getFraudAlerts = () => request('GET', '/api/fraud/alerts');
export const getMyFraudAlerts = () => request('GET', '/api/fraud/alerts/my');
export const updateFraudAlertStatus = (alertId, status) => request('PATCH', `/api/fraud/alerts/${alertId}/status?status=${status}`);
export const freezeUser = (userId) => request('POST', `/api/fraud/users/${userId}/freeze`);
export const unfreezeUser = (userId) => request('POST', `/api/fraud/users/${userId}/unfreeze`);
export const fetchUserFraudAlerts = (userId) => request('GET', `/api/fraud/alerts/user/${userId}`);

export const getScheduledTransfers = (walletId) =>
  request('GET', `/api/wallets/${walletId}/scheduled-transfers`);

export const createScheduledTransfer = (walletId, data) =>
  request('POST', `/api/wallets/${walletId}/scheduled-transfers`, data);

export const cancelScheduledTransfer = (walletId, transferId) =>
  request('PATCH', `/api/wallets/${walletId}/scheduled-transfers/${transferId}/cancel`);

export const pauseScheduledTransfer = (walletId, transferId) =>
  request('PATCH', `/api/wallets/${walletId}/scheduled-transfers/${transferId}/pause`);

export const resumeScheduledTransfer = (walletId, transferId) =>
  request('PATCH', `/api/wallets/${walletId}/scheduled-transfers/${transferId}/resume`);

export const toggleFreezeWallet = (walletId) => request('POST', `/api/wallets/admin/${walletId}/toggle-freeze`);
export const getAllWallets = () => request('GET', '/api/wallets/admin/all');
export const getGlobalAudit = (page = 0, size = 50) => request('GET', `/api/ledger/admin/audit?page=${page}&size=${size}`);
export const promoteUser = (userId) => request('POST', `/api/auth/admin/users/${userId}/promote`);
export const getPendingKyc = () => request('GET', '/api/auth/admin/kyc/pending');
export const approveKyc = (userId) => request('POST', `/api/auth/admin/users/${userId}/kyc-approve`);
export const rejectKyc = (userId, reason) => request('POST', `/api/auth/admin/users/${userId}/kyc-reject`, { reason });
export const getHealth = async (service = '') => {
  try {
    const path = service ? `/api/${service}/health` : '/actuator/health';
    const res = await fetch(BASE + path);
    return res.ok ? await res.json() : { status: 'DOWN' };
  } catch {
    return { status: 'DOWN' };
  }
};


export const CURRENCY_NAMES = {
  USD: "US Dollar",
  AED: "UAE Dirham",
  AFN: "Afghan Afghani",
  ALL: "Albanian Lek",
  AMD: "Armenian Dram",
  ANG: "Netherlands Antillean Guilder",
  AOA: "Angolan Kwanza",
  ARS: "Argentine Peso",
  AUD: "Australian Dollar",
  AWG: "Aruban Florin",
  AZN: "Azerbaijani Manat",
  BAM: "Bosnia-Herzegovina Convertible Mark",
  BBD: "Barbadian Dollar",
  BDT: "Bangladeshi Taka",
  BGN: "Bulgarian Lev",
  BHD: "Bahraini Dinar",
  BIF: "Burundian Franc",
  BMD: "Bermudian Dollar",
  BND: "Brunei Dollar",
  BOB: "Bolivian Boliviano",
  BRL: "Brazilian Real",
  BSD: "Bahamian Dollar",
  BTN: "Bhutanese Ngultrum",
  BWP: "Botswanan Pula",
  BYN: "Belarusian Ruble",
  BZD: "Belize Dollar",
  CAD: "Canadian Dollar",
  CDF: "Congolese Franc",
  CHF: "Swiss Franc",
  CLF: "Chilean Unit of Account (UF)",
  CLP: "Chilean Peso",
  CNH: "Chinese Yuan (Offshore)",
  CNY: "Chinese Yuan",
  COP: "Colombian Peso",
  CRC: "Costa Rican Colón",
  CUP: "Cuban Peso",
  CVE: "Cape Verdean Escudo",
  CZK: "Czech Koruna",
  DJF: "Djiboutian Franc",
  DKK: "Danish Krone",
  DOP: "Dominican Peso",
  DZD: "Algerian Dinar",
  EGP: "Egyptian Pound",
  ERN: "Eritrean Nakfa",
  ETB: "Ethiopian Birr",
  EUR: "Euro",
  FJD: "Fijian Dollar",
  FKP: "Falkland Islands Pound",
  FOK: "Faroese Króna",
  GBP: "British Pound Sterling",
  GEL: "Georgian Lari",
  GGP: "Guernsey Pound",
  GHS: "Ghanaian Cedi",
  GIP: "Gibraltar Pound",
  GMD: "Gambian Dalasi",
  GNF: "Guinean Franc",
  GTQ: "Guatemalan Quetzal",
  GYD: "Guyanaese Dollar",
  HKD: "Hong Kong Dollar",
  HNL: "Honduran Lempira",
  HRK: "Croatian Kuna",
  HTG: "Haitian Gourde",
  HUF: "Hungarian Forint",
  IDR: "Indonesian Rupiah",
  ILS: "Israeli New Shekel",
  IMP: "Isle of Man Pound",
  INR: "Indian Rupee",
  IQD: "Iraqi Dinar",
  IRR: "Iranian Rial",
  ISK: "Icelandic Króna",
  JEP: "Jersey Pound",
  JMD: "Jamaican Dollar",
  JOD: "Jordanian Dinar",
  JPY: "Japanese Yen",
  KES: "Kenyan Shilling",
  KGS: "Kyrgystani Som",
  KHR: "Cambodian Riel",
  KID: "Kiribati Dollar",
  KMF: "Comorian Franc",
  KRW: "South Korean Won",
  KWD: "Kuwaiti Dinar",
  KYD: "Cayman Islands Dollar",
  KZT: "Kazakhstani Tenge",
  LAK: "Laotian Kip",
  LBP: "Lebanese Pound",
  LKR: "Sri Lankan Rupee",
  LRD: "Liberian Dollar",
  LSL: "Lesotho Loti",
  LYD: "Libyan Dinar",
  MAD: "Moroccan Dirham",
  MDL: "Moldovan Leu",
  MGA: "Malagasy Ariary",
  MKD: "Macedonian Denar",
  MMK: "Myanmar Kyat",
  MNT: "Mongolian Tögrög",
  MOP: "Macanese Pataca",
  MRU: "Mauritanian Ouguiya",
  MUR: "Mauritian Rupee",
  MVR: "Maldivian Rufiyaa",
  MWK: "Malawian Kwacha",
  MXN: "Mexican Peso",
  MYR: "Malaysian Ringgit",
  MZN: "Mozambican Metical",
  NAD: "Namibian Dollar",
  NGN: "Nigerian Naira",
  NIO: "Nicaraguan Córdoba",
  NOK: "Norwegian Krone",
  NPR: "Nepalese Rupee",
  NZD: "New Zealand Dollar",
  OMR: "Omani Rial",
  PAB: "Panamanian Balboa",
  PEN: "Peruvian Sol",
  PGK: "Papua New Guinean Kina",
  PHP: "Philippine Peso",
  PKR: "Pakistani Rupee",
  PLN: "Polish Złoty",
  PYG: "Paraguayan Guaraní",
  QAR: "Qatari Rial",
  RON: "Romanian Leu",
  RSD: "Serbian Dinar",
  RUB: "Russian Ruble",
  RWF: "Rwandan Franc",
  SAR: "Saudi Riyal",
  SBD: "Solomon Islands Dollar",
  SCR: "Seychellois Rupee",
  SDG: "Sudanese Pound",
  SEK: "Swedish Krona",
  SGD: "Singapore Dollar",
  SHP: "Saint Helena Pound",
  SLE: "Sierra Leonean Leone (new)",
  SLL: "Sierra Leonean Leone (old)",
  SOS: "Somali Shilling",
  SRD: "Surinamese Dollar",
  SSP: "South Sudanese Pound",
  STN: "São Tomé & Príncipe Dobra",
  SYP: "Syrian Pound",
  SZL: "Swazi Lilangeni",
  THB: "Thai Baht",
  TJS: "Tajikistani Somoni",
  TMT: "Turkmenistani Manat",
  TND: "Tunisian Dinar",
  TOP: "Tongan Paʻanga",
  TRY: "Turkish Lira",
  TTD: "Trinidad & Tobago Dollar",
  TVD: "Tuvaluan Dollar",
  TWD: "New Taiwan Dollar",
  TZS: "Tanzanian Shilling",
  UAH: "Ukrainian Hryvnia",
  UGX: "Ugandan Shilling",
  UYU: "Uruguayan Peso",
  UZS: "Uzbekistani Som",
  VES: "Venezuelan Bolívar",
  VND: "Vietnamese Đồng",
  VUV: "Vanuatu Vatu",
  WST: "Samoan Tālā",
  XAF: "Central African CFA Franc",
  XCD: "East Caribbean Dollar",
  XCG: "Caribbean Guilder",
  XDR: "IMF Special Drawing Rights",
  XOF: "West African CFA Franc",
  XPF: "CFP Franc",
  YER: "Yemeni Rial",
  ZAR: "South African Rand",
  ZMW: "Zambian Kwacha",
  ZWG: "Zimbabwe Gold",
  ZWL: "Zimbabwean Dollar",
};

// Derived from the authoritative name map above — single source of truth, no crypto.
export const CURRENCIES = Object.keys(CURRENCY_NAMES);

export const currName = (c) => CURRENCY_NAMES[c] || c;
export const fmt = (n) => parseFloat(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
export const fmtDate = (d) => { if (!d) return '—'; try { return new Date(d).toLocaleString(); } catch { return d; } };


