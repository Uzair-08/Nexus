package com.fintech.wallet.dto;

import com.fintech.wallet.entity.Wallet;
import org.mapstruct.Mapper;

@Mapper
public interface EntityMapper {

    WalletResponse toWalletResponse(Wallet wallet);

    ScheduledTransferResponse toScheduledTransferResponse(com.fintech.wallet.entity.ScheduledTransfer transfer);
}
