package com.fintech.ledger.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PortfolioPointResponse {
    private String date;      // for 7D, 30D (e.g., "Jun 8")
    private String time;      // for 15M, 30M, 1H (e.g., "10:15")
    private Long fullDate;    // timestamp ms
    private BigDecimal value; // mapped to value for recharts
}
