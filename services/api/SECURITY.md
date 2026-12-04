# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.x     | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability, please report it responsibly:

1. **Do NOT** create a public GitHub issue
2. Email security details to: [security@qaspa.org]
3. Include:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact
   - Any suggested fixes

We will acknowledge receipt within 48 hours and provide updates on our progress.

## Security Measures

### Rate Limiting
- Per-IP rate limiting (configurable RPS)
- Burst allowance for legitimate traffic spikes
- Automatic cleanup of stale visitor entries

### Input Validation
- All inputs validated before processing
- Hash format: 64 hex characters
- Address format: regex validation
- View tag: 0-255 range check
- Pagination: limit 1-1000, positive offset

### SQL Injection Prevention
- All queries use prepared statements via pgx
- No string concatenation for SQL queries
- sqlc for type-safe query generation

### Security Headers
- X-Frame-Options: DENY
- X-Content-Type-Options: nosniff
- X-XSS-Protection: 1; mode=block
- Content-Security-Policy: default-src 'self'
- Referrer-Policy: strict-origin-when-cross-origin

### Privacy Protection
- Stealth address balance queries are rejected
- Privacy notices displayed for stealth outputs
- No logging of sensitive data (addresses truncated)
- No IP address retention beyond rate limiting

### Docker Security
- Non-root user in container
- Minimal base image (Alpine)
- No shell access in production image
- Read-only filesystem recommended

## Configuration

### Environment Variables

```bash
# CORS (production - restrict to your domain)
CORS_ALLOWED_ORIGINS=https://explorer.qaspa.org

# Rate limiting
RATE_LIMIT_RPS=50
RATE_LIMIT_BURST=100

# Logging (don't use debug in production)
LOG_LEVEL=info
```

## Incident Response

### Suspicious Activity Detected

1. **Immediate (0-5 min)**: Enable stricter rate limits
2. **5-15 min**: Analyze logs for attack patterns
3. **15-60 min**: If DDoS, enable CDN protection mode
4. **1+ hour**: Consider IP range blocking if necessary

### Vulnerability Discovered

1. **Do NOT** disclose publicly until fixed
2. Develop and test fix
3. Deploy to production
4. Check logs for prior exploitation
5. Write post-mortem
6. Notify affected users if any data exposure

## Compliance

### Data Collection
- No personal data collected
- No user accounts or registration
- No tracking or analytics (by default)
- Blockchain data is inherently public

### Stealth Address Privacy
- Balance queries rejected for stealth addresses
- No attempt to deanonymize stealth outputs
- Educational notices about privacy features
