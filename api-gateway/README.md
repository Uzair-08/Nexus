# API Gateway — FinTech Platform

## Overview
The **API Gateway** acts as the single entry point for all client requests to the FinTech microservices platform. It routes requests to the appropriate backend services and handles cross-cutting concerns like CORS.

## Features
- Dynamic routing to microservices via Eureka Service Discovery
- CORS configuration for frontend clients
- Load balancing across service instances

## Tech Stack
- Java 21 / Spring Boot 3.4.1
- Spring Cloud Gateway
- Eureka Client

## Port
`8080`

## Routes
- `/api/auth/**` -> Auth Service
- `/api/wallets/**` -> Wallet Service
- `/api/ledger/**` -> Ledger Service
- `/api/trades/**` -> Trade Service

## Configuration
Copy `.env.example` to `.env` and fill in values before running.

```bash
cp .env.example .env
mvn spring-boot:run
```
