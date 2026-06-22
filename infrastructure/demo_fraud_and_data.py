#!/usr/bin/env python3
"""
FinTech Bank Application — Fraud Demonstration & Ledger Population Script
=========================================================================
Registers accounts, creates wallets, deposits funds, runs marketplace and
P2P escrow trades, does sends/scheduled-transfers, and deliberately triggers
all 5 fraud detection algorithms.

Prerequisites: pip install requests
Run from:      Bank Application/infrastructure/
Target:        http://localhost:8080 (API Gateway must be running)
"""

import requests
import time
import json
import random
from datetime import datetime, timedelta

BASE_URL  = "http://localhost:8080"
MAIN_EMAIL    = "ubaig4567@gmail.com"
MAIN_PASSWORD = "123456"

# ─────────────────────────────────────────────────────────────────────────────
#  Helpers
# ─────────────────────────────────────────────────────────────────────────────

def banner(title):
    w = 64
    print(f"\n{'━'*w}")
    print(f"  {title}")
    print(f"{'━'*w}")

def step(msg):
    print(f"    ✓  {msg}")

def warn(msg):
    print(f"    ⚠  {msg}")

def api(method, path, token=None, data=None, quiet=False):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    url = f"{BASE_URL}{path}"
    try:
        resp = getattr(requests, method.lower())(
            url, headers=headers,
            json=data if data else None,
            timeout=20
        )
        if resp.status_code in [200, 201]:
            try:
                return resp.json()
            except Exception:
                return {"ok": True}
        else:
            if not quiet:
                warn(f"{method} {path} → {resp.status_code}: {resp.text[:160]}")
            return None
    except Exception as e:
        warn(f"{method} {path} → {e}")
        return None

# ─────────────────────────────────────────────────────────────────────────────
#  Auth
# ─────────────────────────────────────────────────────────────────────────────

def register(name, email, password):
    r = api("POST", "/api/auth/register", data={
        "fullName": name, "email": email, "password": password
    }, quiet=True)
    if r and r.get("token"):
        step(f"Registered  : {email}  (id={r.get('user', {}).get('id')})")
        return r["token"], r.get("user", {}).get("id")
    # Already exists — just log in
    return login(email, password)

def login(email, password):
    r = api("POST", "/api/auth/login", data={"email": email, "password": password})
    if r and r.get("token"):
        step(f"Logged in   : {email}  (id={r.get('user', {}).get('id')})")
        return r["token"], r.get("user", {}).get("id")
    warn(f"Login FAILED for {email}")
    return None, None

# ─────────────────────────────────────────────────────────────────────────────
#  Wallets
# ─────────────────────────────────────────────────────────────────────────────

def create_wallet(token, currency):
    r = api("POST", "/api/wallets", token=token,
            data={"currency": currency}, quiet=True)
    if r and r.get("id"):
        step(f"Wallet      : {currency}  (id={r['id']})")
        return r["id"]
    return None

def get_wallets(token):
    return api("GET", "/api/wallets", token=token) or []

def find_wallet(token, currency):
    for w in get_wallets(token):
        if w.get("currency") == currency and not w.get("systemWallet"):
            return w["id"]
    return None

def ensure_wallet(token, currency):
    wid = find_wallet(token, currency)
    if not wid:
        wid = create_wallet(token, currency)
    return wid

# ─────────────────────────────────────────────────────────────────────────────
#  Transactions
# ─────────────────────────────────────────────────────────────────────────────

def deposit(token, wallet_id, amount, method="BANK_TRANSFER", ref="ACCT-DEMO"):
    r = api("POST", f"/api/wallets/{wallet_id}/deposit", token=token, data={
        "amount": amount,
        "paymentMethod": method,
        "paymentDetails": ref
    })
    if r is not None:
        step(f"Deposit     : +{amount:>10}  wallet={wallet_id}  [{method}]")
    time.sleep(0.4)   # allow Kafka → wallet balance update
    return r

