package com.medicycle.service;

import com.medicycle.dto.request.DeliveryPartnerRegistrationRequest;
import com.medicycle.dto.request.LoginRequest;
import com.medicycle.dto.request.RegisterRequest;
import com.medicycle.dto.response.AuthResponse;
import com.medicycle.entity.RefreshToken;
import com.medicycle.entity.Role;
import com.medicycle.entity.User;
import com.medicycle.entity.VerificationToken;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.entity.PasswordResetToken;
import com.medicycle.repository.PasswordHistoryRepository;
import com.medicycle.repository.PasswordResetTokenRepository;
import com.medicycle.repository.RefreshTokenRepository;
import com.medicycle.repository.RoleRepository;
import com.medicycle.repository.UserRepository;
import com.medicycle.repository.VerificationTokenRepository;
import com.medicycle.security.JwtService;
import com.medicycle.security.PasswordValidator;
import com.medicycle.security.RateLimiterService;
import com.medicycle.security.TwoFactorService;
import com.medicycle.security.UserPrincipal;
import io.github.bucket4j.ConsumptionProbe;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.medicycle.dto.response.EmailCheckResponse;

import javax.naming.directory.Attribute;
import javax.naming.directory.Attributes;
import javax.naming.directory.DirContext;
import javax.naming.directory.InitialDirContext;
import javax.naming.NamingException;
import java.time.LocalDateTime;
import java.util.Hashtable;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final VerificationTokenRepository verificationTokenRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordHistoryRepository passwordHistoryRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final AuditService auditService;
    private final PincodeLookupService pincodeLookupService;
    private final EmailService emailService;
    private final TwoFactorService twoFactorService;
    private final PasswordValidator passwordValidator;
    private final RateLimiterService rateLimiterService;
    private final LoginAttemptService loginAttemptService;

    @Value("${app.testing.role-switch.enabled:false}")
    private boolean roleSwitchTestingEnabled;

    public boolean isRoleSwitchTestingEnabled() {
        return roleSwitchTestingEnabled;
    }

    @Transactional
    public AuthResponse switchTestingRole(RoleType targetRole, Boolean verifiedOverride, UserPrincipal caller) {
        if (!roleSwitchTestingEnabled) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Role-switch testing mode is disabled");
        }
        if (caller == null || caller.getUser() == null) {
            throw new org.springframework.security.access.AccessDeniedException("Authentication required");
        }

        boolean effectiveVerified = switch (targetRole) {
            case DONOR, RECIPIENT, ADMIN -> true;
            case PHARMACY, DOCTOR, DELIVERY_PARTNER -> verifiedOverride == null || verifiedOverride;
        };

        Role role = roleRepository.findByRoleName(targetRole)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found: " + targetRole));

        String stateTag = effectiveVerified ? "verified" : "pending";
        String sandboxEmail = "testing." + targetRole.name().toLowerCase() + "." + stateTag + "@medicycle.local";
        String displayName = "Test " + targetRole.name().replace('_', ' ')
                + (effectiveVerified ? "" : " (Pending)");

        User sandboxUser = userRepository.findByEmailIgnoreCase(sandboxEmail).orElseGet(() -> User.builder()
                .name(displayName)
                .email(sandboxEmail)
                .phone("9000000000")
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                .role(role)
                .address("120 Civic Health Plaza")
                .city("Mumbai")
                .state("Maharashtra")
                .pincode("400001")
                .latitude(19.0760)
                .longitude(72.8777)
                .isVerified(effectiveVerified)
                .failedLoginAttempts(0)
                .build());

        sandboxUser.setRole(role);
        sandboxUser.setVerified(effectiveVerified);
        sandboxUser.setName(displayName);
        sandboxUser = userRepository.save(sandboxUser);

        UserPrincipal principal = new UserPrincipal(sandboxUser);
        String accessToken = jwtService.generateToken(principal, jwtService.getDefaultExpiration());
        String refreshToken = jwtService.generateRefreshToken(principal);

        refreshTokenRepository.revokeAllByUser(sandboxUser, LocalDateTime.now());
        saveRefreshToken(sandboxUser, refreshToken);

        auditService.log(caller.getUser(), "TESTING_ROLE_SWITCH:" + targetRole.name(), "User", sandboxUser.getId());

        return AuthResponse.builder()
                .token(accessToken)
                .refreshToken(refreshToken)
                .userId(sandboxUser.getId())
                .name(sandboxUser.getName())
                .email(sandboxUser.getEmail())
                .role(sandboxUser.getRole().getRoleName())
                .city(sandboxUser.getCity())
                .state(sandboxUser.getState())
                .pincode(sandboxUser.getPincode())
                .latitude(sandboxUser.getLatitude())
                .longitude(sandboxUser.getLongitude())
                .verified(sandboxUser.isVerified())
                .twoFactorRequired(false)
                .build();
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email already registered");
        }

        if (request.getRole() == RoleType.ADMIN) {
            throw new IllegalArgumentException("Cannot register as ADMIN");
        }

        List<String> passwordErrors = passwordValidator.validate(request.getPassword());
        if (!passwordErrors.isEmpty()) {
            throw new IllegalArgumentException(String.join("; ", passwordErrors));
        }

        Role role = roleRepository.findByRoleName(request.getRole())
                .orElseThrow(() -> new ResourceNotFoundException("Role not found: " + request.getRole()));

        String encodedPassword = passwordEncoder.encode(request.getPassword());

        // Auto-verify donors and recipients; pharmacies require admin document
        // verification
        boolean autoVerify = (request.getRole() == RoleType.DONOR || request.getRole() == RoleType.RECIPIENT);

        User user = User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .phone(request.getPhone())
                .password(encodedPassword)
                .role(role)
                .address(request.getAddress())
                .city(request.getCity())
                .state(request.getState())
                .pincode(request.getPincode())
                .isVerified(autoVerify)
                .failedLoginAttempts(0)
                .build();

        user = userRepository.save(user);
        auditService.log(user, "USER_REGISTERED", "User", user.getId());

        savePasswordHistory(user, encodedPassword);

        VerificationToken verificationToken = VerificationToken.builder()
                .token(UUID.randomUUID().toString())
                .user(user)
                .build();
        verificationTokenRepository.save(verificationToken);

        emailService.sendVerificationEmail(user.getEmail(), user.getName(), verificationToken.getToken());

        UserPrincipal principal = new UserPrincipal(user);
        String accessToken = jwtService.generateToken(principal);
        String refreshToken = jwtService.generateRefreshToken(principal);

        saveRefreshToken(user, refreshToken);

        return AuthResponse.builder()
                .token(accessToken)
                .refreshToken(refreshToken)
                .userId(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().getRoleName())
                .city(user.getCity())
                .state(user.getState())
                .pincode(user.getPincode())
                .latitude(user.getLatitude())
                .longitude(user.getLongitude())
                .verified(user.isVerified())
                .twoFactorRequired(false)
                .build();
    }

    @Transactional
    public AuthResponse registerDeliveryPartner(DeliveryPartnerRegistrationRequest request) {
        RegisterRequest securedRequest = new RegisterRequest();
        securedRequest.setName(request.getName());
        securedRequest.setEmail(request.getEmail().trim().toLowerCase());
        securedRequest.setPhone(request.getPhone());
        securedRequest.setPassword(request.getPassword());
        securedRequest.setRole(RoleType.DELIVERY_PARTNER);
        AuthResponse response = register(securedRequest);
        return AuthResponse.builder()
                .token(response.getToken())
                .refreshToken(response.getRefreshToken())
                .userId(response.getUserId())
                .name(response.getName())
                .email(response.getEmail())
                .role(response.getRole())
                .city(response.getCity())
                .state(response.getState())
                .pincode(response.getPincode())
                .latitude(response.getLatitude())
                .longitude(response.getLongitude())
                .verified(false)
                .twoFactorRequired(response.isTwoFactorRequired())
                .build();
    }

    @Transactional
    public AuthResponse login(LoginRequest request, HttpServletRequest httpRequest) {
        String clientIp = getClientIp(httpRequest);

        ConsumptionProbe probe = rateLimiterService.tryConsumeLogin(clientIp);
        if (!probe.isConsumed()) {
            long waitSeconds = probe.getNanosToWaitForRefill() / 1_000_000_000;
            throw new IllegalStateException(
                    "Too many login attempts. Please try again in " + waitSeconds + " seconds.");
        }

        String cleanEmail = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        User user;
        try {
            var authenticated = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(cleanEmail,
                            request.getPassword() != null ? request.getPassword().trim() : ""));
            // The authentication provider has already loaded the user and checked the lock.
            user = ((UserPrincipal) authenticated.getPrincipal()).getUser();
        } catch (LockedException locked) {
            throw new LockedException("Account is locked. Please try again later.");
        } catch (BadCredentialsException invalid) {
            userRepository.findByEmailIgnoreCase(cleanEmail).ifPresent(account -> {
                if (account.getLockedUntil() != null && account.getLockedUntil().isBefore(LocalDateTime.now())) {
                    account.setLockedUntil(null);
                    account.setFailedLoginAttempts(0);
                }
                loginAttemptService.handleFailedLogin(account);
            });
            throw new IllegalArgumentException("Invalid email or password");
        }

        if (user.getLockedUntil() != null || !Integer.valueOf(0).equals(user.getFailedLoginAttempts())) {
            user.setLockedUntil(null);
            user.setFailedLoginAttempts(0);
            userRepository.save(user);
        }
        rateLimiterService.resetLoginBucket(clientIp);

        boolean twoFactorRequired = twoFactorService.isTotpEnabled(user);

        if (twoFactorRequired) {
            String twoFactorToken = UUID.randomUUID().toString();
            auditService.log(user, "2FA_REQUIRED", "User", user.getId());
            return AuthResponse.builder()
                    .userId(user.getId())
                    .name(user.getName())
                    .email(user.getEmail())
                    .role(user.getRole().getRoleName())
                    .city(user.getCity())
                    .state(user.getState())
                    .pincode(user.getPincode())
                    .verified(user.isVerified())
                    .twoFactorRequired(true)
                    .build();
        }

        UserPrincipal principal = new UserPrincipal(user);
        long tokenExpiration = request.isRememberMe() ? 30L * 24 * 60 * 60 * 1000 : jwtService.getDefaultExpiration();
        String accessToken = jwtService.generateToken(principal, tokenExpiration);
        String refreshToken = jwtService.generateRefreshToken(principal);

        refreshTokenRepository.revokeAllByUser(user, LocalDateTime.now());
        saveRefreshToken(user, refreshToken);

        auditService.log(user, "USER_LOGIN", "User", user.getId());

        return AuthResponse.builder()
                .token(accessToken)
                .refreshToken(refreshToken)
                .userId(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().getRoleName())
                .city(user.getCity())
                .state(user.getState())
                .pincode(user.getPincode())
                .latitude(user.getLatitude())
                .longitude(user.getLongitude())
                .verified(user.isVerified())
                .twoFactorRequired(false)
                .build();
    }

    @Transactional
    public AuthResponse verifyTwoFactor(String email, String code) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (!twoFactorService.isTotpEnabled(user)) {
            throw new IllegalArgumentException("2FA is not enabled for this account");
        }

        if (!twoFactorService.verifyCode(user.getTwoFactorSecret(), code)) {
            auditService.log(user, "2FA_FAILED", "User", user.getId());
            throw new IllegalArgumentException("Invalid 2FA code");
        }

        UserPrincipal principal = new UserPrincipal(user);
        String accessToken = jwtService.generateToken(principal);
        String refreshToken = jwtService.generateRefreshToken(principal);

        refreshTokenRepository.revokeAllByUser(user, LocalDateTime.now());
        saveRefreshToken(user, refreshToken);

        auditService.log(user, "2FA_VERIFIED", "User", user.getId());

        return AuthResponse.builder()
                .token(accessToken)
                .refreshToken(refreshToken)
                .userId(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().getRoleName())
                .city(user.getCity())
                .state(user.getState())
                .pincode(user.getPincode())
                .latitude(user.getLatitude())
                .longitude(user.getLongitude())
                .verified(user.isVerified())
                .twoFactorRequired(false)
                .build();
    }

    @Transactional
    public AuthResponse refreshAccessToken(String refreshTokenValue) {
        RefreshToken storedToken = refreshTokenRepository.findByToken(refreshTokenValue)
                .orElseThrow(() -> new IllegalArgumentException("Invalid refresh token"));

        if (!storedToken.isValid()) {
            throw new IllegalArgumentException("Refresh token has been revoked or expired");
        }

        User user = storedToken.getUser();
        UserPrincipal principal = new UserPrincipal(user);

        String username = jwtService.extractUsername(refreshTokenValue);
        if (!username.equals(user.getEmail())) {
            throw new IllegalArgumentException("Refresh token does not match user");
        }

        storedToken.setRevoked(true);
        storedToken.setRevokedAt(LocalDateTime.now());
        refreshTokenRepository.save(storedToken);

        String newAccessToken = jwtService.generateToken(principal);
        String newRefreshToken = jwtService.generateRefreshToken(principal);
        saveRefreshToken(user, newRefreshToken);

        auditService.log(user, "TOKEN_REFRESHED", "User", user.getId());

        return AuthResponse.builder()
                .token(newAccessToken)
                .refreshToken(newRefreshToken)
                .userId(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().getRoleName())
                .city(user.getCity())
                .state(user.getState())
                .pincode(user.getPincode())
                .verified(user.isVerified())
                .twoFactorRequired(false)
                .build();
    }

    @Transactional
    public void logout(String authHeader) {
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            try {
                String username = jwtService.extractUsername(token);
                jwtService.invalidateToken(token);

                userRepository.findByEmail(username).ifPresent(user -> {
                    refreshTokenRepository.revokeAllByUser(user, LocalDateTime.now());
                    auditService.log(user, "USER_LOGOUT", "User", user.getId());
                });
            } catch (Exception e) {
                log.warn("Invalid token during logout: {}", e.getMessage());
            }
        }
    }

    @Transactional
    public void verifyEmail(String tokenValue) {
        VerificationToken verificationToken = verificationTokenRepository.findByToken(tokenValue)
                .orElseThrow(() -> new IllegalArgumentException("Invalid verification token"));

        if (!verificationToken.isValid()) {
            throw new IllegalArgumentException("Verification token has expired or already been used");
        }

        User user = verificationToken.getUser();
        // Staff approval comes from the administrator's review, independently of email confirmation.
        RoleType role = user.getRole().getRoleName();
        if (role == RoleType.DONOR || role == RoleType.RECIPIENT) {
            user.setVerified(true);
            userRepository.save(user);
        }

        verificationToken.setUsedAt(LocalDateTime.now());
        verificationTokenRepository.save(verificationToken);

        auditService.log(user, "EMAIL_VERIFIED", "User", user.getId());
        log.info("Email verified for user: {} ({})", user.getName(), user.getEmail());
    }

    @Transactional
    public void resendVerification(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with email: " + email));

        if (user.isVerified()) {
            throw new IllegalArgumentException("Email is already verified");
        }

        VerificationToken verificationToken = VerificationToken.builder()
                .token(UUID.randomUUID().toString())
                .user(user)
                .build();
        verificationTokenRepository.save(verificationToken);

        emailService.sendVerificationEmail(user.getEmail(), user.getName(), verificationToken.getToken());
    }

    @Transactional
    public boolean forgotPassword(String email) {
        // Check the sender before looking up an account or replacing a working link.
        if (!emailService.isConfigured()) {
            log.warn("Password reset unavailable because Gmail OAuth configuration is incomplete");
            return false;
        }

        User user = userRepository.findByEmailIgnoreCase(email.trim()).orElse(null);
        if (user == null) {
            // Give the same acknowledgement for all addresses when email is configured.
            return true;
        }

        passwordResetTokenRepository.deleteByUser(user);

        PasswordResetToken resetToken = PasswordResetToken.builder()
                .token(UUID.randomUUID().toString())
                .user(user)
                .build();

        passwordResetTokenRepository.save(resetToken);

        emailService.sendPasswordResetEmail(
                user.getEmail(),
                user.getName(),
                resetToken.getToken());

        auditService.log(user, "PASSWORD_RESET_REQUESTED",
                "User", user.getId());

        log.info("Password reset email queued");
        return true;
    }

    @Transactional
    public void resetPassword(String tokenValue, String newPassword) {
        PasswordResetToken resetToken = passwordResetTokenRepository.findByToken(tokenValue)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired reset token"));

        if (!resetToken.isValid()) {
            throw new IllegalArgumentException("Reset token has expired or already been used");
        }

        List<String> passwordErrors = passwordValidator.validate(newPassword);
        if (!passwordErrors.isEmpty()) {
            throw new IllegalArgumentException(String.join("; ", passwordErrors));
        }

        User user = resetToken.getUser();
        String encodedPassword = passwordEncoder.encode(newPassword);
        user.setPassword(encodedPassword);
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        userRepository.save(user);

        savePasswordHistory(user, encodedPassword);

        resetToken.setUsedAt(LocalDateTime.now());
        passwordResetTokenRepository.save(resetToken);

        refreshTokenRepository.revokeAllByUser(user, LocalDateTime.now());

        auditService.log(user, "PASSWORD_RESET_COMPLETED", "User", user.getId());
        log.info("Password reset completed");
    }

    private void savePasswordHistory(User user, String encodedPassword) {
        com.medicycle.entity.PasswordHistory history = com.medicycle.entity.PasswordHistory.builder()
                .user(user)
                .passwordHash(encodedPassword)
                .build();
        passwordHistoryRepository.save(history);
    }

    private void saveRefreshToken(User user, String token) {
        RefreshToken refreshToken = RefreshToken.builder()
                .token(token)
                .user(user)
                .expiresAt(LocalDateTime.now().plusSeconds(jwtService.getRefreshExpiration() / 1000))
                .build();
        refreshTokenRepository.save(refreshToken);
    }

    private String getClientIp(HttpServletRequest request) {
        String xfHeader = request.getHeader("X-Forwarded-For");
        if (xfHeader == null || xfHeader.isBlank()) {
            return request.getRemoteAddr();
        }
        return xfHeader.split(",")[0].trim();
    }

    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "^[a-zA-Z0-9_+&*-]+(?:\\.[a-zA-Z0-9_+&*-]+)*@(?:[a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,7}$");

    @Transactional(readOnly = true)
    public EmailCheckResponse checkEmail(String email) {
        if (email == null || email.isBlank()) {
            return EmailCheckResponse.builder()
                    .email("")
                    .exists(false)
                    .formatValid(false)
                    .domainValid(false)
                    .available(false)
                    .message("Email cannot be empty")
                    .build();
        }

        String normalizedEmail = email.trim().toLowerCase();

        if (!EMAIL_PATTERN.matcher(normalizedEmail).matches()) {
            return EmailCheckResponse.builder()
                    .email(normalizedEmail)
                    .exists(false)
                    .formatValid(false)
                    .domainValid(false)
                    .available(false)
                    .message("Invalid email format")
                    .build();
        }

        // Check if already registered in the database
        boolean exists = userRepository.existsByEmail(normalizedEmail);
        if (exists) {
            return EmailCheckResponse.builder()
                    .email(normalizedEmail)
                    .exists(true)
                    .formatValid(true)
                    .domainValid(true)
                    .available(false)
                    .message("This email is already registered")
                    .build();
        }

        // Real-time DNS check for active mail exchanger (MX) or host (A)
        String domain = normalizedEmail.substring(normalizedEmail.indexOf('@') + 1);
        boolean domainValid = checkDomainMailServer(domain);

        if (!domainValid) {
            return EmailCheckResponse.builder()
                    .email(normalizedEmail)
                    .exists(false)
                    .formatValid(true)
                    .domainValid(false)
                    .available(false)
                    .message("Domain '" + domain + "' does not exist or has no active mail server")
                    .build();
        }

        return EmailCheckResponse.builder()
                .email(normalizedEmail)
                .exists(false)
                .formatValid(true)
                .domainValid(true)
                .available(true)
                .message("Email is available")
                .build();
    }

    private boolean checkDomainMailServer(String domain) {
        try {
            Hashtable<String, String> env = new Hashtable<>();
            env.put("java.naming.factory.initial", "com.sun.jndi.dns.DnsContextFactory");
            env.put("com.sun.jndi.dns.timeout.initial", "1500");
            env.put("com.sun.jndi.dns.timeout.retries", "1");
            DirContext ictx = new InitialDirContext(env);
            Attributes attrs = ictx.getAttributes(domain, new String[] { "MX" });
            Attribute attr = attrs.get("MX");
            if (attr != null && attr.size() > 0) {
                return true;
            }
            // Fallback: check if domain has an A record (some domains handle mail without
            // explicit MX)
            Attributes aAttrs = ictx.getAttributes(domain, new String[] { "A" });
            return aAttrs != null && aAttrs.get("A") != null;
        } catch (NamingException e) {
            // DNS resolution failed -> domain does not exist
            return false;
        } catch (Exception e) {
            // Network issue or timeout: fallback to true to prevent blocking valid user
            // signup
            return true;
        }
    }
}
