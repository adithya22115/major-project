package com.medicycle.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;
    private final JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint;
    private final CustomUserDetailsService userDetailsService;

    public SecurityConfig(
            JwtAuthFilter jwtAuthFilter,
            JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint,
            CustomUserDetailsService userDetailsService) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.jwtAuthenticationEntryPoint = jwtAuthenticationEntryPoint;
        this.userDetailsService = userDetailsService;
    }

    @Value("${app.cors.allowed-origins:http://localhost:*}")
    private String allowedOrigins;

    @Value("${app.security.h2-console-enabled:false}")
    private boolean h2ConsoleEnabled;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex.authenticationEntryPoint(jwtAuthenticationEntryPoint))
                .headers(headers -> headers
                        .frameOptions(frame -> frame.sameOrigin())
                        .contentSecurityPolicy(csp -> csp.policyDirectives(
                                "default-src 'self'; script-src 'self' https://maps.googleapis.com https://maps.gstatic.com; " +
                                "style-src 'self' 'unsafe-inline'; img-src 'self' data: https://maps.googleapis.com https://maps.gstatic.com; " +
                                "font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://maps.googleapis.com https://maps.gstatic.com"
                        ))
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31536000))
                )
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers("/").permitAll()
                            .requestMatchers("/uploads/verification-docs-{ownerId}/{filename}").access((currentUser, context) -> {
                                var authentication = currentUser.get();
                                boolean allowed = authentication.getPrincipal() instanceof UserPrincipal principal
                                        && (principal.getId().toString().equals(context.getVariables().get("ownerId"))
                                        || principal.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN")));
                                return new AuthorizationDecision(allowed);
                            })
                            .requestMatchers("/uploads/verification-docs/**").hasRole("ADMIN")
                            .requestMatchers("/uploads/**", "/api/files/**").authenticated()
                            .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/register/delivery-partner",
                                    "/api/auth/login", "/api/auth/verify-2fa", "/api/auth/refresh",
                                    "/api/auth/resend-verification", "/api/auth/forgot-password",
                                    "/api/auth/reset-password").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/auth/verify", "/api/auth/check-email",
                                    "/api/auth/testing/status").permitAll()
                            .requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/api-docs/**", "/v3/api-docs/**").hasRole("ADMIN")
                            .requestMatchers(HttpMethod.GET, "/api/medicines/**").authenticated()
                            .requestMatchers(HttpMethod.POST, "/api/medicines/analyze-image").hasAnyRole("DONOR", "ADMIN")
                            .requestMatchers(HttpMethod.POST, "/api/medicines/**").hasAnyRole("ADMIN")
                            .requestMatchers(HttpMethod.PUT, "/api/medicines/**").hasAnyRole("ADMIN")
                            .requestMatchers(HttpMethod.DELETE, "/api/medicines/**").hasAnyRole("ADMIN")
                            .requestMatchers(HttpMethod.POST, "/api/donations/*/qr", "/api/donations/scan").hasAnyRole("PHARMACY", "ADMIN")
                            .requestMatchers(HttpMethod.POST, "/api/donations").hasAnyRole("DONOR", "ADMIN")
                            .requestMatchers(HttpMethod.GET, "/api/donations/**").authenticated()
                            .requestMatchers(HttpMethod.PUT, "/api/verification/**").hasAnyRole("PHARMACY", "ADMIN")
                            .requestMatchers(HttpMethod.GET, "/api/inventory/**").hasAnyRole("PHARMACY", "ADMIN")
                            .requestMatchers(HttpMethod.PATCH, "/api/inventory/**").hasRole("PHARMACY")
                            .requestMatchers(HttpMethod.POST, "/api/requests/**").hasAnyRole("RECIPIENT", "ADMIN")
                            .requestMatchers(HttpMethod.GET, "/api/requests/**").authenticated()
                            .requestMatchers(HttpMethod.PUT, "/api/requests/**").hasAnyRole("PHARMACY", "ADMIN")
                            .requestMatchers(HttpMethod.POST, "/api/pharmacy-verification").hasRole("PHARMACY")
                            .requestMatchers(HttpMethod.GET, "/api/pharmacy-verification/me").hasRole("PHARMACY")
                            .requestMatchers("/api/pharmacy-verification/admin/**").hasRole("ADMIN")
                            .requestMatchers(HttpMethod.POST, "/api/doctor-verification").hasRole("DOCTOR")
                            .requestMatchers(HttpMethod.GET, "/api/doctor-verification/me").hasRole("DOCTOR")
                            .requestMatchers("/api/doctor-verification/admin/**").hasRole("ADMIN")
                            .requestMatchers("/api/notifications/**").authenticated()
                            .requestMatchers("/api/admin/**").hasRole("ADMIN")
                            .requestMatchers(HttpMethod.GET, "/api/users/pincode/**").permitAll()
                            .requestMatchers("/api/users/profile/**").authenticated()
                            .requestMatchers("/api/users/2fa/**").authenticated()
                            .requestMatchers("/api/users/location").authenticated()
                            .requestMatchers("/api/health-assistant/**").permitAll()
                            .requestMatchers("/api/work-assistant/**").authenticated()
                            .requestMatchers(HttpMethod.POST, "/api/doctor-appointments").authenticated()
                            .requestMatchers(HttpMethod.GET, "/api/doctor-appointments").authenticated()
                            .requestMatchers(HttpMethod.PUT, "/api/doctor-appointments/**").hasAnyRole("DOCTOR", "ADMIN");
                    if (h2ConsoleEnabled) {
                        auth.requestMatchers("/h2-console/**").permitAll();
                    }
                    auth.anyRequest().authenticated();
                })
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(List.of(allowedOrigins.split(",")));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder());
        return provider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
