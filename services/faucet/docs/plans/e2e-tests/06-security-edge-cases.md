# Iteration 06: Security & Edge Cases E2E Tests

## Goal
Test security headers, CORS, edge cases, and error handling.

## Prerequisites
- Iteration 01-05 completed
- Security requirements understood

## Files to Create

### 1. `tests/e2e/security_headers_tests.rs`

#### Required Security Headers
| Test | Header | Expected Value |
|------|--------|----------------|
| `test_x_content_type_options` | X-Content-Type-Options | nosniff |
| `test_x_frame_options` | X-Frame-Options | DENY |
| `test_referrer_policy` | Referrer-Policy | strict-origin-when-cross-origin |
| `test_x_xss_protection` | X-XSS-Protection | 1; mode=block |
| `test_content_security_policy` | Content-Security-Policy | default-src 'none'; frame-ancestors 'none' |
| `test_hsts` | Strict-Transport-Security | max-age=31536000; includeSubDomains |
| `test_permissions_policy` | Permissions-Policy | geolocation=(), camera=(), microphone=() |

#### Headers on All Endpoints
```rust
#[tokio::test]
async fn test_security_headers_on_all_endpoints() {
    let server = TestServer::new().await;
    let endpoints = [
        "/health",
        "/ready",
        "/metrics",
        "/api/v1/testnet/status",
        "/api/v1/testnet/claim", // POST
    ];

    for endpoint in endpoints {
        let resp = server.get(endpoint).await;
        assert_header(&resp, "X-Content-Type-Options", "nosniff");
        assert_header(&resp, "X-Frame-Options", "DENY");
        // ... other headers
    }
}
```

### 2. `tests/e2e/cors_tests.rs`

#### CORS Configuration
| Test | Scenario | Expected |
|------|----------|----------|
| `test_cors_preflight_options` | OPTIONS request | 200 with CORS headers |
| `test_cors_allowed_origin` | Configured origin | Access-Control-Allow-Origin present |
| `test_cors_allowed_methods` | Check methods | GET, POST, OPTIONS |
| `test_cors_allowed_headers` | Check headers | Content-Type, Authorization, Accept |
| `test_cors_max_age` | Check cache | Access-Control-Max-Age = 3600 |
| `test_cors_credentials_not_allowed` | Check credentials | No Allow-Credentials (default) |

### 3. `tests/e2e/edge_cases_tests.rs`

#### Request Size Limits
| Test | Scenario | Expected |
|------|----------|----------|
| `test_request_body_64kb_accepted` | Exactly 64KB body | 200/400 (valid) |
| `test_request_body_over_64kb_rejected` | 65KB body | 413 Payload Too Large |
| `test_request_body_1mb_rejected` | 1MB body | 413 |

#### Invalid Input Handling
| Test | Scenario | Expected |
|------|----------|----------|
| `test_invalid_json_body` | Malformed JSON | 400 |
| `test_missing_required_fields` | Empty body | 400 |
| `test_extra_fields_ignored` | Unknown fields | 200 (ignore) |
| `test_null_values_rejected` | null for required | 400 |
| `test_unicode_in_address` | Unicode chars | 400 |
| `test_control_chars_rejected` | Control chars in input | 400 |

#### Path Traversal & Injection
| Test | Scenario | Expected |
|------|----------|----------|
| `test_path_traversal_network` | network = "../admin" | 404 |
| `test_sql_injection_address` | address with SQL | 400 (invalid format) |
| `test_xss_in_reason` | `<script>` in reason | Escaped in response |
| `test_command_injection_ip` | ip with shell chars | 400 |

#### Concurrent Requests
| Test | Scenario | Expected |
|------|----------|----------|
| `test_concurrent_claims_same_address` | 10 parallel claims | Only 1 succeeds (rate limit) |
| `test_concurrent_claims_idempotency` | Same key parallel | Same response |
| `test_concurrent_admin_ops` | Parallel whitelist ops | No race conditions |

### 4. `tests/e2e/error_handling_tests.rs`

#### Error Response Format
| Test | Scenario | Expected |
|------|----------|----------|
| `test_error_has_message` | Any error | "error" field present |
| `test_error_has_code` | Any error | "code" field present |
| `test_404_format` | Unknown endpoint | Proper JSON error |
| `test_405_format` | Wrong method | Proper JSON error |
| `test_500_no_stack_trace` | Server error | No stack trace in response |
| `test_error_no_sensitive_data` | Any error | No DB/Redis details |

