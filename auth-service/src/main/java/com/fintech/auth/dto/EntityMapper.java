package com.fintech.auth.dto;

import com.fintech.auth.entity.User;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface EntityMapper {

    UserResponse toUserResponse(User user);
}
