package com.fintech.ai.service;

import com.fintech.ai.dto.IntentResponse;
import com.fintech.ai.dto.ExecutionResult;
import com.fintech.ai.dto.ParsedIntent;

import java.util.List;
import java.util.Map;

public interface AiService {

    IntentResponse parseCommand(String message, List<Map<String, String>> history, Integer userId, String token);

    ExecutionResult executeIntents(List<ParsedIntent> intents, Integer userId, String token);
}