#### Graceful Degradation
| Test | Scenario | Expected |
|------|----------|----------|
| `test_redis_down_fallback` | Redis unavailable | In-memory rate limit |
| `test_kaspa_node_down` | Node unavailable | 503 with message |
| `test_db_down` | Database unavailable | /ready returns 503 |

### 5. `tests/e2e/timeout_tests.rs`

#### Request Timeouts
| Test | Scenario | Expected |
|------|----------|----------|
| `test_slow_kaspa_node_timeout` | Node responds after 30s | Timeout error |
| `test_slow_captcha_timeout` | Turnstile slow | Timeout error |
| `test_status_query_timeout` | Status takes 15s | 504 or 500 |

## Test Scenarios

### Scenario 1: Security Header Verification
```rust
#[tokio::test]
async fn test_all_security_headers_present() {
    let server = TestServer::new().await;

    let resp = server.get("/health").await;

    let expected_headers = [
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "DENY"),
        ("Referrer-Policy", "strict-origin-when-cross-origin"),
        ("X-XSS-Protection", "1; mode=block"),
        ("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"),
        ("Strict-Transport-Security", "max-age=31536000; includeSubDomains"),
        ("Permissions-Policy", "geolocation=(), camera=(), microphone=()"),
    ];

    for (name, expected) in expected_headers {
        let value = resp.headers().get(name)
            .expect(&format!("Missing header: {}", name))
            .to_str().unwrap();
        assert_eq!(value, expected, "Header {} mismatch", name);
    }
}
```

### Scenario 2: Large Payload Rejection
```rust
#[tokio::test]
async fn test_large_payload_rejected() {
    let server = TestServer::new().await;

    // Create 100KB payload
    let large_body = serde_json::json!({
        "address": "kaspatest:q".to_string() + &"a".repeat(100_000),
        "captcha_token": "valid"
    });

    let resp = server.client
        .post(server.url("/api/v1/testnet/claim"))
        .json(&large_body)
        .send()
        .await
        .unwrap();

    assert_eq!(resp.status(), 413);
}
```

### Scenario 3: Concurrent Idempotency
```rust
#[tokio::test]
async fn test_concurrent_idempotent_claims() {
    let server = TestServer::new().await;
    let idempotency_key = "unique-key-123";

    // Send 10 concurrent requests with same key
    let futures: Vec<_> = (0..10).map(|_| {
        server.claim_with_idempotency(
            "testnet",
            &random_address(),
            idempotency_key,
        )
    }).collect();

    let results = futures::future::join_all(futures).await;

    // All should return same claim_id
    let claim_ids: HashSet<_> = results.iter()
        .filter_map(|r| r.as_ref().ok())
        .map(|r| r.claim_id.clone())
        .collect();

    assert_eq!(claim_ids.len(), 1, "All concurrent requests should return same claim");
}
```

### Scenario 4: Error Information Leakage
```rust
#[tokio::test]
async fn test_no_sensitive_info_in_errors() {
    let server = TestServer::new().await;

    // Trigger various errors
    let error_responses = vec![
        server.get("/api/v1/testnet/claim/invalid-addr/history").await,
        server.post_json("/api/v1/testnet/claim", &json!({})).await,
        server.get("/nonexistent").await,
    ];

    for resp in error_responses {
        let body = resp.text().await.unwrap();

        // Should NOT contain
        assert!(!body.contains("postgres"), "Contains DB info");
        assert!(!body.contains("redis"), "Contains Redis info");
        assert!(!body.contains("stack trace"), "Contains stack trace");
        assert!(!body.contains("at src/"), "Contains source paths");
        assert!(!body.to_lowercase().contains("password"), "Contains password");
        assert!(!body.to_lowercase().contains("secret"), "Contains secret");
    }
}
```

## Implementation Steps

1. **Implement security header tests** (2h)
   - All required headers
   - All endpoints coverage

2. **Implement CORS tests** (1h)
   - Preflight handling
   - Header verification

3. **Implement edge case tests** (3h)
   - Size limits
   - Invalid input
   - Injection attempts

4. **Implement error handling tests** (2h)
   - Format verification
   - No info leakage

5. **Implement timeout tests** (2h)
   - Mock slow services
   - Timeout verification

## Success Criteria
- [ ] All 50+ tests pass
- [ ] No security headers missing
- [ ] No sensitive info in errors
- [ ] Timeouts work correctly
- [ ] Concurrent operations safe

## Security Checklist
- [ ] All endpoints return security headers
- [ ] CORS properly configured
- [ ] Request size limited
- [ ] No stack traces in production errors
- [ ] No SQL/Command injection possible
- [ ] Path traversal prevented
- [ ] Concurrent requests handled safely
- [ ] Timeouts prevent resource exhaustion
