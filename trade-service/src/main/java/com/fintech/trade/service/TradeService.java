package com.fintech.trade.service;

import com.fintech.trade.dto.*;
import com.fintech.trade.entity.Trade;
import com.fintech.trade.entity.TradeFill;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;

public interface TradeService {

    Trade createTrade(Integer sellerId, CreateTradeRequest request);

    Trade acceptTrade(Integer buyerId, Integer tradeId);

    TradeFill partialAcceptTrade(Integer buyerId, Integer tradeId, PartialAcceptRequest request);

    Trade updateTrade(Integer userId, Integer tradeId, UpdateTradeRequest request);

    void deleteTrade(Integer userId, Integer tradeId);

    Trade findTrade(Integer tradeId);

    TradeResponse findTradeWithFills(Integer tradeId);

    Page<TradeResponse> getOpenTrades(String sellCurrency, String buyCurrency, String type, Pageable pageable);

    Page<TradeResponse> getAllTrades(Pageable pageable);

    Page<TradeResponse> getUserTrades(Integer userId, Pageable pageable);

    List<TradeFillResponse> getFills(Integer tradeId);

    MarketOracleResponse getOracleRates(String base);

    ConversionPreviewResponse previewConversion(String fromCurrency, String toCurrency, java.math.BigDecimal amount);

    TradeSummaryResponse getTradeSummary(Integer userId);
}
