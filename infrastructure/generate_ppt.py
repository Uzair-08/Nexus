"""
FinTech Bank Application — Beautiful PPT Generator
Creates a 15-slide dark-theme presentation with amber accents.
Run: python generate_ppt.py
Output: FinTech_Bank_Application.pptx
"""

import sys, os
sys.stdout.reconfigure(encoding='utf-8')

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.oxml.ns import qn
from pptx.enum.dml import MSO_THEME_COLOR
import copy
from lxml import etree

# ─── Colour Palette ───────────────────────────────────────────────────────────
BG_DARK    = RGBColor(0x09, 0x09, 0x0F)   # near-black
BG_CARD    = RGBColor(0x13, 0x13, 0x1F)   # card bg
BG_CARD2   = RGBColor(0x1A, 0x1A, 0x2E)   # lighter card
AMBER      = RGBColor(0xF5, 0x9E, 0x0B)   # primary amber
AMBER_LT   = RGBColor(0xFC, 0xD3, 0x4D)   # light amber
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
GRAY       = RGBColor(0x94, 0x96, 0xAA)
GRAY_LT    = RGBColor(0xC8, 0xCA, 0xD8)
GREEN      = RGBColor(0x10, 0xB9, 0x81)
BLUE       = RGBColor(0x38, 0x82, 0xF6)
RED        = RGBColor(0xEF, 0x44, 0x44)
PURPLE     = RGBColor(0x8B, 0x5C, 0xF6)
TEAL       = RGBColor(0x06, 0xB6, 0xD4)

W  = Inches(13.33)   # widescreen 16:9
H  = Inches(7.5)

prs = Presentation()
prs.slide_width  = W
prs.slide_height = H

BLANK = prs.slide_layouts[6]   # completely blank


# ─── Low-level helpers ────────────────────────────────────────────────────────

def rgb_hex(c: RGBColor):
    return f"{c[0]:02X}{c[1]:02X}{c[2]:02X}"

def set_bg(slide, color: RGBColor):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color

def add_rect(slide, x, y, w, h, fill: RGBColor = None, alpha=None,
             line_color=None, line_width=Pt(0)):
    shape = slide.shapes.add_shape(1, x, y, w, h)          # MSO_SHAPE_TYPE.RECTANGLE=1
    sf = shape.fill
    if fill:
        sf.solid()
        sf.fore_color.rgb = fill
    else:
        sf.background()
    shape.line.color.rgb = line_color if line_color else fill or RGBColor(0,0,0)
    shape.line.width = line_width
    shape.shadow.inherit = False
    return shape

def add_text(slide, text, x, y, w, h,
             size=18, bold=False, color=WHITE, align=PP_ALIGN.LEFT,
             italic=False, wrap=True, font="Calibri"):
    txb = slide.shapes.add_textbox(x, y, w, h)
    tf  = txb.text_frame
    tf.word_wrap = wrap
    p   = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.size  = Pt(size)
    run.font.bold  = bold
    run.font.color.rgb = color
    run.font.italic = italic
    run.font.name   = font
    return txb

def add_para(tf, text, size=14, bold=False, color=WHITE,
             align=PP_ALIGN.LEFT, italic=False, space_before=0, font="Calibri"):
    p = tf.add_paragraph()
    p.alignment = align
    p.space_before = Pt(space_before)
    run = p.add_run()
    run.text = text
    run.font.size  = Pt(size)
    run.font.bold  = bold
    run.font.color.rgb = color
    run.font.italic = italic
    run.font.name   = font
    return p

def add_badge(slide, text, x, y, w=Inches(1.8), h=Inches(0.38),
              bg=AMBER, fg=BG_DARK, size=11, bold=True):
    add_rect(slide, x, y, w, h, fill=bg)
    add_text(slide, text, x, y, w, h,
             size=size, bold=bold, color=fg, align=PP_ALIGN.CENTER)

def amber_bar(slide, y=Inches(0.08), w_frac=1.0):
    """Thin amber accent bar at the top."""
    add_rect(slide, 0, y, Inches(13.33 * w_frac), Inches(0.055), fill=AMBER)

def section_label(slide, text, x=Inches(0.5), y=Inches(0.22)):
    add_text(slide, text.upper(), x, y, Inches(4), Inches(0.35),
             size=9, bold=True, color=AMBER, font="Calibri")

def divider(slide, x, y, w, color=AMBER, thick=Pt(1.5)):
    ln = slide.shapes.add_connector(1, x, y, x+w, y)   # straight connector
    ln.line.color.rgb = color
    ln.line.width = thick

# ─── SLIDE 1 — TITLE ─────────────────────────────────────────────────────────
def slide_title():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)

    # Large amber gradient rectangle left column
    add_rect(sl, 0, 0, Inches(5.2), H, fill=RGBColor(0x1A, 0x10, 0x00))

    # Amber vertical bar
    add_rect(sl, Inches(5.15), 0, Inches(0.07), H, fill=AMBER)

    # Left side content
    add_text(sl, "FINTECH", Inches(0.4), Inches(1.6), Inches(4.5), Inches(1.0),
             size=54, bold=True, color=AMBER, align=PP_ALIGN.LEFT, font="Calibri")
    add_text(sl, "BANK", Inches(0.4), Inches(2.45), Inches(4.5), Inches(0.8),
             size=54, bold=True, color=WHITE, align=PP_ALIGN.LEFT, font="Calibri")
    add_text(sl, "APPLICATION", Inches(0.4), Inches(3.2), Inches(4.5), Inches(0.8),
             size=36, bold=False, color=GRAY, align=PP_ALIGN.LEFT, font="Calibri")

    add_rect(sl, Inches(0.4), Inches(4.1), Inches(1.4), Inches(0.06), fill=AMBER)

    add_text(sl, "Enterprise-Grade Microservices Banking Platform",
             Inches(0.4), Inches(4.35), Inches(4.5), Inches(0.6),
             size=13, bold=False, color=GRAY_LT, align=PP_ALIGN.LEFT, font="Calibri")

    add_text(sl, "Presented by  Uzair Ahmed Baig",
             Inches(0.4), Inches(5.5), Inches(4.5), Inches(0.4),
             size=12, bold=False, color=GRAY, align=PP_ALIGN.LEFT, font="Calibri")

    add_text(sl, "June 2026  |  Internship Conversion Review",
             Inches(0.4), Inches(5.9), Inches(4.5), Inches(0.4),
             size=11, italic=True, color=GRAY, align=PP_ALIGN.LEFT, font="Calibri")

    # Right side: tech badges
    badges = [
        ("Spring Boot 3", Inches(5.9),  Inches(1.2)),
        ("Apache Kafka",  Inches(7.9),  Inches(1.2)),
        ("React 18",      Inches(9.9),  Inches(1.2)),
        ("PostgreSQL 16", Inches(5.9),  Inches(1.75)),
        ("Redis 7",       Inches(7.9),  Inches(1.75)),
        ("Docker",        Inches(9.9),  Inches(1.75)),
        ("Eureka",        Inches(5.9),  Inches(2.3)),
        ("Groq AI",       Inches(7.9),  Inches(2.3)),
        ("Fraud Engine",  Inches(9.9),  Inches(2.3)),
    ]
    for label, bx, by in badges:
        add_rect(sl, bx, by, Inches(1.7), Inches(0.42), fill=BG_CARD2,
                 line_color=AMBER, line_width=Pt(0.8))
        add_text(sl, label, bx, by, Inches(1.7), Inches(0.42),
                 size=11, bold=True, color=AMBER_LT, align=PP_ALIGN.CENTER)

    # Stats row
    stats = [
        ("8",  "Microservices"),
        ("9",  "Kafka Topics"),
        ("6",  "Fraud Algorithms"),
        ("37", "Currencies"),
    ]
    sx = Inches(5.5)
    for val, lbl in stats:
        add_rect(sl, sx, Inches(3.3), Inches(1.7), Inches(1.1), fill=BG_CARD,
                 line_color=RGBColor(0x30,0x30,0x50), line_width=Pt(0.5))
        add_text(sl, val, sx, Inches(3.35), Inches(1.7), Inches(0.6),
                 size=30, bold=True, color=AMBER, align=PP_ALIGN.CENTER)
        add_text(sl, lbl, sx, Inches(3.9), Inches(1.7), Inches(0.45),
                 size=10, color=GRAY, align=PP_ALIGN.CENTER)
        sx += Inches(1.9)

    # footer amber bar
    add_rect(sl, 0, H - Inches(0.08), W, Inches(0.08), fill=AMBER)