def withdraw(token, wallet_id, amount):
    r = api("POST", f"/api/wallets/{wallet_id}/withdraw", token=token,
            data={"amount": amount})
    if r is not None:
        step(f"Withdraw    : -{amount:>10}  wallet={wallet_id}")
    return r

def send_money(token, from_wallet_id, dest_user_id, amount):
    r = api("POST", f"/api/wallets/{from_wallet_id}/transfer", token=token,
            data={"destinationUserId": dest_user_id, "amount": amount})
    if r is not None:
        step(f"Send        : {amount:>10}  wallet={from_wallet_id} → user={dest_user_id}")
    return r

def scheduled_transfer(token, from_wallet_id, receiver_user_id, amount,
                       currency, sched_type="ONCE", days_offset=1):
    start_at = (datetime.now() + timedelta(days=days_offset)).isoformat()
    r = api("POST", f"/api/wallets/{from_wallet_id}/scheduled-transfers", token=token,
            data={
                "receiverUserId": receiver_user_id,
                "amount": amount,
                "currency": currency,
                "scheduleType": sched_type,
                "startAt": start_at,
                "note": f"Demo {sched_type} transfer"
            })
    if r is not None:
        step(f"Scheduled   : {amount:>10} {currency}  [{sched_type}]  wallet={from_wallet_id}")
    return r

# ─────────────────────────────────────────────────────────────────────────────
#  Trades
# ─────────────────────────────────────────────────────────────────────────────

def oracle_rates(token, base="USD"):
    r = api("GET", f"/api/trades/oracle/rates?base={base}", token=token)
    return (r or {}).get("rates", {})

def create_trade(token, sell_cur, buy_cur, sell_amt, rate,
                 trade_type="DIRECT", allow_partial=True, payment_details=None,
                 expiry_hours=48):
    data = {
        "sellCurrency": sell_cur,
        "buyCurrency":  buy_cur,
        "sellAmount":   sell_amt,
        "exchangeRate": rate,
        "tradeType":    trade_type,
        "allowPartialFill": allow_partial,
        "expirationHours":  expiry_hours
    }
    if payment_details:
        data["paymentDetails"] = payment_details
    r = api("POST", "/api/trades", token=token, data=data)
    if r and r.get("id"):
        step(f"Trade {trade_type:<6}: {sell_amt:>8} {sell_cur}→{buy_cur}  @{rate}  (id={r['id']})")
        return r["id"]
    return None

def accept_trade(token, trade_id):
    r = api("POST", f"/api/trades/{trade_id}/accept", token=token)
    if r is not None:
        step(f"Accept      : trade={trade_id}")
    return r

def partial_accept(token, trade_id, fill_amount):
    r = api("POST", f"/api/trades/{trade_id}/partial-accept", token=token,
            data={"fillAmount": fill_amount})
    if r is not None:
        step(f"PartialFill : trade={trade_id}  fill={fill_amount}")
    return r

def cancel_trade(token, trade_id):
    r = api("DELETE", f"/api/trades/{trade_id}", token=token)
    if r is not None:
        step(f"Cancel      : trade={trade_id}")
    return r

# ─────────────────────────────────────────────────────────────────────────────
#  Escrow lifecycle helpers
# ─────────────────────────────────────────────────────────────────────────────

def mark_paid(buyer_token, trade_id):
    r = api("POST", f"/api/trades/escrow/{trade_id}/mark-paid", token=buyer_token)
    if r is not None:
        step(f"MarkPaid    : escrow trade={trade_id}")
    return r

def confirm_escrow(seller_token, trade_id):
    r = api("POST", f"/api/trades/escrow/{trade_id}/confirm", token=seller_token)
    if r is not None:
        step(f"Confirm     : escrow trade={trade_id} → SETTLED")
    return r

def dispute_escrow(token, trade_id, reason, evidence="Payment screenshot provided"):
    r = api("POST", f"/api/trades/escrow/{trade_id}/dispute", token=token,
            data={"reason": reason, "evidence": evidence})
    if r is not None:
        step(f"Dispute     : escrow trade={trade_id} → DISPUTED")
    return r

