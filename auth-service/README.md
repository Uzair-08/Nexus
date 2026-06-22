# Auth Service — FinTech Platform

## Overview
The **Auth Service** handles user registration, authentication, and JWT token issuance for the FinTech microservices platform.

## Features
- User registration with email/password
- JWT-based authentication (login)
- Spring Security integration
- Localized error messages via `error.properties`

## Tech Stack
- Java 21 / Spring Boot 3.4.1
- Spring Security + JJWT 0.12.6
- PostgreSQL (JPA/Hibernate)
- MapStruct, Lombok
- OpenAPI (SpringDoc)
- Eureka Client (service discovery)

## Port
`8081`

## API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login and receive JWT |

## Configuration
Copy `.env.example` to `.env` and fill in values before running.

```bash
cp .env.example .env
mvn spring-boot:run
```

## Environment Variables
See `.env.example` for all required variables.