# ─── SLIDE 2 — EXECUTIVE SUMMARY ─────────────────────────────────────────────
def slide_summary():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Overview")

    add_text(sl, "Executive Summary", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(1.8), Inches(0.055), fill=AMBER)

    # Three pillars
    pillars = [
        (AMBER,  "WHAT",
         "A full-stack, production-grade digital banking platform built on a microservices architecture. Handles multi-currency wallets, a live trading marketplace, P2P escrow trades, scheduled transfers, real-time fraud detection, and an AI co-pilot — all wired through an event-driven Kafka backbone."),
        (BLUE,   "WHO",
         "Built as an individual internship project. Every service — from authentication to fraud detection — was designed, coded, tested, and deployed by a single engineer, demonstrating full-stack ownership across 8 independent Spring Boot services and a React 18 frontend."),
        (GREEN,  "SCALE",
         "8 microservices + 1 API Gateway + Eureka discovery. 9 Kafka topics. Redis for rate-limiting, JWT blacklisting, distributed locking, and FX rate caching. PostgreSQL 16 with separate databases per service. 37 supported currencies including BTC & ETH."),
    ]

    px = Inches(0.5)
    for color, title, body in pillars:
        add_rect(sl, px, Inches(1.35), Inches(3.9), Inches(5.6), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_rect(sl, px, Inches(1.35), Inches(3.9), Inches(0.07), fill=color)
        add_text(sl, title, px+Inches(0.2), Inches(1.55), Inches(3.5), Inches(0.45),
                 size=14, bold=True, color=color, font="Calibri")
        txb = slide.shapes.add_textbox(px+Inches(0.2), Inches(2.05), Inches(3.5), Inches(4.7)) if False else \
              sl.shapes.add_textbox(px+Inches(0.2), Inches(2.1), Inches(3.5), Inches(4.6))
        tf  = txb.text_frame
        tf.word_wrap = True
        p   = tf.paragraphs[0]
        p.alignment = PP_ALIGN.LEFT
        run = p.add_run()
        run.text = body
        run.font.size = Pt(12)
        run.font.color.rgb = GRAY_LT
        run.font.name = "Calibri"
        px += Inches(4.3)

    # bottom strip: key numbers
    nums = [
        ("120+",  "Ledger Entries\nin Live Demo"),
        ("0.1%",  "Commission on\nEvery Trade"),
        ("5",     "Fraud Detection\nAlgorithms"),
        ("48h",   "Escrow Auto-\nExpiry Window"),
        ("JWT",   "Stateless Auth\n+ Redis Blacklist"),
    ]
    nx = Inches(0.5)
    for val, lbl in nums:
        add_rect(sl, nx, Inches(7.0), Inches(2.3), Inches(0.35), fill=BG_CARD2)
        add_text(sl, val, nx+Inches(0.05), Inches(7.0), Inches(0.8), Inches(0.35),
                 size=15, bold=True, color=AMBER, align=PP_ALIGN.CENTER)
        add_text(sl, lbl, nx+Inches(0.8), Inches(6.98), Inches(1.5), Inches(0.38),
                 size=9, color=GRAY, align=PP_ALIGN.LEFT)
        nx += Inches(2.5)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 3 — ARCHITECTURE ───────────────────────────────────────────────────
def slide_architecture():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Architecture")

    add_text(sl, "System Architecture", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(1.8), Inches(0.055), fill=AMBER)

    # React UI box
    add_rect(sl, Inches(5.4), Inches(1.2), Inches(2.5), Inches(0.55), fill=BLUE,
             line_color=BLUE, line_width=Pt(0))
    add_text(sl, "React 18 + Vite  (port 80)", Inches(5.4), Inches(1.2), Inches(2.5), Inches(0.55),
             size=11, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

    # Arrow down
    add_text(sl, "|", Inches(6.5), Inches(1.72), Inches(0.4), Inches(0.4),
             size=14, color=GRAY, align=PP_ALIGN.CENTER)

    # API Gateway
    add_rect(sl, Inches(4.5), Inches(2.05), Inches(4.3), Inches(0.65), fill=AMBER,
             line_color=AMBER, line_width=Pt(0))
    add_text(sl, "API Gateway  (Spring Cloud Gateway, port 8080)",
             Inches(4.5), Inches(2.05), Inches(4.3), Inches(0.65),
             size=11, bold=True, color=BG_DARK, align=PP_ALIGN.CENTER)

    add_text(sl, "JWT pre-check  |  Rate Limiter  |  CORS  |  Load Balancer (lb://)",
             Inches(4.2), Inches(2.68), Inches(4.9), Inches(0.35),
             size=9, italic=True, color=GRAY, align=PP_ALIGN.CENTER)

    # Eureka box
    add_rect(sl, Inches(11.2), Inches(2.05), Inches(1.85), Inches(0.65),
             fill=BG_CARD2, line_color=PURPLE, line_width=Pt(1.2))
    add_text(sl, "Eureka\nRegistry\n:8761", Inches(11.2), Inches(2.05),
             Inches(1.85), Inches(0.65),
             size=9, color=PURPLE, bold=True, align=PP_ALIGN.CENTER)

    # Microservices
    services = [
        ("auth-service\n:8081",         Inches(0.3),   BLUE),
        ("wallet-service\n:8082",       Inches(2.0),   GREEN),
        ("ledger-service\n:8083",       Inches(3.7),   TEAL),
        ("trade-service\n:8084",        Inches(5.4),   AMBER),
        ("notification\n:8085",         Inches(7.1),   GRAY),
        ("ai-service\n:8086",           Inches(8.8),   PURPLE),
        ("fraud-service\n:8087",        Inches(10.5),  RED),
    ]
    for label, sx, color in services:
        add_rect(sl, sx, Inches(3.5), Inches(1.55), Inches(0.9), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_text(sl, label, sx, Inches(3.5), Inches(1.55), Inches(0.9),
                 size=9, bold=True, color=color, align=PP_ALIGN.CENTER)

    # Kafka bus
    add_rect(sl, Inches(0.3), Inches(4.65), Inches(11.7), Inches(0.55),
             fill=RGBColor(0x1C,0x10,0x00), line_color=AMBER, line_width=Pt(1.5))
    add_text(sl, "Apache Kafka  (Event Bus)  —  9 Topics  |  DLT enabled  |  @RetryableTopic (3 attempts)",
             Inches(0.3), Inches(4.65), Inches(11.7), Inches(0.55),
             size=10, bold=True, color=AMBER, align=PP_ALIGN.CENTER)

    # Infra row
    infra = [
        ("PostgreSQL 16\n(per-service DB)", Inches(0.3),  GREEN),
        ("Redis 7\nBlacklist · Lock · Cache", Inches(3.4), RED),
        ("ExchangeRate\nAPI v4  (FX Oracle)", Inches(6.5), BLUE),
        ("Groq LLM\nllama-3.3-70b", Inches(9.6), PURPLE),
    ]
    for label, ix, color in infra:
        add_rect(sl, ix, Inches(5.45), Inches(2.85), Inches(0.75), fill=BG_CARD2,
                 line_color=color, line_width=Pt(1.0))
        add_text(sl, label, ix, Inches(5.45), Inches(2.85), Inches(0.75),
                 size=9, color=color, align=PP_ALIGN.CENTER, bold=True)

    add_text(sl, "* All services register with Eureka  |  Gateway resolves lb://service-name  |  WebSocket via STOMP/SockJS",
             Inches(0.3), Inches(7.15), Inches(12.7), Inches(0.3),
             size=8, italic=True, color=GRAY, align=PP_ALIGN.CENTER)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 4 — TECH STACK ─────────────────────────────────────────────────────
def slide_tech():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Technology")

    add_text(sl, "Technology Stack", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(1.8), Inches(0.055), fill=AMBER)

    cats = [
        ("Backend", BLUE, [
            "Java 21  +  Spring Boot 3.x",
            "Spring Cloud Gateway (reactive WebFlux)",
            "Spring Security 6  +  JJWT (HS512)",
            "Spring Data JPA  +  Hibernate",
            "Spring @Scheduled (transfer executor)",
        ]),
        ("Messaging & Cache", AMBER, [
            "Apache Kafka 7.4  (Confluent image)",
            "ZooKeeper  (Kafka coordination)",
            "Redis 7 Alpine  (AOF persistence)",
            "@RetryableTopic  +  DLT on all topics",
            "STOMP/SockJS WebSocket",
        ]),
        ("Data & Infra", GREEN, [
            "PostgreSQL 16  (per-service database)",
            "Docker Compose  (14 containers)",
            "Eureka Service Registry  (:8761)",
            "Nginx  (SPA serving for React)",
            "Spring Actuator  +  Swagger UI",
        ]),
        ("Frontend & AI", PURPLE, [
            "React 18  +  Vite  +  React Router",
            "Recharts  (portfolio charts)",
            "Framer Motion  (animations)",
            "SockJS + STOMP (real-time feed)",
            "Groq API  (llama-3.3-70b-versatile)",
        ]),
    ]

    cx = Inches(0.35)
    for cat, color, items in cats:
        add_rect(sl, cx, Inches(1.35), Inches(3.05), Inches(5.85), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_rect(sl, cx, Inches(1.35), Inches(3.05), Inches(0.52), fill=color)
        add_text(sl, cat, cx+Inches(0.1), Inches(1.38), Inches(2.85), Inches(0.46),
                 size=14, bold=True, color=BG_DARK, align=PP_ALIGN.LEFT, font="Calibri")

        iy = Inches(2.0)
        for item in items:
            add_text(sl, "  " + item, cx+Inches(0.15), iy, Inches(2.8), Inches(0.42),
                     size=11, color=GRAY_LT, align=PP_ALIGN.LEFT, font="Calibri")
            iy += Inches(0.98)
        cx += Inches(3.3)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 5 — SECURITY & AUTH ────────────────────────────────────────────────
def slide_auth():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Security")

    add_text(sl, "Authentication & Security", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(1.8), Inches(0.055), fill=AMBER)

    flows = [
        ("JWT Auth Flow", BLUE, [
            "HS512-signed tokens via JJWT",
            "Claims: userId, role, jti (UUID)",
            "Expiry configurable via JWT_EXPIRATION_MS",
            "Blacklist: jwt:blacklist:{jti} in Redis",
            "Every service validates independently",
            "Gateway checks /admin/* at edge (role claim)",
        ]),
        ("2FA / TOTP", AMBER, [
            "Google Authenticator library (TOTP RFC 6238)",
            "Secret stored AES-encrypted in PostgreSQL",
            "Login: 2-step — password + 6-digit code",
            "Temp token: 2fa:temp:{UUID} in Redis (5 min TTL)",
            "QR code provisioning URI returned on setup",
            "2FA can be enabled/disabled per user",
        ]),
        ("KYC & Sessions", GREEN, [
            "KYC status: NONE -> PENDING -> VERIFIED",
            "Document upload stored on server filesystem",
            "Admin reviews and approves/rejects with reason",
            "Session tracking: UserSession entity per login",
            "Remote session revoke + JWT blacklist",
            "Full login history (IP, device, result)",
        ]),
        ("Fraud Freeze", RED, [
            "frozen.accounts Redis Set (cross-service)",
            "wallet-service checks before every tx",
            "trade-service checks before every trade",
            "Kafka: fraud.account.frozen -> wallet/trade",
            "Auto-freeze on CRITICAL fraud (STRUCTURING)",
            "Manual freeze/unfreeze via Admin API",
        ]),
    ]

    fx = Inches(0.35)
    for title, color, pts in flows:
        add_rect(sl, fx, Inches(1.35), Inches(3.05), Inches(5.85), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_rect(sl, fx, Inches(1.35), Inches(3.05), Inches(0.52), fill=color)
        add_text(sl, title, fx+Inches(0.1), Inches(1.38), Inches(2.85), Inches(0.46),
                 size=13, bold=True, color=BG_DARK if color != RED else WHITE,
                 align=PP_ALIGN.LEFT, font="Calibri")
        iy = Inches(2.0)
        for pt in pts:
            add_text(sl, "  -  " + pt, fx+Inches(0.1), iy, Inches(2.85), Inches(0.42),
                     size=10.5, color=GRAY_LT, font="Calibri")
            iy += Inches(0.93)
        fx += Inches(3.3)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 6 — WALLET & PAYMENTS ─────────────────────────────────────────────
def slide_wallet():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Wallet System")

    add_text(sl, "Wallet & Payment System", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.0), Inches(0.055), fill=AMBER)

    # Left column: flow steps
    steps = [
        (BLUE,   "DEPOSIT",
         "User initiates -> wallet-service publishes ExecuteDepositCommand to Kafka [deposit-commands] -> ledger-service writes CREDIT entry with computed balanceAfter -> ledger-events published -> wallet-service updates balance. Fully async, Kafka-decoupled."),
        (RED,    "WITHDRAW",
         "Pessimistic DB lock (SELECT ... FOR UPDATE) on wallet row -> balance check (no negatives) -> deduct immediately -> REST call to ledger-service to record DEBIT. Idempotency key in Redis (TTL 1h) prevents double-spend."),
        (GREEN,  "SEND MONEY",
         "Sender wallet locked -> balance validated -> getOrCreateWallet() for recipient (JIT creation) -> full amount transferred (0% fee) -> ledger-service records DEBIT + CREDIT pair with shared referenceId."),
        (AMBER,  "SCHEDULED",
         "@Scheduled(fixedDelay=60s) polls DB for due transfers. Executes walletService.transferDirect(). Calculates next run (ONCE/DAILY/WEEKLY/MONTHLY). Auto-cancels after 3 consecutive failures."),
    ]
    sy = Inches(1.35)
    for color, title, body in steps:
        add_rect(sl, Inches(0.35), sy, Inches(6.1), Inches(1.4), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_rect(sl, Inches(0.35), sy, Inches(0.1), Inches(1.4), fill=color)
        add_text(sl, title, Inches(0.6), sy+Inches(0.08), Inches(5.7), Inches(0.38),
                 size=12, bold=True, color=color, font="Calibri")
        add_text(sl, body, Inches(0.6), sy+Inches(0.45), Inches(5.65), Inches(0.9),
                 size=10, color=GRAY_LT, wrap=True, font="Calibri")
        sy += Inches(1.52)

    # Right column: key design choices
    add_rect(sl, Inches(6.85), Inches(1.35), Inches(6.1), Inches(5.9), fill=BG_CARD2,
             line_color=AMBER, line_width=Pt(0.8))
    add_text(sl, "Key Design Decisions", Inches(7.05), Inches(1.5), Inches(5.7), Inches(0.45),
             size=14, bold=True, color=AMBER, font="Calibri")
    add_rect(sl, Inches(7.05), Inches(1.92), Inches(2.0), Inches(0.04), fill=AMBER)

    decisions = [
        ("Optimistic Locking", "@Version field on Wallet prevents lost updates under concurrent requests."),
        ("Pessimistic Locking", "SELECT FOR UPDATE used on withdraw/transfer to eliminate race conditions."),
        ("JIT Wallet Creation", "getOrCreateWallet() auto-creates recipient wallets — no pre-setup needed."),
        ("System Wallet ID=1", "All DIRECT trade commissions (0.1%) credited to a special system wallet."),
        ("Escrow Wallet ID=3", "P2P escrow funds held in a dedicated account until seller confirms."),
        ("37 Currencies", "USD, EUR, GBP, JPY, BTC, ETH and 31 others supported as wallet currencies."),
        ("Async Deposit", "Deposit -> Kafka -> Ledger -> Event -> Wallet. No blocking on the deposit call."),
    ]
    dy = Inches(2.1)
    for title, body in decisions:
        add_text(sl, title, Inches(7.05), dy, Inches(5.7), Inches(0.3),
                 size=11, bold=True, color=AMBER_LT, font="Calibri")
        add_text(sl, body, Inches(7.05), dy+Inches(0.28), Inches(5.7), Inches(0.38),
                 size=10, color=GRAY_LT, font="Calibri")
        dy += Inches(0.76)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 7 — TRADING PLATFORM ───────────────────────────────────────────────
def slide_trading():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Trading")

    add_text(sl, "Trading Platform", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(1.8), Inches(0.055), fill=AMBER)

    # Left: DIRECT
    add_rect(sl, Inches(0.35), Inches(1.3), Inches(6.1), Inches(5.95), fill=BG_CARD,
             line_color=AMBER, line_width=Pt(1.5))
    add_rect(sl, Inches(0.35), Inches(1.3), Inches(6.1), Inches(0.5), fill=AMBER)
    add_text(sl, "DIRECT  Marketplace", Inches(0.5), Inches(1.32), Inches(5.9), Inches(0.45),
             size=15, bold=True, color=BG_DARK, align=PP_ALIGN.CENTER, font="Calibri")

    direct_pts = [
        ("Market Rate Guard", "Oracle API validates +/-5% of live FX rate on every trade creation."),
        ("Partial Fills", "5% granularity rule — fills must be multiples of 5% of the original offer."),
        ("Commission", "0.1% taken from both legs of every fill — goes to System Wallet (ID=1)."),
        ("Distributed Lock", "trade.create.lock.{sellerId} in Redis prevents duplicate submissions."),
        ("Funds in Escrow", "Seller funds move to System Wallet on creation, returned on cancel."),
        ("Trade States", "OPEN -> PARTIALLY_FILLED -> COMPLETED  or  OPEN -> CANCELLED"),
    ]
    dy = Inches(1.98)
    for title, body in direct_pts:
        add_rect(sl, Inches(0.5), dy, Inches(5.8), Inches(0.74), fill=BG_CARD2,
                 line_color=BLUE, line_width=Pt(0.5))
        add_text(sl, title, Inches(0.65), dy+Inches(0.04), Inches(5.5), Inches(0.28),
                 size=11, bold=True, color=AMBER_LT, font="Calibri")
        add_text(sl, body, Inches(0.65), dy+Inches(0.3), Inches(5.5), Inches(0.35),
                 size=10, color=GRAY_LT, font="Calibri")
        dy += Inches(0.83)

    # Right: ESCROW P2P
    add_rect(sl, Inches(6.85), Inches(1.3), Inches(6.1), Inches(5.95), fill=BG_CARD,
             line_color=GREEN, line_width=Pt(1.5))
    add_rect(sl, Inches(6.85), Inches(1.3), Inches(6.1), Inches(0.5), fill=GREEN)
    add_text(sl, "P2P  Escrow  Marketplace", Inches(6.85), Inches(1.32), Inches(6.1), Inches(0.45),
             size=15, bold=True, color=BG_DARK, align=PP_ALIGN.CENTER, font="Calibri")

    states = [
        ("ESCROWED",    AMBER,  "Buyer accepts offer. Seller's crypto locked in Escrow Wallet (ID=3). 48h expiry set."),
        ("BUYER_PAID",  BLUE,   "Buyer marks fiat payment sent (off-platform). State = BUYER_PAID."),
        ("SETTLED",     GREEN,  "Seller confirms receipt. Funds released: 99.9% to buyer, 0.1% commission to system."),
        ("DISPUTED",    RED,    "Either party raises dispute with reason + evidence text."),
        ("RESOLVED",    PURPLE, "Admin arbitrates: RELEASE_TO_BUYER | REFUND_TO_SELLER | SPLIT (50/50)."),
    ]
    sy = Inches(2.0)
    for state, color, desc in states:
        add_rect(sl, Inches(7.0), sy, Inches(5.8), Inches(0.88), fill=BG_CARD2,
                 line_color=color, line_width=Pt(1.2))
        add_rect(sl, Inches(7.0), sy, Inches(0.08), Inches(0.88), fill=color)
        add_text(sl, state, Inches(7.18), sy+Inches(0.05), Inches(2.5), Inches(0.32),
                 size=12, bold=True, color=color, font="Calibri")
        add_text(sl, desc, Inches(7.18), sy+Inches(0.38), Inches(5.5), Inches(0.42),
                 size=10, color=GRAY_LT, font="Calibri")
        sy += Inches(1.0)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 8 — FRAUD DETECTION ────────────────────────────────────────────────
def slide_fraud():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Fraud Engine")

    add_text(sl, "Real-Time Fraud Detection Engine", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.4), Inches(0.055), fill=AMBER)

    algorithms = [
        ("Velocity Check",        RED,    "1",
         "Counts DEPOSIT/WITHDRAWAL events per user in Redis ZSet (1h window). >10 txn/hr = VELOCITY_BREACH. Score +75."),
        ("Z-Score Anomaly",       PURPLE, "2",
         "Fetches last 30 txn amounts. Computes mean + stddev. If |amount - mean| / stddev > 3.0 = HIGH alert. Score +75."),
        ("Structuring",           RED,    "3",
         "Counts txn $8,000-$9,999 in 24h window. >= 3 = STRUCTURING (CRITICAL). Score +100. Auto-freeze triggered."),
        ("IQR Outlier",           AMBER,  "4",
         "Fetches last 50 txn. Computes Q1, Q3, IQR. If amount > Q3 + 1.5*IQR = MEDIUM alert. Score +50."),
        ("Escalating Sizes",      AMBER,  "5",
         "Compares last 24h first vs current txn. If current / first > 10x = ESCALATING_SIZES (HIGH). Score +75."),
        ("Rate Manipulation",     BLUE,   "6",
         "On trade.settled event, compares trade rate vs Redis-cached market rate. +/-10% deviation = WASH_TRADING."),
    ]

    col, row = 0, 0
    for title, color, num, desc in algorithms:
        ax = Inches(0.35) + col * Inches(4.35)
        ay = Inches(1.35) + row * Inches(2.0)
        add_rect(sl, ax, ay, Inches(4.15), Inches(1.82), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_rect(sl, ax+Inches(3.6), ay+Inches(0.05), Inches(0.5), Inches(0.5),
                 fill=color)
        add_text(sl, num, ax+Inches(3.6), ay+Inches(0.05), Inches(0.5), Inches(0.5),
                 size=18, bold=True, color=BG_DARK, align=PP_ALIGN.CENTER)
        add_text(sl, title, ax+Inches(0.15), ay+Inches(0.1), Inches(3.4), Inches(0.42),
                 size=13, bold=True, color=color, font="Calibri")
        add_text(sl, desc, ax+Inches(0.15), ay+Inches(0.55), Inches(3.85), Inches(1.2),
                 size=10.5, color=GRAY_LT, wrap=True, font="Calibri")
        col += 1
        if col == 3:
            col = 0
            row += 1

    # Bottom strip
    add_rect(sl, Inches(0.35), Inches(5.45), Inches(12.6), Inches(1.78), fill=RGBColor(0x1C,0x10,0x00),
             line_color=AMBER, line_width=Pt(0.8))

    strip_items = [
        ("Kafka Listener", "Consumes wallet-events + trade.settled"),
        ("Risk Scoring",   "Cumulative score -> LOW / MEDIUM / HIGH / CRITICAL"),
        ("Auto-Freeze",    "CRITICAL severity OR score >= 100 -> Kafka fraud.account.frozen"),
        ("WebSocket Push", "Real-time alert broadcast to /topic/fraud-alerts (admin dashboard)"),
        ("DLT Safety",     "@RetryableTopic: 3 retries + Dead Letter Topic on all consumers"),
    ]
    sx = Inches(0.6)
    for title, body in strip_items:
        add_text(sl, title, sx, Inches(5.55), Inches(2.3), Inches(0.32),
                 size=10, bold=True, color=AMBER_LT, font="Calibri")
        add_text(sl, body, sx, Inches(5.85), Inches(2.3), Inches(1.2),
                 size=9.5, color=GRAY_LT, font="Calibri")
        sx += Inches(2.55)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 9 — AI CO-PILOT ────────────────────────────────────────────────────
def slide_ai():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "AI Integration")

    add_text(sl, "AI Co-Pilot  (Groq LLM)", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(1.8), Inches(0.055), fill=AMBER)

    # How it works
    add_rect(sl, Inches(0.35), Inches(1.3), Inches(5.5), Inches(5.95), fill=BG_CARD,
             line_color=PURPLE, line_width=Pt(1.5))
    add_text(sl, "How It Works", Inches(0.55), Inches(1.45), Inches(5.1), Inches(0.45),
             size=16, bold=True, color=PURPLE, font="Calibri")

    how = [
        ("User Types", "Natural language message: e.g. \"Send $500 to Bob in EUR\""),
        ("Context Built", "ai-service fetches wallet list (IDs, currencies, balances) from wallet-service via REST"),
        ("LLM Call", "System prompt + context + user message sent to Groq (llama-3.3-70b). Forced JSON output."),
        ("Intent Parsed", "Response: { intentType: 'TRANSFER', amount: 500, currency: 'EUR', recipient: 'bob@...' }"),
        ("Confirmation", "requiresConfirmation=true for all mutating actions — user reviews before execution."),
        ("Execute", "POST /api/ai/execute -> ai-service calls wallet-service, trade-service, etc. via REST"),
        ("Navigate", "NAVIGATE intent -> returns targetPage -> React router.push() in frontend"),
    ]
    hy = Inches(2.0)
    for step, desc in how:
        add_rect(sl, Inches(0.5), hy, Inches(5.05), Inches(0.72), fill=BG_CARD2,
                 line_color=PURPLE, line_width=Pt(0.5))
        add_text(sl, step, Inches(0.65), hy+Inches(0.04), Inches(1.5), Inches(0.28),
                 size=10, bold=True, color=PURPLE, font="Calibri")
        add_text(sl, desc, Inches(2.1), hy+Inches(0.04), Inches(3.35), Inches(0.64),
                 size=9.5, color=GRAY_LT, font="Calibri")
        hy += Inches(0.78)

    # Intents list
    add_rect(sl, Inches(6.2), Inches(1.3), Inches(6.75), Inches(5.95), fill=BG_CARD,
             line_color=AMBER, line_width=Pt(1.5))
    add_text(sl, "25+ Supported Intent Types", Inches(6.4), Inches(1.45), Inches(6.3), Inches(0.45),
             size=16, bold=True, color=AMBER, font="Calibri")

    intent_groups = [
        ("Financial Actions", GREEN, ["TRANSFER", "DEPOSIT", "WITHDRAW", "SCHEDULE_TRANSFER"]),
        ("Trading", BLUE, ["CREATE_TRADE", "ACCEPT_TRADE", "CANCEL_TRADE", "FIND_TRADES",
                           "PARTIAL_ACCEPT", "MY_TRADES"]),
        ("P2P Escrow", AMBER, ["CONFIRM_ESCROW", "DISPUTE_ESCROW", "MARK_PAID"]),
        ("Information", GRAY, ["CHECK_BALANCE", "CHECK_RATE", "TRANSACTION_HISTORY",
                               "PORTFOLIO_SUMMARY", "LEDGER_QUERY", "CALCULATE_CONVERSION"]),
        ("Smart Orders", PURPLE, ["CONDITIONAL_ORDER", "LIST_SCHEDULES", "CANCEL_SCHEDULE"]),
        ("Navigation", TEAL, ["NAVIGATE", "INIT_DASHBOARD"]),
    ]

    gy = Inches(2.0)
    for group, color, intents in intent_groups:
        add_text(sl, group, Inches(6.4), gy, Inches(6.3), Inches(0.28),
                 size=10, bold=True, color=color, font="Calibri")
        add_text(sl, "  " + "  |  ".join(intents), Inches(6.4), gy+Inches(0.28),
                 Inches(6.3), Inches(0.4), size=9.5, color=GRAY_LT, font="Calibri")
        gy += Inches(0.82)

    add_text(sl,
             "Model: llama-3.3-70b-versatile  |  temperature=0.1  |  max_tokens=2048  |  "
             "response_format=json_object  |  Retry: 3x with 3s/6s backoff on 429",
             Inches(0.35), Inches(7.1), Inches(12.6), Inches(0.32),
             size=8.5, italic=True, color=GRAY, align=PP_ALIGN.CENTER, font="Calibri")

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 10 — KAFKA & EVENTS ────────────────────────────────────────────────
def slide_kafka():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Event-Driven Architecture")

    add_text(sl, "Kafka Event Bus  &  Real-Time Data Flow", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.5), Inches(0.055), fill=AMBER)

    topics = [
        ("deposit-commands",      BLUE,   "wallet-service",  "ledger-service",      "ExecuteDepositCommand {walletId, amount, paymentMethod, referenceId}"),
        ("ledger-events",         GREEN,  "ledger-service",  "wallet-service",      "LedgerEntryCreatedEvent {referenceId, walletId, entryType, amount, createdAt}"),
        ("transfer-commands",     AMBER,  "trade-service",   "ledger-service",      "ExecuteTransferCommand {fromWalletId, toWalletId, amount, description, tradeId}"),
        ("wallet-events",         TEAL,   "wallet-service",  "fraud-service",       "WalletEvent {userId, eventType, amount, currency, amountUsd}"),
        ("trade.settled",         PURPLE, "trade-service",   "fraud-service",       "TradeSettledEvent {tradeId, sellerId, buyerId, tradeRate, fromCurrency, toAmount}"),
        ("fraud.account.frozen",  RED,    "fraud-service",   "wallet + trade",      "userId string (String payload) — adds to frozen.accounts Redis Set"),
        ("fraud.account.unfrozen",GREEN,  "fraud-service",   "wallet + trade",      "userId string — removes from frozen.accounts Redis Set"),
        ("live-trades",           AMBER,  "trade-service",   "notification-svc",    "TradeExecutedEvent — feeds real-time order book WebSocket"),
        ("audit-events",          GRAY,   "auth + wallet",   "notification-svc",    "AuditEvent {eventType, sourceService, username, details, timestamp}"),
    ]

    # Header
    cols = ["Topic", "Producer", "Consumer", "Payload"]
    cx = [Inches(0.35), Inches(3.35), Inches(5.55), Inches(7.75)]
    cw = [Inches(3.0), Inches(2.2), Inches(2.2), Inches(5.1)]
    add_rect(sl, Inches(0.35), Inches(1.3), Inches(12.65), Inches(0.4), fill=AMBER)
    for i, col in enumerate(cols):
        add_text(sl, col, cx[i]+Inches(0.05), Inches(1.32), cw[i], Inches(0.36),
                 size=11, bold=True, color=BG_DARK, font="Calibri")

    ty = Inches(1.72)
    for i, (topic, color, prod, cons, payload) in enumerate(topics):
        bg = BG_CARD if i % 2 == 0 else BG_CARD2
        add_rect(sl, Inches(0.35), ty, Inches(12.65), Inches(0.58), fill=bg)
        add_rect(sl, Inches(0.35), ty, Inches(0.055), Inches(0.58), fill=color)
        add_text(sl, topic,   cx[0]+Inches(0.1), ty+Inches(0.05), cw[0]-Inches(0.1), Inches(0.48),
                 size=10, bold=True, color=color, font="Calibri")
        add_text(sl, prod,    cx[1], ty+Inches(0.1), cw[1], Inches(0.38),
                 size=9.5, color=GRAY_LT, font="Calibri")
        add_text(sl, cons,    cx[2], ty+Inches(0.1), cw[2], Inches(0.38),
                 size=9.5, color=GRAY_LT, font="Calibri")
        add_text(sl, payload, cx[3], ty+Inches(0.04), cw[3], Inches(0.5),
                 size=8.5, color=GRAY, font="Calibri")
        ty += Inches(0.6)

    add_text(sl,
             "All consumers use @RetryableTopic (3 attempts, 1s/2s/4s backoff) + Dead Letter Topic suffix '-dlt'  |  "
             "Single broker  (replication factor 1)  |  Confluent 7.4.0",
             Inches(0.35), Inches(7.1), Inches(12.65), Inches(0.3),
             size=8.5, italic=True, color=GRAY, align=PP_ALIGN.CENTER, font="Calibri")

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 11 — LEDGER ────────────────────────────────────────────────────────
def slide_ledger():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Ledger")

    add_text(sl, "Double-Entry Ledger  &  Audit Trail", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.2), Inches(0.055), fill=AMBER)

    # Left: principles
    add_rect(sl, Inches(0.35), Inches(1.3), Inches(6.1), Inches(5.95), fill=BG_CARD,
             line_color=TEAL, line_width=Pt(1.5))
    add_text(sl, "Design Principles", Inches(0.55), Inches(1.45), Inches(5.7), Inches(0.45),
             size=16, bold=True, color=TEAL, font="Calibri")

    principles = [
        ("Immutable Append-Only",
         "LedgerEntry rows are never updated or deleted. Every financial event produces a permanent record."),
        ("Double-Entry Always",
         "Every transfer writes two rows: DEBIT on sender + CREDIT on receiver, same referenceId UUID."),
        ("balanceAfter Fixed",
         "computeRunningBalance() JPQL query: SUM(CASE WHEN CREDIT THEN amount ELSE -amount END). Computed before each save."),
        ("Deposit Async (Kafka)",
         "Deposit writes to ledger asynchronously via deposit-commands topic. Then ledger-events updates wallet balance."),
        ("Withdrawal Sync (REST)",
         "Withdrawal calls ledger-service synchronously via LedgerServiceClient (RestTemplate) to guarantee consistency."),
        ("Portfolio History",
         "ledger-service aggregates time-series snapshots for the Recharts AreaChart on the Dashboard."),
        ("Admin Audit",
         "GET /api/ledger/admin/audit returns all entries across all wallets. Paginated. ADMIN only."),
    ]
    py = Inches(2.05)
    for title, body in principles:
        add_rect(sl, Inches(0.5), py, Inches(5.8), Inches(0.76), fill=BG_CARD2,
                 line_color=TEAL, line_width=Pt(0.5))
        add_text(sl, title, Inches(0.65), py+Inches(0.04), Inches(5.5), Inches(0.28),
                 size=11, bold=True, color=TEAL, font="Calibri")
        add_text(sl, body, Inches(0.65), py+Inches(0.32), Inches(5.5), Inches(0.36),
                 size=10, color=GRAY_LT, font="Calibri")
        py += Inches(0.82)

    # Right: LedgerEntry schema
    add_rect(sl, Inches(6.85), Inches(1.3), Inches(6.1), Inches(5.95), fill=BG_CARD,
             line_color=AMBER, line_width=Pt(1.5))
    add_text(sl, "LedgerEntry Entity", Inches(7.05), Inches(1.45), Inches(5.7), Inches(0.45),
             size=16, bold=True, color=AMBER, font="Calibri")

    fields = [
        ("id",           "Integer",     "PK, auto-generated"),
        ("walletId",     "Integer",     "Which wallet this entry belongs to"),
        ("tradeId",      "Integer",     "NULL for non-trade entries"),
        ("entryType",    "CREDIT/DEBIT","Direction of money flow"),
        ("amount",       "BigDecimal",  "precision=30, scale=8"),
        ("balanceAfter", "BigDecimal",  "Running wallet balance after this entry"),
        ("referenceId",  "String UUID", "Links the DEBIT + CREDIT pair"),
        ("description",  "String",      "Human-readable transaction description"),
        ("createdAt",    "LocalDateTime","Set by @PrePersist — immutable"),
    ]

    # Mini table header
    add_rect(sl, Inches(7.0), Inches(2.05), Inches(5.8), Inches(0.35), fill=AMBER)
    add_text(sl, "Field", Inches(7.05), Inches(2.06), Inches(1.6), Inches(0.33),
             size=10, bold=True, color=BG_DARK)
    add_text(sl, "Type", Inches(8.65), Inches(2.06), Inches(1.6), Inches(0.33),
             size=10, bold=True, color=BG_DARK)
    add_text(sl, "Notes", Inches(10.25), Inches(2.06), Inches(2.5), Inches(0.33),
             size=10, bold=True, color=BG_DARK)

    fy = Inches(2.42)
    for i, (field, ftype, note) in enumerate(fields):
        bg = BG_CARD if i % 2 == 0 else BG_CARD2
        add_rect(sl, Inches(7.0), fy, Inches(5.8), Inches(0.53), fill=bg)
        add_text(sl, field, Inches(7.05), fy+Inches(0.08), Inches(1.55), Inches(0.37),
                 size=10, bold=True, color=AMBER_LT, font="Calibri")
        add_text(sl, ftype, Inches(8.65), fy+Inches(0.08), Inches(1.55), Inches(0.37),
                 size=9.5, color=TEAL, font="Calibri")
        add_text(sl, note, Inches(10.25), fy+Inches(0.08), Inches(2.5), Inches(0.37),
                 size=9.5, color=GRAY_LT, font="Calibri")
        fy += Inches(0.55)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 12 — REDIS MASTER LIST ─────────────────────────────────────────────
def slide_redis():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Redis Usage")

    add_text(sl, "Redis — 9 Key Patterns Across All Services", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.8), Inches(0.055), fill=AMBER)

    keys = [
        ("rate:{from}:{to}",            RED,    "String",       "90 min",    "trade-service",  "Live FX rates from ExchangeRate-API. Read by fraud + trade services."),
        ("frozen.accounts",             RED,    "Set",          "Permanent", "fraud->wallet",  "Set of frozen userId strings. Checked on every tx in wallet + trade."),
        ("jwt:blacklist:{jti}",         BLUE,   "String",       "Token TTL", "auth-service",   "Revoked JWT IDs. Checked on every authenticated request."),
        ("2fa:temp:{UUID}",             AMBER,  "String",       "5 minutes", "auth-service",   "Temp token -> userId mapping for the 2-step login flow."),
        ("phone:otp:{userId}",          GREEN,  "String",       "10 min",    "auth-service",   "Phone verification OTP (mock: always '123456' in current build)."),
        ("velocity:{userId}",           PURPLE, "Sorted Set",   "2 hours",   "fraud-service",  "Timestamps of recent txn. Count within 60-min window for breach check."),
        ("processed_tx:{wId}:{refId}",  GRAY,   "String",       "1 hour",    "wallet-service", "Idempotency markers for withdraw/transfer (written, not yet checked back)."),
        ("trade.create.lock.{userId}",  AMBER,  "String",       "5 seconds", "trade-service",  "Distributed lock (setIfAbsent NX). Prevents duplicate trade creation."),
        ("Rate Limiter Keys",           TEAL,   "Counter/Hash", "Auto",      "api-gateway",    "Spring RedisRateLimiter. 5 req/s on /api/auth/login per IP address."),
    ]

    # Header
    hcols = ["Key Pattern", "Type", "TTL", "Owner", "Purpose"]
    hx = [Inches(0.35), Inches(3.8), Inches(5.3), Inches(6.25), Inches(7.7)]
    add_rect(sl, Inches(0.35), Inches(1.3), Inches(12.65), Inches(0.4), fill=AMBER)
    for j, hc in enumerate(hcols):
        add_text(sl, hc, hx[j]+Inches(0.05), Inches(1.32), Inches(2.5), Inches(0.36),
                 size=10, bold=True, color=BG_DARK, font="Calibri")

    ky = Inches(1.72)
    for i, (key, color, dtype, ttl, owner, purpose) in enumerate(keys):
        bg = BG_CARD if i % 2 == 0 else BG_CARD2
        add_rect(sl, Inches(0.35), ky, Inches(12.65), Inches(0.56), fill=bg)
        add_rect(sl, Inches(0.35), ky, Inches(0.055), Inches(0.56), fill=color)
        add_text(sl, key,    Inches(0.45), ky+Inches(0.08), Inches(3.3), Inches(0.4),
                 size=9, bold=True, color=color, font="Calibri")
        add_text(sl, dtype,  hx[1], ky+Inches(0.11), Inches(1.45), Inches(0.34),
                 size=9, color=TEAL, font="Calibri")
        add_text(sl, ttl,    hx[2], ky+Inches(0.11), Inches(0.9), Inches(0.34),
                 size=9, color=GRAY_LT, font="Calibri")
        add_text(sl, owner,  hx[3], ky+Inches(0.11), Inches(1.4), Inches(0.34),
                 size=9, color=AMBER_LT, font="Calibri")
        add_text(sl, purpose,hx[4], ky+Inches(0.05), Inches(5.1), Inches(0.48),
                 size=8.5, color=GRAY_LT, font="Calibri")
        ky += Inches(0.59)

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 13 — LIVE DEMO STATS ───────────────────────────────────────────────
def slide_demo():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Live Demo")

    add_text(sl, "Live Demo Results — Fraud Demo Run", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.4), Inches(0.055), fill=AMBER)

    # Big stats
    big_stats = [
        ("150+",   "Ledger Entries",       AMBER),
        ("4",      "User Accounts",         BLUE),
        ("14",     "Wallets Created",       GREEN),
        ("8",      "Marketplace Trades",    TEAL),
        ("4",      "Escrow P2P Trades",     PURPLE),
        ("6",      "Scheduled Transfers",   AMBER),
    ]
    sx = Inches(0.35)
    for val, lbl, color in big_stats:
        add_rect(sl, sx, Inches(1.35), Inches(2.05), Inches(1.5), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_text(sl, val, sx, Inches(1.45), Inches(2.05), Inches(0.75),
                 size=34, bold=True, color=color, align=PP_ALIGN.CENTER)
        add_text(sl, lbl, sx, Inches(2.18), Inches(2.05), Inches(0.55),
                 size=10, color=GRAY, align=PP_ALIGN.CENTER)
        sx += Inches(2.18)

    # Fraud triggers
    add_rect(sl, Inches(0.35), Inches(3.05), Inches(12.65), Inches(0.4), fill=RED)
    add_text(sl, "FRAUD ALERTS TRIGGERED IN LIVE DEMO", Inches(0.35), Inches(3.07),
             Inches(12.65), Inches(0.36),
             size=13, bold=True, color=WHITE, align=PP_ALIGN.CENTER, font="Calibri")

    fraud_results = [
        ("VELOCITY_BREACH",     "Main user",   "13 deposits fired in < 60 seconds",                          "HIGH",     AMBER),
        ("STRUCTURING",         "Bob",         "4 deposits: $8,100 / $8,750 / $9,250 / $9,800",              "CRITICAL", RED),
        ("ESCALATING_SIZES",    "Charlie",     "$100 first txn -> $15,000 last txn = 150x escalation",        "HIGH",     AMBER),
        ("STATISTICAL_ANOMALY", "Alice",       "$18,000 deposited after baseline of 12 x ~$305 (Z > 40)",     "HIGH",     PURPLE),
        ("IQR_OUTLIER",         "Alice",       "$9,500 vs IQR fence ~$355 (Q3=316, IQR~26, fence=355)",       "MEDIUM",   BLUE),
    ]

    fy = Inches(3.55)
    for alert, user, desc, level, color in fraud_results:
        add_rect(sl, Inches(0.35), fy, Inches(12.65), Inches(0.68), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.2))
        add_rect(sl, Inches(0.35), fy, Inches(0.07), Inches(0.68), fill=color)
        add_badge(sl, level, Inches(11.65), fy+Inches(0.14),
                  Inches(1.25), Inches(0.38), bg=color, fg=BG_DARK if color==AMBER else WHITE, size=9)
        add_text(sl, alert, Inches(0.55), fy+Inches(0.06), Inches(3.3), Inches(0.3),
                 size=11, bold=True, color=color, font="Calibri")
        add_text(sl, f"User: {user}", Inches(0.55), fy+Inches(0.38), Inches(2.2), Inches(0.25),
                 size=9, color=GRAY, font="Calibri")
        add_text(sl, desc, Inches(3.8), fy+Inches(0.16), Inches(7.7), Inches(0.38),
                 size=10.5, color=GRAY_LT, font="Calibri")
        fy += Inches(0.73)

    add_text(sl, "Bob was AUTO-FROZEN (STRUCTURING is CRITICAL severity) — verified by 400 errors on subsequent Bob withdraw/trade calls",
             Inches(0.35), Inches(7.1), Inches(12.65), Inches(0.3),
             size=9, italic=True, color=RED, align=PP_ALIGN.CENTER, font="Calibri")

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 14 — ACHIEVEMENTS ──────────────────────────────────────────────────
def slide_achievements():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)
    amber_bar(sl)
    section_label(sl, "Achievements")

    add_text(sl, "Technical Achievements", Inches(0.5), Inches(0.5), Inches(12), Inches(0.7),
             size=32, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(1.1), Inches(2.0), Inches(0.055), fill=AMBER)

    achievements = [
        (AMBER,  "End-to-End Microservices",
         "Designed, built, and deployed 8 fully independent Spring Boot services — each with its own PostgreSQL database, Kafka consumers, and security context — without any shared libraries or tight coupling."),
        (BLUE,   "Event-Driven Financial Consistency",
         "The deposit flow is fully decoupled via Kafka: wallet-service -> deposit-commands -> ledger-service -> ledger-events -> wallet-service. No distributed transaction, no 2PC — eventual consistency with retries."),
        (GREEN,  "Real Fraud Detection Engine",
         "5 independent statistical algorithms (Z-Score, IQR, Velocity, Structuring, Escalating Sizes) running as reactive Kafka consumers. Auto-freeze propagates via Kafka in < 1 second across wallet and trade services."),
        (PURPLE, "LLM-Powered AI Banking",
         "Groq LLM with 25+ financial intents, server-side context injection (wallet balances), and a React confirmation flow. AI can transfer money, create trades, dispute escrows, and navigate the UI."),
        (TEAL,   "P2P Escrow with Arbitration",
         "Full 5-state escrow lifecycle (ESCROWED -> BUYER_PAID -> SETTLED / DISPUTED -> RESOLVED) with admin arbitration supporting 3 resolution actions: full release, full refund, or 50/50 split."),
        (RED,    "Concurrency-Safe Finance",
         "Pessimistic DB locking on withdrawal/transfer (SELECT FOR UPDATE), optimistic locking (@Version on Wallet), and Redis distributed locks (setIfAbsent, 5s TTL) on trade creation — all active simultaneously."),
    ]

    ax = Inches(0.35)
    ay = Inches(1.35)
    for i, (color, title, body) in enumerate(achievements):
        add_rect(sl, ax, ay, Inches(6.2), Inches(1.92), fill=BG_CARD,
                 line_color=color, line_width=Pt(1.5))
        add_rect(sl, ax, ay, Inches(6.2), Inches(0.06), fill=color)
        add_text(sl, title, ax+Inches(0.2), ay+Inches(0.15), Inches(5.8), Inches(0.4),
                 size=13, bold=True, color=color, font="Calibri")
        add_text(sl, body, ax+Inches(0.2), ay+Inches(0.58), Inches(5.8), Inches(1.25),
                 size=10.5, color=GRAY_LT, wrap=True, font="Calibri")

        if i % 2 == 0:
            ay += Inches(2.07)
        else:
            ax = Inches(0.35)
            ay_prev = ay
        ax = Inches(6.9) if i % 2 == 0 else Inches(0.35)
        if i % 2 != 0:
            ay = ay_prev

    add_rect(sl, 0, H - Inches(0.06), W, Inches(0.06), fill=AMBER)


