package app

import (
	"sync"
	"time"
)

// StatsCache provides in-memory caching for statistics.
type StatsCache struct {
	mu      sync.RWMutex
	items   map[string]*cacheItem
	ttl     time.Duration
	maxSize int
}

type cacheItem struct {
	value     interface{}
	expiresAt time.Time
}

// NewStatsCache creates a new StatsCache.
func NewStatsCache(ttl time.Duration, maxSize int) *StatsCache {
	return &StatsCache{
		items:   make(map[string]*cacheItem),
		ttl:     ttl,
		maxSize: maxSize,
	}
}

// Get retrieves a value from cache.
// If the key exists but is expired, it will be deleted.
func (c *StatsCache) Get(key string) (interface{}, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()

	item, exists := c.items[key]
	if !exists {
		return nil, false
	}
	if time.Now().After(item.expiresAt) {
		// Delete expired key to prevent memory leak
		delete(c.items, key)
		return nil, false
	}
	return item.value, true
}

// Set stores a value in cache.
// Enforces maxSize by removing expired and oldest items if necessary.
func (c *StatsCache) Set(key string, value interface{}) {
	c.mu.Lock()
	defer c.mu.Unlock()

	// Cleanup if we're at capacity
	if len(c.items) >= c.maxSize {
		now := time.Now()

		// First pass: remove expired items
		for k, v := range c.items {
			if now.After(v.expiresAt) {
				delete(c.items, k)
			}
		}

		// If still at capacity, remove the oldest item
		if len(c.items) >= c.maxSize {
			var oldestKey string
			var oldestTime time.Time
			for k, v := range c.items {
				if oldestKey == "" || v.expiresAt.Before(oldestTime) {
					oldestKey = k
					oldestTime = v.expiresAt
				}
			}
			if oldestKey != "" {
				delete(c.items, oldestKey)
			}
		}
	}

	c.items[key] = &cacheItem{
		value:     value,
		expiresAt: time.Now().Add(c.ttl),
	}
}

// CacheKey generates a cache key.
func CacheKey(prefix, from, to string) string {
	return prefix + ":" + from + ":" + to
}
