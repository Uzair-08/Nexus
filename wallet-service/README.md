# Wallet Service — FinTech Platform

## Overview
The **Wallet Service** handles creation and management of user wallets across different currencies (USD, EUR, BTC, etc.). It communicates with the Ledger Service to execute deposits and withdrawals.

## Features
- Multi-currency wallet creation and retrieval
- Deposits and withdrawals (interacts with Ledger Service)
- System and Commission wallets
- Admin endpoints (freeze/unfreeze wallets, metrics)
- JWT-based authentication validation

## Tech Stack
- Java 21 / Spring Boot 3.4.1
- PostgreSQL (JPA/Hibernate)
- MapStruct, Lombok
- OpenAPI (SpringDoc)
- Eureka Client
- Resilience4j (Circuit Breaker & Retry for Ledger Service calls)

## Port
`8082`

## API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/wallets` | Create a wallet |
| GET | `/api/wallets` | List my wallets |
| GET | `/api/wallets/{id}` | Get wallet details |
| POST | `/api/wallets/{id}/deposit` | Deposit funds |
| POST | `/api/wallets/{id}/withdraw` | Withdraw funds |
| GET | `/api/wallets/internal/...` | Internal service lookup |
| POST | `/api/wallets/admin/...` | Admin ops (toggle freeze) |
| GET | `/api/wallets/admin/...` | Admin metrics |

## Configuration
Copy `.env.example` to `.env` and fill in values before running.

```bash
cp .env.example .env
mvn spring-boot:run
```
