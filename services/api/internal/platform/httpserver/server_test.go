package httpserver

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/qaspa-org/qaspa/services/api/internal/platform/config"
	"go.uber.org/zap"
)

func newRateLimitTestServer(t *testing.T, trustedProxyCIDRs []string) *Server {
	t.Helper()

	cfg := &config.Config{
		Server: config.ServerConfig{TrustedProxyCIDRs: trustedProxyCIDRs},
		CORS:   config.CORSConfig{AllowedOrigins: []string{"https://explorer.example"}},
		RateLimit: config.RateLimitConfig{
			Enabled: true,
			RPS:     0,
			Burst:   1,
		},
	}
	server, err := NewServer(cfg, zap.NewNop())
	if err != nil {
		t.Fatalf("NewServer() error = %v", err)
	}
	server.Router().Get("/rate-limit-test", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	t.Cleanup(func() {
		if err := server.Shutdown(context.Background()); err != nil {
			t.Errorf("shutdown rate-limit test server: %v", err)
		}
	})
	return server
}

func TestRateLimiterDoesNotTrustForwardedHeadersWithoutTrustedProxy(t *testing.T) {
	server := newRateLimitTestServer(t, nil)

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

func TestRateLimiterWalksForwardedChainFromTrustedProxy(t *testing.T) {
	server := newRateLimitTestServer(t, []string{"10.0.0.0/8"})

	for i, forwardedFor := range []string{
		"203.0.113.25, 10.0.0.10",
		"198.51.100.10, 203.0.113.25, 10.0.0.10",
	} {
		req := httptest.NewRequest(http.MethodGet, "/rate-limit-test", nil)
		req.RemoteAddr = "10.0.0.5:43210"
		req.Header.Set("X-Forwarded-For", forwardedFor)

		recorder := httptest.NewRecorder()
		server.Router().ServeHTTP(recorder, req)

		want := http.StatusNoContent
		if i == 1 {
			want = http.StatusTooManyRequests
		}
		if recorder.Code != want {
			t.Fatalf("request %d with X-Forwarded-For %q: got status %d, want %d", i+1, forwardedFor, recorder.Code, want)
		}
	}
}

func TestRateLimiterIgnoresForwardedChainFromUntrustedDirectPeer(t *testing.T) {
	server := newRateLimitTestServer(t, []string{"10.0.0.0/8"})

	// A public client must not be able to claim a trusted proxy hop in XFF.
	// The direct TCP peer is outside the trusted CIDRs, so XFF must be ignored.
	for i, forwardedFor := range []string{
		"198.51.100.10, 10.0.0.7",
		"198.51.100.11, 10.0.0.8",
	} {
		req := httptest.NewRequest(http.MethodGet, "/rate-limit-test", nil)
		req.RemoteAddr = "203.0.113.25:43210"
		req.Header.Set("X-Forwarded-For", forwardedFor)

		recorder := httptest.NewRecorder()
		server.Router().ServeHTTP(recorder, req)

		want := http.StatusNoContent
		if i == 1 {
			want = http.StatusTooManyRequests
		}
		if recorder.Code != want {
			t.Fatalf("request %d from untrusted peer with X-Forwarded-For %q: got status %d, want %d", i+1, forwardedFor, recorder.Code, want)
		}
	}
}

func TestNewServerRejectsInvalidTrustedProxyCIDR(t *testing.T) {
	cfg := &config.Config{
		Server: config.ServerConfig{TrustedProxyCIDRs: []string{"not-a-cidr"}},
		CORS:   config.CORSConfig{AllowedOrigins: []string{"https://explorer.example"}},
	}

	if _, err := NewServer(cfg, zap.NewNop()); err == nil {
		t.Fatal("NewServer() accepted an invalid trusted proxy CIDR")
	}
}