# ─────────────────────────────────────────────────────────────────────────────
#  MAIN
# ─────────────────────────────────────────────────────────────────────────────

def main():
    print("\n" + "█"*64)
    print("  FinTech Fraud Demo + Ledger Population  —  Starting…")
    print("█"*64)

    # ─────────────────────────────────────────────────────────────────────
    banner("1 / 13   Account Setup")

    main_token, main_id = login(MAIN_EMAIL, MAIN_PASSWORD)
    if not main_token:
        print("\n  [FATAL] Cannot reach the API Gateway at http://localhost:8080")
        print("  Make sure all Docker containers are running and try again.\n")
        return

    alice_token,   alice_id   = register("Alice Thornton", "alice.thornton.demo@fintech.local", "Demo@4321!")
    bob_token,     bob_id     = register("Bob Harrison",   "bob.harrison.demo@fintech.local",   "Demo@4321!")
    charlie_token, charlie_id = register("Charlie Vance",  "charlie.vance.demo@fintech.local",  "Demo@4321!")

    if not all([alice_token, bob_token, charlie_token]):
        print("\n  [FATAL] Could not create all demo accounts. Exiting.\n")
        return

    print(f"\n  IDs → main={main_id}  alice={alice_id}  bob={bob_id}  charlie={charlie_id}")

    # ─────────────────────────────────────────────────────────────────────
    banner("2 / 13   Wallet Creation")

    for tok, label in [
        (main_token,    "Main"),
        (alice_token,   "Alice"),
        (bob_token,     "Bob"),
        (charlie_token, "Charlie"),
    ]:
        for cur in ["USD", "EUR", "GBP"]:
            ensure_wallet(tok, cur)
            time.sleep(0.15)

    ensure_wallet(main_token, "BTC")
    ensure_wallet(main_token, "ETH")

    # Collect wallet IDs
    mu  = find_wallet(main_token,    "USD")
    me  = find_wallet(main_token,    "EUR")
    mg  = find_wallet(main_token,    "GBP")
    au  = find_wallet(alice_token,   "USD")
    ae  = find_wallet(alice_token,   "EUR")
    bu  = find_wallet(bob_token,     "USD")
    be  = find_wallet(bob_token,     "EUR")
    cu  = find_wallet(charlie_token, "USD")
    ce  = find_wallet(charlie_token, "EUR")

    # ─────────────────────────────────────────────────────────────────────
    banner("3 / 13   Initial Funding Deposits")

    print("  ── Main user ──")
    deposit(main_token, mu, 80000, "BANK_TRANSFER", "MAIN-USD-INIT")
    deposit(main_token, me, 40000, "BANK_TRANSFER", "MAIN-EUR-INIT")
    deposit(main_token, mg, 25000, "BANK_TRANSFER", "MAIN-GBP-INIT")
    time.sleep(2)

    print("  ── Alice ──")
    deposit(alice_token, au, 30000, "BANK_TRANSFER", "ALICE-USD-INIT")
    deposit(alice_token, ae, 15000, "BANK_TRANSFER", "ALICE-EUR-INIT")
    time.sleep(2)

    print("  ── Bob ──")
    deposit(bob_token, bu, 25000, "BANK_TRANSFER", "BOB-USD-INIT")
    deposit(bob_token, be, 12000, "BANK_TRANSFER", "BOB-EUR-INIT")
    time.sleep(2)

    print("  ── Charlie ──")
    deposit(charlie_token, cu, 20000, "BANK_TRANSFER", "CHARLIE-USD-INIT")
    deposit(charlie_token, ce, 10000, "BANK_TRANSFER", "CHARLIE-EUR-INIT")
    time.sleep(2)

    # ─────────────────────────────────────────────────────────────────────
    banner("4 / 13   Send Money  (ubaig4567@gmail.com → others)")

    print("  ── Main → Alice ──")
    send_money(main_token, mu, alice_id,   500)
    send_money(main_token, mu, alice_id,   750)
    send_money(main_token, mu, alice_id,  1000)
    send_money(main_token, mu, alice_id,  1500)

    print("  ── Main → Bob ──")
    send_money(main_token, mu, bob_id,     800)
    send_money(main_token, mu, bob_id,    1200)
    send_money(main_token, mu, bob_id,     600)

    print("  ── Main → Charlie ──")
    send_money(main_token, mu, charlie_id,  900)
    send_money(main_token, mu, charlie_id,  650)

    print("  ── Cross-user sends ──")
    send_money(alice_token,   au, bob_id,      350)
    send_money(alice_token,   au, charlie_id,  420)
    send_money(bob_token,     bu, charlie_id,  250)
    send_money(charlie_token, cu, alice_id,    300)
    send_money(bob_token,     bu, main_id,     180)

    # ─────────────────────────────────────────────────────────────────────
    banner("5 / 13   Scheduled Transfers")

    # Re-check wallets after sends
    mu  = find_wallet(main_token,    "USD")
    au  = find_wallet(alice_token,   "USD")
    bu  = find_wallet(bob_token,     "USD")
    cu  = find_wallet(charlie_token, "USD")

    scheduled_transfer(main_token,    mu, alice_id,   100, "USD", "DAILY",   days_offset=0)
    scheduled_transfer(main_token,    mu, bob_id,     250, "USD", "WEEKLY",  days_offset=1)
    scheduled_transfer(main_token,    mu, charlie_id, 500, "USD", "MONTHLY", days_offset=2)
    scheduled_transfer(alice_token,   au, main_id,   150, "USD", "ONCE",    days_offset=1)
    scheduled_transfer(bob_token,     bu, alice_id,   75, "USD", "DAILY",   days_offset=0)
    scheduled_transfer(charlie_token, cu, bob_id,    200, "USD", "WEEKLY",  days_offset=3)

    # ─────────────────────────────────────────────────────────────────────
    banner("6 / 13   Marketplace DIRECT Trades")

    rates   = oracle_rates(main_token, "USD")
    eur_r   = round(rates.get("EUR", 0.92),  6)
    gbp_r   = round(rates.get("GBP", 0.79),  6)
    inr_r   = round(rates.get("INR", 83.50), 6)
    print(f"  Live rates  USD→EUR={eur_r}  USD→GBP={gbp_r}  USD→INR={inr_r}")

    eur_usd_r = round(1 / eur_r, 6) if eur_r else 1.09
    gbp_usd_r = round(1 / gbp_r, 6) if gbp_r else 1.27

    # ── Trade 1: Main sells USD→EUR, Alice buys ──
    t1 = create_trade(main_token, "USD", "EUR", 3000, eur_r)
    time.sleep(0.8)
    if t1: accept_trade(alice_token, t1); time.sleep(1)

    # ── Trade 2: Alice sells EUR→USD, Bob buys ──
    t2 = create_trade(alice_token, "EUR", "USD", 2000, eur_usd_r)
    time.sleep(0.8)
    if t2: accept_trade(bob_token, t2); time.sleep(1)

    # ── Trade 3: Bob sells USD→GBP, Charlie buys ──
    t3 = create_trade(bob_token, "USD", "GBP", 1500, gbp_r)
    time.sleep(0.8)
    if t3: accept_trade(charlie_token, t3); time.sleep(1)

    # ── Trade 4: Main creates partial-fill USD→EUR (5000) ──
    t4 = create_trade(main_token, "USD", "EUR", 5000, eur_r, allow_partial=True)
    time.sleep(0.8)
    if t4:
        partial_accept(alice_token,   t4, 1000); time.sleep(0.6)
        partial_accept(bob_token,     t4, 1000); time.sleep(0.6)
        partial_accept(charlie_token, t4, 1000); time.sleep(0.6)

    # ── Trade 5: Main sells EUR→GBP ──
    eur_gbp_r = round(gbp_r / eur_r, 6) if (eur_r and gbp_r) else 0.86
    t5 = create_trade(main_token, "EUR", "GBP", 2000, eur_gbp_r)
    time.sleep(0.8)
    if t5: accept_trade(charlie_token, t5); time.sleep(1)

    # ── Trade 6: Charlie sells USD→EUR ──
    t6 = create_trade(charlie_token, "USD", "EUR", 1000, eur_r)
    time.sleep(0.8)
    if t6: accept_trade(main_token, t6); time.sleep(1)

    # ── Trade 7: Bob sells EUR→GBP ──
    t7 = create_trade(bob_token, "EUR", "GBP", 1200, eur_gbp_r)
    time.sleep(0.8)
    if t7: accept_trade(alice_token, t7); time.sleep(1)

    # ── Trade 8: Main creates and cancels (tests refund flow) ──
    t8 = create_trade(main_token, "USD", "EUR", 500, eur_r)
    time.sleep(0.8)
    if t8: cancel_trade(main_token, t8); time.sleep(0.5)

    # ─────────────────────────────────────────────────────────────────────
    banner("7 / 13   P2P Escrow Trades")

    # ── Escrow 1: Main → Alice  (full lifecycle → SETTLED) ──
    p1 = create_trade(
        main_token, "USD", "EUR", 1000, eur_r,
        trade_type="ESCROW",
        payment_details="PayPal: alice@paypal.com | Note: ref DEMO-P2P-001"
    )
    time.sleep(1)
    if p1:
        accept_trade(alice_token, p1);    time.sleep(1)
        mark_paid(alice_token, p1);       time.sleep(0.6)
        confirm_escrow(main_token, p1);   time.sleep(1)

    # ── Escrow 2: Alice → Bob  (full lifecycle → SETTLED) ──
    p2 = create_trade(
        alice_token, "EUR", "USD", 800, eur_usd_r,
        trade_type="ESCROW",
        payment_details="Barclays Bank | Sort: 20-00-00 | Acc: 55779911"
    )
    time.sleep(1)
    if p2:
        accept_trade(bob_token, p2);      time.sleep(1)
        mark_paid(bob_token, p2);         time.sleep(0.6)
        confirm_escrow(alice_token, p2);  time.sleep(1)

    # ── Escrow 3: Bob → Charlie  (DISPUTED — ready for admin arbitration) ──
    p3 = create_trade(
        bob_token, "USD", "EUR", 600, eur_r,
        trade_type="ESCROW",
        payment_details="Wise Transfer | Ref: BHAM2024DEMO"
    )
    time.sleep(1)
    if p3:
        accept_trade(charlie_token, p3);  time.sleep(1)
        mark_paid(charlie_token, p3);     time.sleep(0.6)
        dispute_escrow(
            charlie_token, p3,
            reason="Seller has not confirmed payment received after 48 hours",
            evidence="Wire transfer receipt: TX#WS-998827 dated today, amount 600 USD"
        )
        time.sleep(0.5)

    # ── Escrow 4: Charlie → Main  (DISPUTED — second dispute for admin) ──
    p4 = create_trade(
        charlie_token, "USD", "EUR", 400, eur_r,
        trade_type="ESCROW",
        payment_details="CashApp: $ubaig | Reference: CASH-DEMO-004"
    )
    time.sleep(1)
    if p4:
        accept_trade(main_token, p4);     time.sleep(1)
        mark_paid(main_token, p4);        time.sleep(0.6)
        dispute_escrow(
            main_token, p4,
            reason="Charlie sent incorrect amount — sent $380 instead of $400",
            evidence="Bank statement screenshot showing $380 received"
        )
        time.sleep(0.5)

    # ─────────────────────────────────────────────────────────────────────
    banner("8 / 13   FRAUD #1 — VELOCITY BREACH  (main user)")
    print("  Firing 13 rapid deposits in quick succession…")
    print("  Threshold: > 10 deposits/withdrawals in 60 minutes")

    for i in range(13):
        deposit(main_token, mu, 200, "UPI", f"UPI-VELOCITY-{i+1:03d}")

    print("\n  → Expect VELOCITY_BREACH alert for main user")
    time.sleep(2)

    # ─────────────────────────────────────────────────────────────────────
    banner("9 / 13   FRAUD #2 — STRUCTURING  (bob)")
    print("  4 deposits between $8,000–$9,999 within 24 hours…")
    print("  Threshold: ≥ 3 transactions in the $8,000–$9,999 range")

    # Fund Bob first
    deposit(bob_token, bu, 60000, "BANK_TRANSFER", "BOB-FUND-STRUCTURING")
    time.sleep(2)

    for amt in [8100, 8750, 9250, 9800]:
        deposit(bob_token, bu, amt, "BANK_TRANSFER", f"BOB-STRUCT-{amt}")

    print("\n  → Expect STRUCTURING (CRITICAL) alert for Bob → auto-freeze")
    time.sleep(2)

    # ─────────────────────────────────────────────────────────────────────
    banner("10 / 13  FRAUD #3 — ESCALATING SIZES  (charlie)")
    print("  Starting at $100, finishing at $15,000 (150x increase)…")
    print("  Threshold: last amount / first amount > 10x within 24h")

    # Fund charlie
    deposit(charlie_token, cu, 50000, "BANK_TRANSFER", "CHARLIE-FUND-ESCALATION")
    time.sleep(2)

    for amt in [100, 130, 160, 140, 180, 210, 190, 230, 260, 1800, 4500, 15000]:
        deposit(charlie_token, cu, amt, "BANK_TRANSFER", f"CHARLIE-ESC-{amt}")
        time.sleep(0.2)

    print("\n  → Expect ESCALATING_SIZES (HIGH) alert for Charlie")
    time.sleep(2)

    # ─────────────────────────────────────────────────────────────────────
    banner("11 / 13  FRAUD #4 — STATISTICAL ANOMALY  (alice, Z-Score > 3)")
    print("  Building baseline of ~$300 transactions, then one at $18,000…")
    print("  Threshold: |amount − mean| / stdDev  > 3.0")

    # Fund Alice
    deposit(alice_token, au, 80000, "BANK_TRANSFER", "ALICE-FUND-ZSCORE")
    time.sleep(2)

    baseline_amounts = [295, 310, 305, 298, 312, 307, 303, 316, 294, 308, 301, 315]
    for amt in baseline_amounts:
        deposit(alice_token, au, amt, "BANK_TRANSFER", f"ALICE-BASE-{amt}")
        time.sleep(0.15)

    # Now the massive outlier
    deposit(alice_token, au, 18000, "BANK_TRANSFER", "ALICE-ZSCORE-OUTLIER")

    print("\n  → Expect STATISTICAL_ANOMALY (HIGH) for Alice  (Z-Score >> 3.0)")
    time.sleep(2)

    # ─────────────────────────────────────────────────────────────────────
    banner("12 / 13  FRAUD #5 — IQR OUTLIER  (alice, upper-fence breach)")
    print("  After 50+ similar-range entries, one amount far above IQR fence…")
    print("  Threshold: amount > Q3 + 1.5 × IQR")

    # Add 10 more IQR baseline entries then an outlier
    for amt in [280, 320, 300, 290, 315, 305, 310, 295, 308, 312]:
        deposit(alice_token, au, amt, "BANK_TRANSFER", f"ALICE-IQR-{amt}")
        time.sleep(0.15)

    deposit(alice_token, au, 9500, "BANK_TRANSFER", "ALICE-IQR-OUTLIER-9500")
    print("\n  → Expect IQR_OUTLIER (MEDIUM) for Alice")
    time.sleep(2)

    # ─────────────────────────────────────────────────────────────────────
    banner("13 / 13  Extra Ledger Volume — Withdrawals, Sends, Trades")

    print("  ── Additional sends for ledger depth ──")
    mu = find_wallet(main_token,    "USD")
    au = find_wallet(alice_token,   "USD")
    bu = find_wallet(bob_token,     "USD") if bob_token else None
    cu = find_wallet(charlie_token, "USD")

    for _ in range(6):
        send_money(main_token,    mu, alice_id,   random.randint(100, 600))
        time.sleep(0.25)
        if alice_token and au:
            send_money(alice_token, au, charlie_id, random.randint(50,  300))
        time.sleep(0.25)

    print("  ── Withdrawals for DEBIT entries ──")
    for amt in [300, 450, 200, 550, 175, 625]:
        withdraw(main_token, mu, amt)
        time.sleep(0.4)

    me = find_wallet(main_token, "EUR")
    if me:
        for amt in [150, 280, 320]:
            withdraw(main_token, me, amt)
            time.sleep(0.3)

    print("  ── More marketplace trades ──")
    for _ in range(4):
        sell_amt = random.randint(400, 1800)
        t = create_trade(charlie_token, "USD", "EUR", sell_amt, eur_r)
        time.sleep(0.6)
        if t:
            accept_trade(main_token, t)
            time.sleep(0.8)

    for _ in range(3):
        sell_amt = random.randint(300, 1000)
        t = create_trade(alice_token, "USD", "GBP", sell_amt, gbp_r)
        time.sleep(0.6)
        if t:
            accept_trade(charlie_token, t)
            time.sleep(0.8)

    # ─────────────────────────────────────────────────────────────────────
    print("\n\n" + "█"*64)
    print("  COMPLETE — Here's what was generated:")
    print("█"*64)
    print("""
  Accounts
  ─────────────────────────────────────────────
  4 users: main (ubaig4567@gmail.com), alice, bob, charlie

  Wallets
  ─────────────────────────────────────────────
  ~14 wallets  (USD/EUR/GBP per user, BTC+ETH for main)

  Transactions (ledger entries)
  ─────────────────────────────────────────────
  ~40  deposits          (initial funding + fraud patterns)
  ~10  withdrawals
  ~25  P2P sends
    6  scheduled transfers  (ONCE/DAILY/WEEKLY/MONTHLY)
  ~30  trade fills         (DIRECT + ESCROW)
  Total ledger entries ≈ 120–150 DEBIT+CREDIT pairs

  Marketplace (DIRECT) Trades
  ─────────────────────────────────────────────
  8 trades:  full-fill, partial-fill, and 1 cancelled

  P2P Escrow Trades
  ─────────────────────────────────────────────
  4 escrows:
    • Escrow 1 (main→alice):    SETTLED ✓
    • Escrow 2 (alice→bob):     SETTLED ✓
    • Escrow 3 (bob→charlie):   DISPUTED — pending admin arbitration
    • Escrow 4 (charlie→main):  DISPUTED — pending admin arbitration

  Fraud Alerts Expected
  ─────────────────────────────────────────────
  ✓ VELOCITY_BREACH      → main user   (13 tx in < 1 min)
  ✓ STRUCTURING          → bob         (4 tx $8,100–$9,800 in 24h)  → AUTO-FREEZE
  ✓ ESCALATING_SIZES     → charlie     ($100 → $15,000 = 150x)
  ✓ STATISTICAL_ANOMALY  → alice       ($18,000 vs mean ~$305, Z > 40)
  ✓ IQR_OUTLIER          → alice       ($9,500 >> IQR fence ~$355)

  Next Steps
  ─────────────────────────────────────────────
  1. Open /admin/fraud  → live fraud alert stream
  2. Bob will be auto-frozen (STRUCTURING is CRITICAL severity)
  3. Arbitrate the 2 disputed escrows from the P2P Trades page
  4. Open /ledger       → each wallet now has a full transaction history
  5. Open /wallets      → balances updated in real time
    """)

if __name__ == "__main__":
    main()
