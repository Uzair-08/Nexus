package com.fintech.trade.dto;

import com.fintech.trade.entity.Trade;
import com.fintech.trade.entity.TradeFill;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface EntityMapper {

    @Mapping(target = "fills", ignore = true)
    @Mapping(target = "tradeType", source = "type")
    TradeResponse toTradeResponse(Trade trade);

    TradeFillResponse toTradeFillResponse(TradeFill fill);
}

