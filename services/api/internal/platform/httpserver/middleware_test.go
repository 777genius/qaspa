package httpserver

import (
	"bufio"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"go.uber.org/zap"
)

type hijackableTestWriter struct {
	header http.Header
}

func (w *hijackableTestWriter) Header() http.Header {
	if w.header == nil {
		w.header = make(http.Header)
	}
	return w.header
}

func (*hijackableTestWriter) Write(p []byte) (int, error) { return len(p), nil }
func (*hijackableTestWriter) WriteHeader(int)             {}
func (*hijackableTestWriter) Flush()                      {}
func (*hijackableTestWriter) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	return nil, nil, nil
}

func TestRequestLoggerPreservesHijackerAndFlusher(t *testing.T) {
	var hasHijacker, hasFlusher bool
	handler := RequestLogger(zap.NewNop())(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, hasHijacker = w.(http.Hijacker)
		_, hasFlusher = w.(http.Flusher)
	}))

	handler.ServeHTTP(&hijackableTestWriter{}, httptest.NewRequest(http.MethodGet, "/", nil))

	if !hasHijacker {
		t.Fatal("RequestLogger removed http.Hijacker from the response writer")
	}
	if !hasFlusher {
		t.Fatal("RequestLogger removed http.Flusher from the response writer")
	}
}


func TestRateLimiterStopIsIdempotent(t *testing.T) {
	limiter := NewRateLimiter(1, 1)
	limiter.Stop()
	limiter.Stop()
}


func TestRateLimiterEvictsOldestVisitorFirst(t *testing.T) {
	oldest := time.Unix(1, 0)
	limiter := &RateLimiter{
		visitors: map[string]*visitor{
			"oldest": {limiter: nil, lastSeen: oldest},
			"middle": {limiter: nil, lastSeen: oldest.Add(time.Second)},
			"newest": {limiter: nil, lastSeen: oldest.Add(2 * time.Second)},
		},
		maxSize: 3,
	}

	limiter.mu.Lock()
	limiter.evictOldest(1)
	limiter.mu.Unlock()

	if _, exists := limiter.visitors["oldest"]; exists {
		t.Fatal("oldest visitor was not evicted")
	}
	if len(limiter.visitors) != 2 {
		t.Fatalf("visitor count = %d, want 2", len(limiter.visitors))
	}
	if _, exists := limiter.visitors["middle"]; !exists {
		t.Fatal("middle visitor was unexpectedly evicted")
	}
	if _, exists := limiter.visitors["newest"]; !exists {
		t.Fatal("newest visitor was unexpectedly evicted")
	}
}
