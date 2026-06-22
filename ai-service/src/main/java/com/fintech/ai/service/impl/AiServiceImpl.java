package com.fintech.ai.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.ai.dto.*;
import com.fintech.ai.entity.ConditionalOrder;
import com.fintech.ai.enums.IntentType;
import com.fintech.ai.enums.OrderCondition;
import com.fintech.ai.enums.OrderStatus;
import com.fintech.ai.repository.ConditionalOrderRepository;
import com.fintech.ai.service.AiService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiServiceImpl implements AiService {

    private final ConditionalOrderRepository orderRepository;
    private final ObjectMapper objectMapper;
    private final RestTemplate restTemplate = new RestTemplate();

    @Value("${app.groq.api-key}")
    private String groqApiKey;

    @Value("${app.groq.model}")
    private String groqModel;

    @Value("${app.groq.url}")
    private String groqUrl;

    @Value("${app.service.wallet-service-url}")
    private String walletServiceUrl;

    @Value("${app.service.trade-service-url}")
    private String tradeServiceUrl;

    @Value("${app.service.auth-service-url}")
    private String authServiceUrl;

    @Value("${app.service.ledger-service-url}")
    private String ledgerServiceUrl;

    private static final String SYSTEM_PROMPT = """
        You are a financial intent parser for a banking platform. Given the user's message, extract one or more intents.
        
        ALWAYS respond with ONLY valid JSON. No markdown, no explanation, no extra text. Just the JSON object.
        
        Available intent types:
        - TRANSFER: Send money to another user. Requires: amount, currency (or sellCurrency), recipientEmail or recipientId
        - CREATE_TRADE: Create a marketplace trade offer. Requires: sellCurrency, buyCurrency, amount, exchangeRate (optional), partialFillsAllowed (boolean, default false), expirationHours (integer, default 24)
        - FIND_TRADES: Find open trades in the marketplace. Requires: sellCurrency, buyCurrency
        - ACCEPT_TRADE: Accept an existing trade offer. Requires: tradeId
        - CONVERT: Instant currency conversion at market rate. Requires: sellCurrency, buyCurrency, amount
        - CONDITIONAL_ORDER: Set a limit order that triggers when a rate condition is met. Requires: sellCurrency, buyCurrency, amount, condition (BELOW or ABOVE), targetRate, timeframeHours (default 48)
        - CHECK_BALANCE: Check wallet balances. Optional: currency (to check specific wallet)
        - TRANSACTION_HISTORY: View recent transactions. Optional: limit (default 5), currency
        - CHECK_RATE: Check live exchange rate for a currency pair. Use ONLY when the user wants the rate itself with NO specific amount to convert (e.g. "what is EUR/USD rate?", "show me all rates for USD", "what is the maximum/best rate I can get for USD to INR?"). If buyCurrency is unknown or user asks "all rates", set buyCurrency to null. Requires: sellCurrency. Optional: buyCurrency.
        - CREATE_WALLET: Create a new currency wallet. Requires: currency. IMPORTANT: Only these currencies are accepted: USD, EUR, GBP, BTC, ETH, INR. If the user requests any other currency (e.g. PKR, CAD, JPY), do NOT extract a CREATE_WALLET intent. Instead, set intents to [] and use the message field to tell the user that only USD, EUR, GBP, BTC, ETH, and INR wallets are supported.
        - CANCEL_TRADE: Cancel an existing trade. Requires: tradeId
        - DEPOSIT: Deposit funds to wallet. Requires: amount, currency, paymentMethod (e.g., BANK_TRANSFER, CREDIT_CARD), and paymentDetails (e.g., an account or card number).
        - WITHDRAW: Withdraw funds from wallet. Requires: amount, currency
        - SCHEDULE_TRANSFER: Schedule a future or recurring transfer. Requires: amount, currency (or sellCurrency), recipientEmail or recipientId, scheduleType (ONCE, DAILY, WEEKLY, MONTHLY), startAt (ISO-8601 string)
        - PORTFOLIO_SUMMARY: Calculate total portfolio value, identify biggest wallet, or portfolio percentages. Optional: targetCurrency (the currency to express the total value in, e.g. INR if user says "in INR", USD if user says "in USD"). Default targetCurrency is USD.
        - MY_TRADES: View active/open/pending escrow trades for the current user.
        - CONFIRM_ESCROW: Release funds for a pending escrow trade. Requires: tradeId
        - DISPUTE_ESCROW: Raise a dispute for an escrow trade. Requires: tradeId
        - LEDGER_QUERY: Query ledger stats (e.g., biggest credit, total debits, recent entries). Requires: queryType (e.g., 'biggest_credit', 'total_debit', 'recent')
        - LIST_SCHEDULES: Show all active scheduled transfers.
        - CANCEL_SCHEDULE: Cancel a scheduled transfer. Requires: scheduleId
        - UPDATE_SCHEDULE: Update a scheduled transfer amount. Requires: scheduleId, amount
        - CALCULATE_CONVERSION: Preview a currency conversion WITH a specific amount. Use this whenever the user mentions an amount AND two currencies (e.g. \"how much is 100 USD in INR\", \"10 USD to INR\", \"convert 500 EUR to GBP\"). Requires: sellCurrency, buyCurrency, amount.
        - NAVIGATE: Navigate to a specific page. Requires: targetPage. Use EXACTLY one of these values: "dashboard", "wallets", "send", "p2p" (for marketplace / P2P trades), "rates" (for live exchange rates), "ledger", "scheduled" (for scheduled transfers), "profile". Do NOT use any other value.
        - INIT_DASHBOARD: Contextual intelligence summary fired automatically on dashboard load.
        
        CRITICAL RULE: If the user's message is missing ANY required field for an intent (for example, they say "deposit 1000" but don't provide a payment method or card number), do NOT extract that intent. Instead, set `intents` to an empty list `[]`, set `requiresConfirmation` to `false`, and use the `message` field to explicitly ask the user for the missing information.

        CRITICAL RULE — DO NOT RE-EXECUTE COMPLETED ACTIONS: If the conversation history shows that an action was already successfully executed (the assistant already reported a completed trade, transfer, conversion, etc.), and the user is now asking a follow-up question ABOUT that action (e.g., "does it allow partial trades?", "what was the rate?", "can I cancel it?", "how long does it last?"), respond ONLY with a conversational answer — set intents to [] and answer the question in the message field. Do NOT re-execute or re-trigger any intent. Only re-run an intent if the user explicitly requests a NEW action (e.g., "create another one", "do it again").

        CRITICAL RULE — MAX RATE: The platform allows a maximum exchange rate of market rate × 1.05 (plus 5 percent) when creating a trade. If the user explicitly asks for the "maximum rate", "best rate", "highest rate I can offer", or similar, use CHECK_RATE to get the live rate and include in the message that the max rate = live rate × 1.05. For a plain "what is the rate" question, do NOT include max rate information.
        
        For currency fields, always use the 3-letter ISO code (e.g., USD, EUR, INR, GBP, BTC, ETH).
        If the user says "dollars" use USD, "euros" use EUR, "rupees" use INR, "pounds" use GBP, etc.
        If the user mentions "last recipient" or "same person I sent to yesterday", set recipientId to -1 (the backend will resolve this automatically).
        
        For PORTFOLIO_SUMMARY: If the user says "in INR", "in EUR", "in GBP", etc., set targetCurrency to that currency code. If they say "what percentage", "breakdown", or "allocation", include targetCurrency as USD unless they specify another.
        
        Response format:
        {
          "message": "Human-readable summary of what you understood",
          "intents": [
            {
              "type": "TRANSFER",
              "description": "Send 50 USD to admin@fintech.com",
              "amount": 50,
              "sellCurrency": "USD",
              "recipientEmail": "admin@fintech.com"
            }
          ],
          "requiresConfirmation": true
        }
        
        Set requiresConfirmation to true for actions that modify data (TRANSFER, SCHEDULE_TRANSFER, CREATE_TRADE, ACCEPT_TRADE, CONVERT, CONDITIONAL_ORDER, DEPOSIT, WITHDRAW, CANCEL_TRADE, CREATE_WALLET, CANCEL_SCHEDULE, UPDATE_SCHEDULE, CONFIRM_ESCROW, DISPUTE_ESCROW).
        Set requiresConfirmation to false for read-only queries (CHECK_BALANCE, TRANSACTION_HISTORY, CHECK_RATE, FIND_TRADES, PORTFOLIO_SUMMARY, MY_TRADES, LEDGER_QUERY, LIST_SCHEDULES, CALCULATE_CONVERSION, NAVIGATE, INIT_DASHBOARD).
        
        USER WALLETS CONTEXT:
        %s
        
        CURRENT DATE AND TIME (For ISO-8601 formatting): %s
        """;

    @Override
    public IntentResponse parseCommand(String message, List<Map<String, String>> history, Integer userId, String token) {
        log.info("AI_PARSE | userId={} | message={}", userId, message);

        String walletContext = fetchWalletContext(userId, token);
        String currentDateTime = java.time.LocalDateTime.now().toString();
        String systemPrompt = String.format(SYSTEM_PROMPT, walletContext, currentDateTime);

        String aiResponse = callLLM(systemPrompt, history, message);
        log.debug("AI_RESPONSE | raw={}", aiResponse);

        try {
            // Clean response: strip markdown code fences if present
            String cleaned = aiResponse.trim();
            if (cleaned.startsWith("```")) {
                cleaned = cleaned.replaceAll("^```[a-zA-Z]*\\n?", "").replaceAll("\\n?```$", "").trim();
            }

            IntentResponse response = objectMapper.readValue(cleaned, IntentResponse.class);
            
            for (ParsedIntent intent : response.getIntents()) {
                if (intent.getType() == com.fintech.ai.enums.IntentType.CONVERT || intent.getType() == com.fintech.ai.enums.IntentType.CREATE_TRADE) {
                    if (intent.getSellCurrency() != null && intent.getBuyCurrency() != null && intent.getExchangeRate() == null) {
                        try {
                            java.math.BigDecimal rate = fetchLiveRate(intent.getSellCurrency(), intent.getBuyCurrency(), token);
                            response.setMessage(response.getMessage() + "\n(Live market rate: 1 " + intent.getSellCurrency() + " = " + rate + " " + intent.getBuyCurrency() + ")");
                        } catch (Exception e) {
                            log.warn("Failed to fetch live rate for enrichment: {}", e.getMessage());
                        }
                        break;
                    }
                }
            }

            log.info("AI_PARSE OK | userId={} | intents={}", userId, response.getIntents().size());
            return response;
        } catch (Exception e) {
            log.error("AI_PARSE FAILED | Could not parse Gemini response | error={}", e.getMessage());
            return IntentResponse.builder()
                    .message("I understood your request but had trouble parsing it. Could you rephrase?")
                    .intents(List.of())
                    .requiresConfirmation(false)
                    .build();
        }
    }

    @Override
    public ExecutionResult executeIntents(List<ParsedIntent> intents, Integer userId, String token) {
        log.info("AI_EXECUTE | userId={} | intentCount={}", userId, intents.size());

        List<ExecutionResult.IntentResult> results = new ArrayList<>();
        boolean allSuccess = true;

        for (ParsedIntent intent : intents) {
            ExecutionResult.IntentResult result;
            try {
                result = executeSingleIntent(intent, userId, token);
            } catch (HttpClientErrorException e) {
                log.error("AI_EXECUTE FAILED | type={} | status={} | body={}", intent.getType(), e.getStatusCode(), e.getResponseBodyAsString());
                String userMessage = extractUserMessage(e);
                result = ExecutionResult.IntentResult.builder()
                        .intentType(intent.getType().name())
                        .success(false)
                        .message(userMessage)
                        .build();
            } catch (Exception e) {
                log.error("AI_EXECUTE FAILED | type={} | error={}", intent.getType(), e.getMessage());
                result = ExecutionResult.IntentResult.builder()
                        .intentType(intent.getType().name())
                        .success(false)
                        .message("Something went wrong. Please try again.")
                        .build();
            }
            if (!result.isSuccess()) allSuccess = false;
            results.add(result);
        }

        return ExecutionResult.builder()
                .success(allSuccess)
                .summary(allSuccess ? "All actions completed successfully!" : "Some actions failed. See details below.")
                .results(results)
                .build();
    }

    private String extractUserMessage(HttpClientErrorException e) {
        try {
            JsonNode body = objectMapper.readTree(e.getResponseBodyAsString());
            if (body.has("message") && !body.get("message").isNull()) {
                return body.get("message").asText();
            }
        } catch (Exception ignored) {}
        return switch (e.getStatusCode().value()) {
            case 400 -> "Invalid request. Please check your input and try again.";
            case 403 -> "You don't have permission to perform this action.";
            case 404 -> "The requested resource was not found.";
            case 409 -> "This action conflicts with the current state. Please try again.";
            default -> "The action could not be completed. Please try again.";
        };
    }

    private ExecutionResult.IntentResult executeSingleIntent(ParsedIntent intent, Integer userId, String token) {
        return switch (intent.getType()) {
            case TRANSFER -> executeTransfer(intent, userId, token);
            case CREATE_TRADE -> executeCreateTrade(intent, userId, token);
            case FIND_TRADES -> executeFindTrades(intent, userId, token);
            case ACCEPT_TRADE -> executeAcceptTrade(intent, userId, token);
            case CONVERT -> executeConvert(intent, userId, token);
            case CONDITIONAL_ORDER -> executeConditionalOrder(intent, userId);
            case CHECK_BALANCE -> executeCheckBalance(userId, token, intent.getCurrency());
            case CHECK_RATE -> executeCheckRate(intent, token);
            case CREATE_WALLET -> executeCreateWallet(intent, userId, token);
            case CANCEL_TRADE -> executeCancelTrade(intent, userId, token);
            case DEPOSIT -> executeDeposit(intent, userId, token);
            case WITHDRAW -> executeWithdraw(intent, userId, token);
            case TRANSACTION_HISTORY -> executeTransactionHistory(intent, userId, token);
            case SCHEDULE_TRANSFER -> executeScheduleTransfer(intent, userId, token);
            case PORTFOLIO_SUMMARY -> executePortfolioSummary(intent, userId, token);
            case MY_TRADES -> executeMyTrades(intent, userId, token);
            case CONFIRM_ESCROW -> executeConfirmEscrow(intent, userId, token);
            case DISPUTE_ESCROW -> executeDisputeEscrow(intent, userId, token);
            case LEDGER_QUERY -> executeLedgerQuery(intent, userId, token);
            case LIST_SCHEDULES -> executeListSchedules(intent, userId, token);
            case CANCEL_SCHEDULE -> executeCancelSchedule(intent, userId, token);
            case UPDATE_SCHEDULE -> executeUpdateSchedule(intent, userId, token);
            case CALCULATE_CONVERSION -> executeCalculateConversion(intent, userId, token);
            case NAVIGATE -> executeNavigate(intent, userId, token);
            case INIT_DASHBOARD -> executeInitDashboard(intent, userId, token);
            default -> ExecutionResult.IntentResult.builder()
                    .intentType("UNKNOWN").success(false).message("Unknown intent type").build();
        };
    }

    private ExecutionResult.IntentResult executeTransfer(ParsedIntent intent, Integer userId, String token) {
        // First resolve recipient
        if ("admin@fintech.com".equalsIgnoreCase(intent.getRecipientEmail())) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("TRANSFER").success(false).message("Cannot transfer funds to the platform administrator.").build();
        }
        Integer recipientId = intent.getRecipientId();
        if (recipientId == null && intent.getRecipientEmail() != null) {
            recipientId = resolveRecipientId(intent.getRecipientEmail(), token);
        }
        if (recipientId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("TRANSFER").success(false).message("Could not find recipient user").build();
        }

        // Find wallet for currency
        String currency = intent.getSellCurrency() != null ? intent.getSellCurrency() : intent.getCurrency();
        Integer walletId = intent.getWalletId();
        if (walletId == null) {
            walletId = findWalletId(userId, currency, token);
        }
        if (walletId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("TRANSFER").success(false).message("No " + currency + " wallet found").build();
        }

        Map<String, Object> body = Map.of("destinationUserId", recipientId, "amount", intent.getAmount());
        HttpEntity<Map<String, Object>> req = new HttpEntity<>(body, authHeaders(token));
        restTemplate.postForEntity(walletServiceUrl + "/api/wallets/" + walletId + "/transfer-direct", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("TRANSFER").success(true)
                .message("Transferred " + intent.getAmount() + " " + currency + " to " + (intent.getRecipientEmail() != null ? intent.getRecipientEmail() : "User #" + recipientId))
                .build();
    }

    private ExecutionResult.IntentResult executeCreateTrade(ParsedIntent intent, Integer userId, String token) {
        String sellCurrency = intent.getSellCurrency() != null ? intent.getSellCurrency() : intent.getCurrency();
        String buyCurrency = intent.getBuyCurrency();
        if (sellCurrency == null || buyCurrency == null || intent.getAmount() == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("CREATE_TRADE").success(false).message("Missing trade parameters").build();
        }

        Map<String, Object> reqBody = new HashMap<>();
        reqBody.put("sellCurrency", sellCurrency);
        reqBody.put("buyCurrency", buyCurrency);
        reqBody.put("sellAmount", intent.getAmount());
        reqBody.put("tradeType", "DIRECT");
        if (intent.getExchangeRate() != null) {
            reqBody.put("exchangeRate", intent.getExchangeRate());
        }
        if (intent.getPartialFillsAllowed() != null) {
            reqBody.put("allowPartialFill", intent.getPartialFillsAllowed());
        }
        if (intent.getExpirationHours() != null) {
            reqBody.put("expirationHours", intent.getExpirationHours());
        }

        HttpEntity<Map<String, Object>> req = new HttpEntity<>(reqBody, authHeaders(token));
        ResponseEntity<Object> res = restTemplate.postForEntity(tradeServiceUrl + "/api/trades", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("CREATE_TRADE").success(true)
                .message("Created trade: Sell " + intent.getAmount() + " " + sellCurrency + " for " + buyCurrency)
                .data(res.getBody())
                .build();
    }

    private ExecutionResult.IntentResult executeFindTrades(ParsedIntent intent, Integer userId, String token) {
        String sellCurrency = intent.getSellCurrency();
        String buyCurrency = intent.getBuyCurrency();
        
        String url = tradeServiceUrl + "/api/trades?tradeType=DIRECT";
        if (sellCurrency != null) url += "&sellCurrency=" + sellCurrency;
        if (buyCurrency != null) url += "&buyCurrency=" + buyCurrency;
        
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object> res = restTemplate.exchange(url, HttpMethod.GET, req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("FIND_TRADES").success(true)
                .message("Here are the available trades. To accept one, say 'Accept trade <tradeId>'.")
                .data(res.getBody())
                .build();
    }

    private ExecutionResult.IntentResult executeAcceptTrade(ParsedIntent intent, Integer userId, String token) {
        Integer tradeId = intent.getTradeId();
        if (tradeId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("ACCEPT_TRADE").success(false).message("Trade ID is required").build();
        }

        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object> res = restTemplate.postForEntity(tradeServiceUrl + "/api/trades/" + tradeId + "/accept", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("ACCEPT_TRADE").success(true)
                .message("Successfully accepted trade #" + tradeId)
                .data(res.getBody())
                .build();
    }

    private ExecutionResult.IntentResult executeConvert(ParsedIntent intent, Integer userId, String token) {
        BigDecimal rate = fetchLiveRate(intent.getSellCurrency(), intent.getBuyCurrency(), token);

        Map<String, Object> body = new HashMap<>();
        body.put("sellCurrency", intent.getSellCurrency());
        body.put("buyCurrency", intent.getBuyCurrency());
        body.put("sellAmount", intent.getAmount());
        body.put("exchangeRate", rate);
        body.put("expirationHours", 1);
        body.put("allowPartialFill", false);

        HttpEntity<Map<String, Object>> req = new HttpEntity<>(body, authHeaders(token));
        restTemplate.postForEntity(tradeServiceUrl + "/api/trades", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("CONVERT").success(true)
                .message("Conversion order created: " + intent.getAmount() + " " + intent.getSellCurrency() + " → " + intent.getBuyCurrency() + " at market rate " + rate)
                .build();
    }

    private ExecutionResult.IntentResult executeConditionalOrder(ParsedIntent intent, Integer userId) {
        if (intent.getAmount() == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("CONDITIONAL_ORDER").success(false).message("Please specify the amount you want to buy or sell.").build();
        }
        
        ConditionalOrder order = orderRepository.save(ConditionalOrder.builder()
                .userId(userId)
                .sellCurrency(intent.getSellCurrency())
                .buyCurrency(intent.getBuyCurrency())
                .amount(intent.getAmount())
                .targetRate(intent.getTargetRate())
                .condition(OrderCondition.valueOf(intent.getCondition()))
                .status(OrderStatus.ACTIVE)
                .expiresAt(LocalDateTime.now().plusHours(intent.getTimeframeHours() != null ? intent.getTimeframeHours() : 48))
                .build());

        return ExecutionResult.IntentResult.builder()
                .intentType("CONDITIONAL_ORDER").success(true)
                .message("Conditional order #" + order.getId() + " created: Buy " + intent.getAmount() + " " + intent.getBuyCurrency()
                        + " when " + intent.getSellCurrency() + "/" + intent.getBuyCurrency() + " goes " + intent.getCondition() + " " + intent.getTargetRate()
                        + " (expires in " + (intent.getTimeframeHours() != null ? intent.getTimeframeHours() : 48) + "h)")
                .data(order)
                .build();
    }

    private ExecutionResult.IntentResult executeCheckBalance(Integer userId, String token, String currency) {
        HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object[]> res = restTemplate.exchange(walletServiceUrl + "/api/wallets", HttpMethod.GET, req, Object[].class);
        Object[] wallets = res.getBody();

        if (wallets == null || wallets.length == 0) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("CHECK_BALANCE").success(true).message("You don't have any wallets yet.").build();
        }

        StringBuilder sb = new StringBuilder("Your balances:\n");
        for (Object w : wallets) {
            Map<String, Object> wallet = objectMapper.convertValue(w, new TypeReference<>() {});
            String cur = (String) wallet.get("currency");
            if (currency != null && !currency.equalsIgnoreCase(cur)) continue;
            BigDecimal availableBalance = new BigDecimal(wallet.get("availableBalance").toString());
            sb.append("• ").append(cur).append(": ").append(availableBalance).append("\n");
        }

        return ExecutionResult.IntentResult.builder()
                .intentType("CHECK_BALANCE").success(true).message(sb.toString()).data(wallets).build();
    }

    private ExecutionResult.IntentResult executeCheckRate(ParsedIntent intent, String token) {
        String fromCurrency = intent.getSellCurrency();
        String toCurrency = intent.getBuyCurrency();

        // "Show all rates for USD" — buyCurrency is null, return all rates
        if (toCurrency == null || toCurrency.isBlank()) {
            try {
                HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
                ResponseEntity<JsonNode> res = restTemplate.exchange(
                        tradeServiceUrl + "/api/trades/oracle/rates?base=" + fromCurrency,
                        HttpMethod.GET, req, JsonNode.class);
                JsonNode body = res.getBody();
                if (body != null && body.has("rates")) {
                    StringBuilder sb = new StringBuilder("Live exchange rates for 1 " + fromCurrency + ":\n");
                    body.get("rates").fields().forEachRemaining(e ->
                        sb.append("\u2022 ").append(e.getKey()).append(": ").append(e.getValue().asText()).append("\n")
                    );
                    return ExecutionResult.IntentResult.builder()
                            .intentType("CHECK_RATE").success(true).message(sb.toString()).build();
                }
            } catch (Exception e) {
                log.warn("Failed to fetch all rates: {}", e.getMessage());
            }
            return ExecutionResult.IntentResult.builder()
                    .intentType("CHECK_RATE").success(false).message("Could not fetch rates for " + fromCurrency).build();
        }

        // Specific pair rate
        BigDecimal rate = fetchLiveRate(fromCurrency, toCurrency, token);

        // If user provided an amount (e.g. "how much is 100 USD in INR")
        if (intent.getAmount() != null && intent.getAmount().compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal result = intent.getAmount().multiply(rate).setScale(2, java.math.RoundingMode.HALF_UP);
            java.util.Map<String, String> syms = java.util.Map.of(
                "USD", "$", "EUR", "\u20ac", "INR", "\u20b9", "GBP", "\u00a3"
            );
            String fromSym = syms.getOrDefault(fromCurrency, "");
            String toSym   = syms.getOrDefault(toCurrency, "");
            return ExecutionResult.IntentResult.builder()
                    .intentType("CHECK_RATE").success(true)
                    .message(fromSym + intent.getAmount() + " " + fromCurrency + " = " + toSym + result + " " + toCurrency
                             + "\n(Rate: 1 " + fromCurrency + " = " + rate + " " + toCurrency + ")")
                    .build();
        }

        return ExecutionResult.IntentResult.builder()
                .intentType("CHECK_RATE").success(true)
                .message("1 " + fromCurrency + " = " + rate + " " + toCurrency)
                .build();
    }

    private ExecutionResult.IntentResult executeCreateWallet(ParsedIntent intent, Integer userId, String token) {
        String cur = intent.getCurrency() != null ? intent.getCurrency() : intent.getSellCurrency();
        // Validate against accepted currencies
        java.util.Set<String> accepted = java.util.Set.of("USD", "EUR", "GBP", "BTC", "ETH", "INR");
        if (cur == null || !accepted.contains(cur.toUpperCase())) {
            String curDisplay = cur != null ? cur.toUpperCase() : "unknown";
            return ExecutionResult.IntentResult.builder()
                    .intentType("CREATE_WALLET").success(false)
                    .message("Sorry, " + curDisplay + " wallets are not supported. Accepted currencies are: USD, EUR, GBP, BTC, ETH, INR.")
                    .build();
        }
        Map<String, Object> body = Map.of("currency", cur.toUpperCase());
        HttpEntity<Map<String, Object>> req = new HttpEntity<>(body, authHeaders(token));
        restTemplate.postForEntity(walletServiceUrl + "/api/wallets", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("CREATE_WALLET").success(true)
                .message("Created a new " + cur.toUpperCase() + " wallet!").build();
    }

    private ExecutionResult.IntentResult executeCancelTrade(ParsedIntent intent, Integer userId, String token) {
        HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
        Integer tradeId = intent.getTradeId();
        
        if (tradeId != null && tradeId == -1) {
            try {
                ResponseEntity<Map[]> res = restTemplate.exchange(tradeServiceUrl + "/api/trades/my", HttpMethod.GET, req, Map[].class);
                Map[] trades = res.getBody();
                if (trades != null && trades.length > 0) {
                    tradeId = (Integer) trades[0].get("id");
                } else {
                    return ExecutionResult.IntentResult.builder().intentType("CANCEL_TRADE").success(false).message("No active trades found to cancel.").build();
                }
            } catch (Exception e) {
                return ExecutionResult.IntentResult.builder().intentType("CANCEL_TRADE").success(false).message("Failed to fetch your active trades.").build();
            }
        }

        restTemplate.exchange(tradeServiceUrl + "/api/trades/" + tradeId, HttpMethod.DELETE, req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("CANCEL_TRADE").success(true)
                .message("Trade #" + tradeId + " has been cancelled.").build();
    }

    private ExecutionResult.IntentResult executeDeposit(ParsedIntent intent, Integer userId, String token) {
        String cur = intent.getCurrency() != null ? intent.getCurrency() : intent.getSellCurrency();
        Integer walletId = findWalletId(userId, cur, token);
        if (walletId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("DEPOSIT").success(false).message("No " + cur + " wallet found. Create one first.").build();
        }

        Map<String, Object> body = Map.of(
            "amount", intent.getAmount(), 
            "paymentMethod", intent.getPaymentMethod() != null ? intent.getPaymentMethod() : "BANK_TRANSFER", 
            "paymentDetails", intent.getPaymentDetails() != null ? intent.getPaymentDetails() : "AI Deposit"
        );
        HttpEntity<Map<String, Object>> req = new HttpEntity<>(body, authHeaders(token));
        restTemplate.postForEntity(walletServiceUrl + "/api/wallets/" + walletId + "/deposit", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("DEPOSIT").success(true)
                .message("Deposited " + intent.getAmount() + " " + cur + " to your wallet.").build();
    }

    private ExecutionResult.IntentResult executeWithdraw(ParsedIntent intent, Integer userId, String token) {
        String cur = intent.getCurrency() != null ? intent.getCurrency() : intent.getSellCurrency();
        Integer walletId = findWalletId(userId, cur, token);
        if (walletId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("WITHDRAW").success(false).message("No " + cur + " wallet found.").build();
        }

        Map<String, Object> body = Map.of("amount", intent.getAmount());
        HttpEntity<Map<String, Object>> req = new HttpEntity<>(body, authHeaders(token));
        restTemplate.postForEntity(walletServiceUrl + "/api/wallets/" + walletId + "/withdraw", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("WITHDRAW").success(true)
                .message("Withdrew " + intent.getAmount() + " " + cur + " from your wallet.").build();
    }

    private List<Integer> fetchAllWalletIds(Integer userId, String token) {
        List<Integer> walletIds = new ArrayList<>();
        try {
            HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<Object[]> res = restTemplate.exchange(walletServiceUrl + "/api/wallets", HttpMethod.GET, req, Object[].class);
            Object[] wallets = res.getBody();
            if (wallets != null) {
                for (Object w : wallets) {
                    Map<String, Object> wallet = objectMapper.convertValue(w, new TypeReference<>() {});
                    walletIds.add((Integer) wallet.get("id"));
                }
            }
        } catch (Exception e) {
            log.warn("Failed to get wallets: {}", e.getMessage());
        }
        return walletIds;
    }

    private String extractSortableDate(Object obj) {
        if (obj == null) return null;
        if (obj instanceof String) return (String) obj;
        if (obj instanceof java.util.List) {
            java.util.List<?> list = (java.util.List<?>) obj;
            if (list.size() >= 3) {
                return String.format("%04d-%02d-%02dT%02d:%02d:%02d",
                        ((Number)list.get(0)).intValue(),
                        ((Number)list.get(1)).intValue(),
                        ((Number)list.get(2)).intValue(),
                        list.size() > 3 ? ((Number)list.get(3)).intValue() : 0,
                        list.size() > 4 ? ((Number)list.get(4)).intValue() : 0,
                        list.size() > 5 ? ((Number)list.get(5)).intValue() : 0);
            }
        }
        return obj.toString();
    }

    private List<Map<String, Object>> fetchAllLedgerEntries(Integer userId, String token, int limit, List<Integer> walletIds) {
        HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (Integer wId : walletIds) {
            try {
                ResponseEntity<com.fasterxml.jackson.databind.JsonNode> res = restTemplate.exchange(
                        ledgerServiceUrl + "/api/ledger/wallet/" + wId + "?page=0&size=" + limit,
                        HttpMethod.GET, req, com.fasterxml.jackson.databind.JsonNode.class);
                com.fasterxml.jackson.databind.JsonNode body = res.getBody();
                if (body != null && body.has("content")) {
                    for (com.fasterxml.jackson.databind.JsonNode node : body.get("content")) {
                        allEntries.add(objectMapper.convertValue(node, new TypeReference<>() {}));
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to get ledger for wallet {}: {}", wId, e.getMessage());
            }
        }
        allEntries.sort((a, b) -> {
            String dateA = extractSortableDate(a.get("createdAt"));
            String dateB = extractSortableDate(b.get("createdAt"));
            if (dateA == null) return 1;
            if (dateB == null) return -1;
            return dateB.compareTo(dateA);
        });
        return allEntries;
    }

    private ExecutionResult.IntentResult executeTransactionHistory(ParsedIntent intent, Integer userId, String token) {
        String cur = intent.getCurrency() != null ? intent.getCurrency() : intent.getSellCurrency();
        int limit = intent.getLimit() != null ? intent.getLimit() : 5;

        // Build a walletId -> currency map for enrichment
        Map<Integer, String> walletCurrencyMap = new HashMap<>();
        try {
            HttpEntity<?> walletReq = new HttpEntity<>(authHeaders(token));
            ResponseEntity<Object[]> walletRes = restTemplate.exchange(walletServiceUrl + "/api/wallets", HttpMethod.GET, walletReq, Object[].class);
            Object[] allWallets = walletRes.getBody();
            if (allWallets != null) {
                for (Object w : allWallets) {
                    Map<String, Object> wallet = objectMapper.convertValue(w, new TypeReference<>() {});
                    walletCurrencyMap.put((Integer) wallet.get("id"), (String) wallet.get("currency"));
                }
            }
        } catch (Exception e) {
            log.warn("Failed to fetch wallet currency map: {}", e.getMessage());
        }

        List<Integer> walletIds = new ArrayList<>();
        if (cur != null) {
            Integer wId = findWalletId(userId, cur, token);
            if (wId != null) walletIds.add(wId);
        } else {
            walletIds = fetchAllWalletIds(userId, token);
        }

        if (walletIds.isEmpty()) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("TRANSACTION_HISTORY").success(true).message("No wallets found.").build();
        }

        List<Map<String, Object>> allEntries = fetchAllLedgerEntries(userId, token, limit, walletIds);
        List<Map<String, Object>> limitedEntries = allEntries.stream().limit(limit).map(entry -> {
            // Enrich entry with walletCurrency
            Map<String, Object> enriched = new HashMap<>(entry);
            Integer wId = (Integer) entry.get("walletId");
            if (wId != null && walletCurrencyMap.containsKey(wId)) {
                enriched.put("walletCurrency", walletCurrencyMap.get(wId));
            }
            return enriched;
        }).toList();

        return ExecutionResult.IntentResult.builder()
                .intentType("TRANSACTION_HISTORY").success(true)
                .message("Here are your recent transactions:")
                .data(Map.of("content", limitedEntries))
                .build();
    }

    private ExecutionResult.IntentResult executeScheduleTransfer(ParsedIntent intent, Integer userId, String token) {
        Integer recipientId = intent.getRecipientId();
        if (recipientId == null && intent.getRecipientEmail() != null) {
            recipientId = resolveRecipientId(intent.getRecipientEmail(), token);
        }
        if (recipientId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("SCHEDULE_TRANSFER").success(false).message("Could not find recipient user").build();
        }

        String currency = intent.getSellCurrency() != null ? intent.getSellCurrency() : intent.getCurrency();
        Integer walletId = intent.getWalletId();
        if (walletId == null) {
            walletId = findWalletId(userId, currency, token);
        }
        if (walletId == null) {
            return ExecutionResult.IntentResult.builder()
                    .intentType("SCHEDULE_TRANSFER").success(false).message("No " + currency + " wallet found").build();
        }

        Map<String, Object> body = new HashMap<>();
        body.put("receiverUserId", recipientId);
        body.put("amount", intent.getAmount());
        body.put("currency", currency);
        body.put("scheduleType", intent.getScheduleType() != null ? intent.getScheduleType().toUpperCase() : "ONCE");
        body.put("startAt", intent.getStartAt() != null ? intent.getStartAt() : LocalDateTime.now().plusDays(1).toString());
        if (intent.getNote() != null) body.put("note", intent.getNote());

        HttpEntity<Map<String, Object>> req = new HttpEntity<>(body, authHeaders(token));
        restTemplate.postForEntity(walletServiceUrl + "/api/wallets/" + walletId + "/scheduled-transfers", req, Object.class);

        return ExecutionResult.IntentResult.builder()
                .intentType("SCHEDULE_TRANSFER").success(true)
                .message("Scheduled " + body.get("scheduleType") + " transfer of " + intent.getAmount() + " " + currency + " to " + (intent.getRecipientEmail() != null ? intent.getRecipientEmail() : "User #" + recipientId))
                .build();
    }

    // --- Helper Methods ---

    private String callLLM(String systemPrompt, List<Map<String, String>> history, String userMessage) {
        List<Map<String, Object>> messages = new ArrayList<>();
        messages.add(Map.of("role", "system", "content", systemPrompt));

        if (history != null) {
            for (Map<String, String> entry : history) {
                String role = entry.get("role");
                String content = entry.get("content");
                if (role != null && content != null && !content.isBlank()) {
                    messages.add(Map.of("role", role, "content", content));
                }
            }
        }

        messages.add(Map.of("role", "user", "content", userMessage));

        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("model", groqModel);
        requestBody.put("messages", messages);
        requestBody.put("temperature", 0.1);
        requestBody.put("max_tokens", 2048);
        requestBody.put("response_format", Map.of("type", "json_object"));

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(groqApiKey);
        HttpEntity<Map<String, Object>> request = new HttpEntity<>(requestBody, headers);

        // Retry logic for rate-limiting (429)
        int maxRetries = 3;
        long waitMs = 3000;

        for (int attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                ResponseEntity<JsonNode> response = restTemplate.postForEntity(groqUrl, request, JsonNode.class);
                JsonNode body = response.getBody();

                if (body != null && body.has("choices") && body.get("choices").size() > 0) {
                    String content = body.get("choices").get(0).get("message").get("content").asText();
                    log.info("LLM_RESPONSE | model={} | tokens={}", groqModel,
                            body.has("usage") ? body.get("usage").get("total_tokens").asInt() : "unknown");
                    return content;
                }

                throw new RuntimeException("Groq API returned no choices");
            } catch (org.springframework.web.client.HttpClientErrorException e) {
                if (e.getStatusCode().value() == 429 && attempt < maxRetries) {
                    log.warn("LLM RATE LIMITED | attempt={}/{} | retrying in {}ms", attempt, maxRetries, waitMs);
                    try { Thread.sleep(waitMs); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
                    waitMs *= 2;
                } else if (e.getStatusCode().value() == 429) {
                    throw new RuntimeException("AI service is temporarily rate-limited. Please try again in a few seconds.");
                } else {
                    log.error("LLM ERROR | status={} | body={}", e.getStatusCode(), e.getResponseBodyAsString());
                    throw new RuntimeException("AI service error: " + e.getStatusCode());
                }
            }
        }

        throw new RuntimeException("AI call failed after retries");
    }

    private String fetchWalletContext(Integer userId, String token) {
        try {
            HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<Object[]> res = restTemplate.exchange(
                    walletServiceUrl + "/api/wallets", HttpMethod.GET, req, Object[].class);
            Object[] wallets = res.getBody();
            if (wallets == null || wallets.length == 0) return "User has no wallets.";

            StringBuilder sb = new StringBuilder();
            for (Object w : wallets) {
                Map<String, Object> wallet = objectMapper.convertValue(w, new TypeReference<>() {});
                sb.append("Wallet ID: ").append(wallet.get("id"))
                        .append(", Currency: ").append(wallet.get("currency"))
                        .append(", Balance: ").append(wallet.get("availableBalance"))
                        .append("\n");
            }
            return sb.toString();
        } catch (Exception e) {
            log.warn("Failed to fetch wallet context: {}", e.getMessage());
            return "Could not fetch wallet info.";
        }
    }

    private Integer resolveRecipientId(String email, String token) {
        try {
            HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<JsonNode> res = restTemplate.exchange(
                    authServiceUrl + "/api/auth/users/search?query=" + email,
                    HttpMethod.GET, req, JsonNode.class);
            JsonNode body = res.getBody();
            return body != null ? body.get("id").asInt() : null;
        } catch (Exception e) {
            log.warn("Could not resolve recipient: {}", e.getMessage());
            return null;
        }
    }

    private Integer findWalletId(Integer userId, String currency, String token) {
        try {
            HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<Object[]> res = restTemplate.exchange(
                    walletServiceUrl + "/api/wallets", HttpMethod.GET, req, Object[].class);
            Object[] wallets = res.getBody();
            if (wallets == null) return null;

            for (Object w : wallets) {
                Map<String, Object> wallet = objectMapper.convertValue(w, new TypeReference<>() {});
                if (currency.equalsIgnoreCase((String) wallet.get("currency"))) {
                    return (Integer) wallet.get("id");
                }
            }
        } catch (Exception e) {
            log.warn("Could not find wallet: {}", e.getMessage());
        }
        return null;
    }

    private Integer findFirstWalletId(Integer userId, String token) {
        try {
            HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<Object[]> res = restTemplate.exchange(
                    walletServiceUrl + "/api/wallets", HttpMethod.GET, req, Object[].class);
            Object[] wallets = res.getBody();
            if (wallets != null && wallets.length > 0) {
                Map<String, Object> wallet = objectMapper.convertValue(wallets[0], new TypeReference<>() {});
                return (Integer) wallet.get("id");
            }
        } catch (Exception e) {
            log.warn("Could not find first wallet: {}", e.getMessage());
        }
        return null;
    }

    private BigDecimal fetchLiveRate(String from, String to, String token) {
        try {
            HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<JsonNode> res = restTemplate.exchange(
                    tradeServiceUrl + "/api/trades/oracle/rates?base=" + from,
                    HttpMethod.GET, req, JsonNode.class);
            JsonNode body = res.getBody();
            if (body != null && body.has("rates") && body.get("rates").has(to)) {
                return new BigDecimal(body.get("rates").get(to).asText());
            }
        } catch (Exception e) {
            log.warn("Failed to fetch rate: {}", e.getMessage());
        }
        return BigDecimal.ONE;
    }
    private ExecutionResult.IntentResult executePortfolioSummary(ParsedIntent intent, Integer userId, String token) {
        HttpEntity<?> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object[]> res = restTemplate.exchange(walletServiceUrl + "/api/wallets", HttpMethod.GET, req, Object[].class);
        Object[] wallets = res.getBody();
        if (wallets == null || wallets.length == 0) {
            return ExecutionResult.IntentResult.builder().intentType("PORTFOLIO_SUMMARY").success(true).message("You have no active wallets.").build();
        }

        // Determine the display currency — use targetCurrency from intent if provided, otherwise USD
        String displayCurrency = "USD";
        if (intent.getTargetCurrency() != null && !intent.getTargetCurrency().isBlank()) {
            displayCurrency = intent.getTargetCurrency().toUpperCase();
        } else if (intent.getBuyCurrency() != null && !intent.getBuyCurrency().isBlank()) {
            displayCurrency = intent.getBuyCurrency().toUpperCase();
        }

        // Fetch the rate from USD to displayCurrency so we can convert totals
        BigDecimal usdToDisplayRate = BigDecimal.ONE;
        if (!"USD".equalsIgnoreCase(displayCurrency)) {
            try {
                usdToDisplayRate = fetchLiveRate("USD", displayCurrency, token);
                if (usdToDisplayRate == null || usdToDisplayRate.compareTo(BigDecimal.ZERO) == 0) {
                    usdToDisplayRate = BigDecimal.ONE;
                    displayCurrency = "USD";
                }
            } catch (Exception e) {
                log.warn("Failed to fetch USD->{} rate, falling back to USD", displayCurrency);
                usdToDisplayRate = BigDecimal.ONE;
                displayCurrency = "USD";
            }
        }

        BigDecimal totalUsd = BigDecimal.ZERO;
        String biggestWalletCurrency = "";
        BigDecimal maxWalletUsd = BigDecimal.ZERO;
        Map<String, BigDecimal> walletUsdValues = new HashMap<>();

        for (Object w : wallets) {
            Map<String, Object> wallet = objectMapper.convertValue(w, new TypeReference<>() {});
            String currency = (String) wallet.get("currency");
            BigDecimal balance = new BigDecimal(wallet.get("availableBalance").toString());

            BigDecimal rate = fetchLiveRate(currency, "USD", token);
            BigDecimal usdValue = balance.multiply(rate);
            totalUsd = totalUsd.add(usdValue);
            walletUsdValues.put(currency, usdValue);

            if (usdValue.compareTo(maxWalletUsd) > 0) {
                maxWalletUsd = usdValue;
                biggestWalletCurrency = currency;
            }
        }

        // Convert total from USD to the requested display currency
        BigDecimal totalDisplay = totalUsd.multiply(usdToDisplayRate).setScale(2, java.math.RoundingMode.HALF_UP);

        // Currency symbol helper
        java.util.Map<String, String> symbols = java.util.Map.of(
            "USD", "$", "EUR", "€", "INR", "₹", "GBP", "£", "BTC", "₿", "ETH", "Ξ"
        );
        String symbol = symbols.getOrDefault(displayCurrency, "");

        StringBuilder sb = new StringBuilder("Your total portfolio is worth approximately ")
                .append(symbol).append(totalDisplay).append(" ").append(displayCurrency)
                .append(".\n\nBreakdown:\n");

        for (Map.Entry<String, BigDecimal> entry : walletUsdValues.entrySet()) {
            BigDecimal percentage = totalUsd.compareTo(BigDecimal.ZERO) == 0 ? BigDecimal.ZERO :
                entry.getValue().divide(totalUsd, 4, java.math.RoundingMode.HALF_UP).multiply(new BigDecimal("100"));
            // Also show the value in display currency
            BigDecimal walletDisplay = entry.getValue().multiply(usdToDisplayRate).setScale(2, java.math.RoundingMode.HALF_UP);
            sb.append("• ").append(entry.getKey()).append(": ")
              .append(percentage.setScale(1, java.math.RoundingMode.HALF_UP)).append("% (")
              .append(symbol).append(walletDisplay).append(" ").append(displayCurrency).append(")\n");
        }
        sb.append("\nYour largest holding is in ").append(biggestWalletCurrency).append(".");

        return ExecutionResult.IntentResult.builder()
                .intentType("PORTFOLIO_SUMMARY").success(true)
                .message(sb.toString())
                .data(wallets)
                .build();
    }

    private ExecutionResult.IntentResult executeMyTrades(ParsedIntent intent, Integer userId, String token) {
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object> res = restTemplate.exchange(tradeServiceUrl + "/api/trades/my", HttpMethod.GET, req, Object.class);
        return ExecutionResult.IntentResult.builder().intentType("MY_TRADES").success(true)
                .message("Here are your active trades:")
                .data(res.getBody()).build();
    }

    private ExecutionResult.IntentResult executeConfirmEscrow(ParsedIntent intent, Integer userId, String token) {
        if (intent.getTradeId() == null) return ExecutionResult.IntentResult.builder().intentType("CONFIRM_ESCROW").success(false).message("Trade ID required").build();
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object> res = restTemplate.postForEntity(tradeServiceUrl + "/api/escrow/" + intent.getTradeId() + "/release", req, Object.class);
        return ExecutionResult.IntentResult.builder().intentType("CONFIRM_ESCROW").success(true)
                .message("Released funds for Escrow Trade #" + intent.getTradeId()).data(res.getBody()).build();
    }

    private ExecutionResult.IntentResult executeDisputeEscrow(ParsedIntent intent, Integer userId, String token) {
        if (intent.getTradeId() == null) return ExecutionResult.IntentResult.builder().intentType("DISPUTE_ESCROW").success(false).message("Trade ID required").build();
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        ResponseEntity<Object> res = restTemplate.postForEntity(tradeServiceUrl + "/api/escrow/" + intent.getTradeId() + "/dispute", req, Object.class);
        return ExecutionResult.IntentResult.builder().intentType("DISPUTE_ESCROW").success(true)
                .message("Raised dispute for Escrow Trade #" + intent.getTradeId()).data(res.getBody()).build();
    }

    private ExecutionResult.IntentResult executeLedgerQuery(ParsedIntent intent, Integer userId, String token) {
        List<Integer> walletIds = fetchAllWalletIds(userId, token);
        if (walletIds.isEmpty()) {
            return ExecutionResult.IntentResult.builder().intentType("LEDGER_QUERY").success(false).message("No wallets found.").build();
        }

        List<Map<String, Object>> entries = fetchAllLedgerEntries(userId, token, 100, walletIds);
        String qt = intent.getQueryType() != null ? intent.getQueryType() : "recent";
        
        String msg = "Here are your ledger stats:";
        if ("biggest_credit".equalsIgnoreCase(qt)) {
            Map<String, Object> biggest = entries.stream()
                .filter(e -> "CREDIT".equals(e.get("entryType")))
                .max((a, b) -> new BigDecimal(a.get("amount").toString()).compareTo(new BigDecimal(b.get("amount").toString())))
                .orElse(null);
            if (biggest != null) msg = "Your biggest credit was " + biggest.get("amount") + " (" + biggest.get("description") + ").";
            else msg = "No credits found in your ledger.";
        } else if ("total_debit".equalsIgnoreCase(qt)) {
            BigDecimal total = entries.stream()
                .filter(e -> "DEBIT".equals(e.get("entryType")))
                .map(e -> new BigDecimal(e.get("amount").toString()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
            msg = "Your total debits amount to " + total + ".";
        } else {
            Map<String, Object> lastTransfer = entries.stream()
                .filter(e -> "DEBIT".equals(e.get("entryType")) && ((String)e.getOrDefault("description", "")).toLowerCase().contains("transfer"))
                .findFirst()
                .orElse(null);
            if (lastTransfer != null) {
                msg = "Your last transfer was " + lastTransfer.get("amount") + " (" + lastTransfer.get("description") + ").";
            } else {
                msg = "No recent transfers found in your ledger.";
            }
        }

        return ExecutionResult.IntentResult.builder().intentType("LEDGER_QUERY").success(true)
                .message(msg)
                .build();
    }

    private ExecutionResult.IntentResult executeListSchedules(ParsedIntent intent, Integer userId, String token) {
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        Integer walletId = intent.getWalletId();
        if (walletId == null) walletId = findFirstWalletId(userId, token);
        if (walletId == null) return ExecutionResult.IntentResult.builder().intentType("LIST_SCHEDULES").success(false).message("No wallet found").build();
        
        ResponseEntity<Object> res = restTemplate.exchange(walletServiceUrl + "/api/wallets/" + walletId + "/scheduled-transfers", HttpMethod.GET, req, Object.class);
        return ExecutionResult.IntentResult.builder().intentType("LIST_SCHEDULES").success(true)
                .message("Here are your scheduled transfers for Wallet #" + walletId + ":")
                .data(res.getBody()).build();
    }

    private ExecutionResult.IntentResult executeCancelSchedule(ParsedIntent intent, Integer userId, String token) {
        if (intent.getScheduleId() == null) return ExecutionResult.IntentResult.builder().intentType("CANCEL_SCHEDULE").success(false).message("Schedule ID required").build();
        Integer walletId = intent.getWalletId();
        if (walletId == null) walletId = findFirstWalletId(userId, token);
        
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        restTemplate.exchange(walletServiceUrl + "/api/wallets/" + walletId + "/scheduled-transfers/" + intent.getScheduleId() + "/cancel", HttpMethod.PATCH, req, Object.class);
        return ExecutionResult.IntentResult.builder().intentType("CANCEL_SCHEDULE").success(true)
                .message("Cancelled scheduled transfer").build();
    }

    private ExecutionResult.IntentResult executeUpdateSchedule(ParsedIntent intent, Integer userId, String token) {
        return ExecutionResult.IntentResult.builder().intentType("UPDATE_SCHEDULE").success(false).message("Updating schedules not natively supported via AI currently. Please cancel and recreate.").build();
    }

    private ExecutionResult.IntentResult executeCalculateConversion(ParsedIntent intent, Integer userId, String token) {
        if (intent.getSellCurrency() == null || intent.getBuyCurrency() == null || intent.getAmount() == null) {
            return ExecutionResult.IntentResult.builder().intentType("CALCULATE_CONVERSION").success(false).message("Missing conversion parameters. Please specify an amount, source currency, and target currency.").build();
        }
        try {
            HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
            ResponseEntity<JsonNode> res = restTemplate.exchange(
                    tradeServiceUrl + "/api/trades/convert/preview?fromCurrency=" + intent.getSellCurrency()
                    + "&toCurrency=" + intent.getBuyCurrency() + "&amount=" + intent.getAmount(),
                    HttpMethod.GET, req, JsonNode.class);
            JsonNode body = res.getBody();

            if (body != null) {
                String fromCurrency = body.has("fromCurrency") ? body.get("fromCurrency").asText() : intent.getSellCurrency();
                String toCurrency   = body.has("toCurrency")   ? body.get("toCurrency").asText()   : intent.getBuyCurrency();
                String rate         = body.has("rate")          ? body.get("rate").asText()          : "N/A";
                String expected     = body.has("expectedAmount") ? body.get("expectedAmount").asText() : "N/A";

                java.util.Map<String, String> syms = java.util.Map.of(
                    "USD", "$", "EUR", "\u20ac", "INR", "\u20b9", "GBP", "\u00a3"
                );
                String fromSym = syms.getOrDefault(fromCurrency, "");
                String toSym   = syms.getOrDefault(toCurrency, "");

                String message = "**" + fromSym + intent.getAmount() + " " + fromCurrency
                        + " = " + toSym + expected + " " + toCurrency + "**"
                        + "\n\nRate: 1 " + fromCurrency + " = " + rate + " " + toCurrency;

                return ExecutionResult.IntentResult.builder()
                        .intentType("CALCULATE_CONVERSION").success(true)
                        .message(message)
                        .build();
            }
        } catch (Exception e) {
            log.warn("CALCULATE_CONVERSION failed: {}", e.getMessage());
        }
        // Fallback: calculate using live rate directly
        BigDecimal rate = fetchLiveRate(intent.getSellCurrency(), intent.getBuyCurrency(), token);
        BigDecimal result = intent.getAmount().multiply(rate).setScale(2, java.math.RoundingMode.HALF_UP);
        java.util.Map<String, String> syms = java.util.Map.of(
            "USD", "$", "EUR", "\u20ac", "INR", "\u20b9", "GBP", "\u00a3"
        );
        String fromSym = syms.getOrDefault(intent.getSellCurrency(), "");
        String toSym   = syms.getOrDefault(intent.getBuyCurrency(), "");
        return ExecutionResult.IntentResult.builder()
                .intentType("CALCULATE_CONVERSION").success(true)
                .message("**" + fromSym + intent.getAmount() + " " + intent.getSellCurrency()
                        + " = " + toSym + result + " " + intent.getBuyCurrency() + "**"
                        + "\n\nRate: 1 " + intent.getSellCurrency() + " = " + rate + " " + intent.getBuyCurrency())
                .build();
    }

    private static final Map<String, String> ROUTE_MAP = Map.ofEntries(
        Map.entry("dashboard", "/"),
        Map.entry("home", "/"),
        Map.entry("wallets", "/wallets"),
        Map.entry("wallet", "/wallets"),
        Map.entry("send", "/send"),
        Map.entry("transfer", "/send"),
        Map.entry("p2p", "/p2p"),
        Map.entry("p2p market", "/p2p"),
        Map.entry("marketplace", "/p2p"),
        Map.entry("market", "/p2p"),
        Map.entry("trades", "/p2p"),
        Map.entry("trade", "/p2p"),
        Map.entry("rates", "/rates"),
        Map.entry("live rates", "/rates"),
        Map.entry("exchange rates", "/rates"),
        Map.entry("ledger", "/ledger"),
        Map.entry("history", "/ledger"),
        Map.entry("scheduled", "/scheduled-transfers"),
        Map.entry("scheduled-transfers", "/scheduled-transfers"),
        Map.entry("scheduled transfers", "/scheduled-transfers"),
        Map.entry("profile", "/profile"),
        Map.entry("settings", "/profile")
    );

    private ExecutionResult.IntentResult executeNavigate(ParsedIntent intent, Integer userId, String token) {
        String raw = intent.getTargetPage() != null ? intent.getTargetPage().trim().toLowerCase() : "";
        String route = ROUTE_MAP.getOrDefault(raw, "/" + raw);
        return ExecutionResult.IntentResult.builder().intentType("NAVIGATE").success(true)
                .message("Navigating to " + intent.getTargetPage())
                .data(Map.of("route", route))
                .build();
    }

    private ExecutionResult.IntentResult executeInitDashboard(ParsedIntent intent, Integer userId, String token) {
        HttpEntity<Void> req = new HttpEntity<>(authHeaders(token));
        try {
            ResponseEntity<Map> res = restTemplate.exchange(tradeServiceUrl + "/api/trades/me/summary", HttpMethod.GET, req, Map.class);
            Map<String, Object> data = res.getBody();
            String msg = "Welcome back! Here is your quick dashboard summary:\n" +
                "- Active Trades: " + (data.get("activeTradesCount") != null ? data.get("activeTradesCount") : 0) + "\n" +
                "- Pending Escrow Trades: " + (data.get("pendingEscrowCount") != null ? data.get("pendingEscrowCount") : 0) + "\n" +
                "- 30-Day Volume (USD): $" + (data.get("thirtyDayVolumeUsd") != null ? data.get("thirtyDayVolumeUsd") : 0);
            
            return ExecutionResult.IntentResult.builder().intentType("INIT_DASHBOARD").success(true)
                    .message(msg)
                    .data(data).build();
        } catch (Exception e) {
            return ExecutionResult.IntentResult.builder().intentType("INIT_DASHBOARD").success(true)
                    .message("Welcome back to your dashboard!").build();
        }
    }

    private HttpHeaders authHeaders(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Authorization", "Bearer " + token);
        return headers;
    }
}