# ─── SLIDE 15 — THANK YOU ─────────────────────────────────────────────────────
def slide_thankyou():
    sl = prs.slides.add_slide(BLANK)
    set_bg(sl, BG_DARK)

    # Full amber right column
    add_rect(sl, Inches(8.8), 0, Inches(4.53), H, fill=RGBColor(0x1A, 0x10, 0x00))
    add_rect(sl, Inches(8.75), 0, Inches(0.07), H, fill=AMBER)

    # Left content
    add_text(sl, "Thank You", Inches(0.5), Inches(1.6), Inches(7.5), Inches(1.2),
             size=58, bold=True, color=WHITE, font="Calibri")
    add_rect(sl, Inches(0.5), Inches(2.8), Inches(2.5), Inches(0.07), fill=AMBER)

    add_text(sl, "Questions & Discussion", Inches(0.5), Inches(3.0), Inches(7.5), Inches(0.6),
             size=22, bold=False, color=GRAY_LT, font="Calibri")

    add_text(sl, "Uzair Ahmed Baig", Inches(0.5), Inches(4.1), Inches(7.5), Inches(0.5),
             size=18, bold=True, color=AMBER, font="Calibri")
    add_text(sl, "ubaig4567@gmail.com", Inches(0.5), Inches(4.6), Inches(7.5), Inches(0.4),
             size=14, color=GRAY, font="Calibri")
    add_text(sl, "Full-Stack Software Engineering Intern", Inches(0.5), Inches(5.0),
             Inches(7.5), Inches(0.4),
             size=13, italic=True, color=GRAY, font="Calibri")

    # Right: quick recap
    add_text(sl, "WHAT WE BUILT", Inches(9.1), Inches(1.4), Inches(4.0), Inches(0.4),
             size=11, bold=True, color=AMBER, font="Calibri")
    add_rect(sl, Inches(9.1), Inches(1.8), Inches(1.5), Inches(0.04), fill=AMBER)

    recap = [
        "8 Microservices",
        "9 Kafka Topics",
        "5 Fraud Algorithms",
        "37 Currencies",
        "P2P Escrow + Arbitration",
        "AI Co-Pilot (25 intents)",
        "JWT + 2FA + KYC",
        "Scheduled Transfers",
        "Real-Time WebSocket",
        "Full Admin Dashboard",
        "Docker Compose Deploy",
        "React 18 + Vite UI",
    ]
    ry = Inches(2.0)
    for item in recap:
        add_rect(sl, Inches(9.0), ry, Inches(4.0), Inches(0.37), fill=BG_CARD2,
                 line_color=AMBER, line_width=Pt(0.4))
        add_text(sl, item, Inches(9.15), ry+Inches(0.02), Inches(3.7), Inches(0.33),
                 size=11, color=GRAY_LT, font="Calibri")
        ry += Inches(0.42)

    add_rect(sl, 0, H - Inches(0.08), W, Inches(0.08), fill=AMBER)


# ─── BUILD ALL SLIDES ─────────────────────────────────────────────────────────
slide_title()
slide_summary()
slide_architecture()
slide_tech()
slide_auth()
slide_wallet()
slide_trading()
slide_fraud()
slide_ai()
slide_kafka()
slide_ledger()
slide_redis()
slide_demo()
slide_achievements()
slide_thankyou()

OUT = "FinTech_Bank_Application.pptx"
prs.save(OUT)
print(f"\nSaved: {OUT}  ({len(prs.slides)} slides)")
print("Open in Microsoft PowerPoint or LibreOffice Impress.")
