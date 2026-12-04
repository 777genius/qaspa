package httpserver

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"go.uber.org/zap"

	"github.com/qaspa-org/qaspa/services/api/internal/platform/config"
)

func TestRateLimiterDoesNotTrustForwardedHeadersByDefault(t *testing.T) {
	previousTrustProxy := TrustProxy
	TrustProxy = false
	defer func() { TrustProxy = previousTrustProxy }()

	cfg := &config.Config{
		CORS: config.CORSConfig{AllowedOrigins: []string{"https://explorer.example"}},
		RateLimit: config.RateLimitConfig{
			Enabled: true,
			RPS:     0,
			Burst:   1,
		},
	}
	server := NewServer(cfg, zap.NewNop())
	defer server.Shutdown(context.Background())

	server.Router().Get("/rate-limit-test", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})

	for i, spoofedIP := range []string{"198.51.100.10", "198.51.100.11"} {
		req := httptest.NewRequest(http.MethodGet, "/rate-limit-test", nil)
		req.RemoteAddr = "203.0.113.25:43210"
		req.Header.Set("X-Forwarded-For", spoofedIP)
		req.Header.Set("X-Real-IP", spoofedIP)

		recorder := httptest.NewRecorder()
		server.Router().ServeHTTP(recorder, req)

		want := http.StatusNoContent
		if i == 1 {
			want = http.StatusTooManyRequests
		}
		if recorder.Code != want {
			t.Fatalf("request %d with spoofed IP %q: got status %d, want %d", i+1, spoofedIP, recorder.Code, want)
		}
	}
}
