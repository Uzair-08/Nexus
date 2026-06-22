package com.fintech.auth.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.File;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String uploadPath = new File("uploads/avatars").getAbsolutePath();
        registry.addResourceHandler("/api/files/avatars/**")
                .addResourceLocations("file:" + uploadPath + "/");

        String kycPath = new File("uploads/kyc").getAbsolutePath();
        registry.addResourceHandler("/api/files/kyc/**")
                .addResourceLocations("file:" + kycPath + "/");
    }
}
