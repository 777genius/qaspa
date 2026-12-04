package httpserver

import (
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"go.uber.org/zap"
	"golang.org/x/time/rate"
)

// RequestLogger logs HTTP requests
func RequestLogger(logger *zap.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()

			// Wrap response writer to capture status code
			wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

			next.ServeHTTP(wrapped, r)

			logger.Info("HTTP request",
				zap.String("method", r.Method),
				zap.String("path", r.URL.Path),
				zap.Int("status", wrapped.statusCode),
				zap.Duration("duration", time.Since(start)),
				zap.String("remote_ip", getIP(r)),
			)
		})
	}
}

type responseWriter struct {
	http.ResponseWriter
	statusCode int
}

func (rw *responseWriter) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

// SecurityHeaders adds security headers to responses
func SecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-XSS-Protection", "1; mode=block")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'self'")

		next.ServeHTTP(w, r)
	})
}

// RateLimiter implements per-IP rate limiting
type RateLimiter struct {
	visitors map[string]*visitor
	mu       sync.RWMutex
	r        rate.Limit
	b        int
	stopCh   chan struct{}
	maxSize  int
}

type visitor struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

const defaultMaxVisitors = 10000

func NewRateLimiter(rps int, burst int) *RateLimiter {
	rl := &RateLimiter{
		visitors: make(map[string]*visitor),
		r:        rate.Limit(rps),
		b:        burst,
		stopCh:   make(chan struct{}),
		maxSize:  defaultMaxVisitors,
	}

	// Start cleanup goroutine
	go rl.cleanup()

	return rl
}

// Stop stops the cleanup goroutine
func (rl *RateLimiter) Stop() {
	close(rl.stopCh)
}

func (rl *RateLimiter) getVisitor(ip string) *rate.Limiter {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	v, exists := rl.visitors[ip]
	if !exists {
		// Check if we've reached max size to prevent unbounded growth
		if len(rl.visitors) >= rl.maxSize {
			// Evict batch of oldest entries (10% of max) to prevent frequent eviction
			evictCount := rl.maxSize / 10
			if evictCount < 1 {
				evictCount = 1
			}
			rl.evictOldest(evictCount)
		}
		limiter := rate.NewLimiter(rl.r, rl.b)
		rl.visitors[ip] = &visitor{limiter, time.Now()}
		return limiter
	}

	// Update lastSeen directly in the map to avoid updating a copy
	rl.visitors[ip].lastSeen = time.Now()
	return v.limiter
}

// evictOldest removes the n oldest visitors. Caller must hold the write lock.
func (rl *RateLimiter) evictOldest(n int) {
	type ipTime struct {
		ip   string
		time time.Time
	}
	candidates := make([]ipTime, 0, len(rl.visitors))
	for ip, vis := range rl.visitors {
		candidates = append(candidates, ipTime{ip, vis.lastSeen})
	}
	// Simple selection: find n oldest
	for i := 0; i < n && i < len(candidates); i++ {
		minIdx := i
		for j := i + 1; j < len(candidates); j++ {
			if candidates[j].time.Before(candidates[minIdx].time) {
				minIdx = j
			}
		}
		candidates[i], candidates[minIdx] = candidates[minIdx], candidates[i]
		delete(rl.visitors, candidates[i].ip)
	}
}

func (rl *RateLimiter) cleanup() {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()

	for {
		select {
		case <-rl.stopCh:
			return
		case <-ticker.C:
			rl.mu.Lock()
			for ip, v := range rl.visitors {
				if time.Since(v.lastSeen) > 3*time.Minute {
					delete(rl.visitors, ip)
				}
			}
			rl.mu.Unlock()
		}
	}
}

func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := getIP(r)
		limiter := rl.getVisitor(ip)

		// Add rate limit headers
		w.Header().Set("X-RateLimit-Limit", fmt.Sprintf("%d", int(rl.r)))

		if !limiter.Allow() {
			// Add Retry-After header (1 second since we use per-second rate)
			w.Header().Set("Retry-After", "1")
			w.Header().Set("X-RateLimit-Remaining", "0")
			TooManyRequests(w)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// TrustProxy controls whether to trust X-Forwarded-For and X-Real-IP headers.
// WARNING: Only set to true if the application is behind a trusted reverse proxy.
// If false (default), only RemoteAddr is used for rate limiting to prevent spoofing.
var TrustProxy = false

func getIP(r *http.Request) string {
	// Only trust proxy headers if explicitly configured
	// This prevents rate limit bypass via header spoofing
	if TrustProxy {
		// Check X-Forwarded-For first (for reverse proxy)
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			ips := strings.Split(xff, ",")
			if len(ips) > 0 {
				if ip := strings.TrimSpace(ips[0]); ip != "" {
					return ip
				}
			}
		}

		// Check X-Real-IP
		if xri := r.Header.Get("X-Real-IP"); xri != "" {
			return xri
		}
	}

	// Use RemoteAddr (secure default)
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		// RemoteAddr may not contain a port (e.g., Unix sockets)
		return r.RemoteAddr
	}
	return ip
}
