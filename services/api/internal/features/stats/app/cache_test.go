package app

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestStatsCache_GetSet(t *testing.T) {
	cache := NewStatsCache(5*time.Minute, 100)

	// Set a value
	cache.Set("key1", "value1")

	// Get the value
	val, ok := cache.Get("key1")
	require.True(t, ok)
	assert.Equal(t, "value1", val)
}

func TestStatsCache_GetNonExistent(t *testing.T) {
	cache := NewStatsCache(5*time.Minute, 100)

	val, ok := cache.Get("nonexistent")
	assert.False(t, ok)
	assert.Nil(t, val)
}

func TestStatsCache_ExpiredKeyIsDeleted(t *testing.T) {
	// Very short TTL for testing
	cache := NewStatsCache(10*time.Millisecond, 100)

	cache.Set("key1", "value1")

	// Verify it exists
	val, ok := cache.Get("key1")
	require.True(t, ok)
	assert.Equal(t, "value1", val)

	// Wait for expiration
	time.Sleep(20 * time.Millisecond)

	// Get should return false and delete the expired key
	val, ok = cache.Get("key1")
	assert.False(t, ok)
	assert.Nil(t, val)

	// Verify the key is actually deleted (not just returned as not found)
	// by checking internal state
	cache.mu.Lock()
	_, exists := cache.items["key1"]
	cache.mu.Unlock()
	assert.False(t, exists, "Expired key should be deleted from cache")
}

func TestStatsCache_MaxSizeEnforcement(t *testing.T) {
	// Cache with maxSize of 3
	cache := NewStatsCache(5*time.Minute, 3)

	// Add 3 items
	cache.Set("key1", "value1")
	cache.Set("key2", "value2")
	cache.Set("key3", "value3")

	// All 3 should exist
	_, ok1 := cache.Get("key1")
	_, ok2 := cache.Get("key2")
	_, ok3 := cache.Get("key3")
	assert.True(t, ok1)
	assert.True(t, ok2)
	assert.True(t, ok3)

	// Add 4th item - should evict the oldest
	cache.Set("key4", "value4")

	// Check that we have exactly 3 items
	cache.mu.Lock()
	count := len(cache.items)
	cache.mu.Unlock()
	assert.Equal(t, 3, count, "Cache should not exceed maxSize")

	// The newest item should exist
	val, ok := cache.Get("key4")
	assert.True(t, ok)
	assert.Equal(t, "value4", val)
}

func TestStatsCache_ExpiredItemsRemovedOnSet(t *testing.T) {
	// Cache with short TTL and maxSize of 3
	cache := NewStatsCache(10*time.Millisecond, 3)

	// Add 3 items
	cache.Set("key1", "value1")
	cache.Set("key2", "value2")
	cache.Set("key3", "value3")

	// Wait for expiration
	time.Sleep(20 * time.Millisecond)

	// Add new item - should remove expired items first
	cache.Set("key4", "value4")

	// Only key4 should exist (others expired and were removed)
	cache.mu.Lock()
	count := len(cache.items)
	cache.mu.Unlock()
	assert.Equal(t, 1, count, "Expired items should be removed when adding new item")

	val, ok := cache.Get("key4")
	assert.True(t, ok)
	assert.Equal(t, "value4", val)
}

func TestStatsCache_CacheKey(t *testing.T) {
	key := CacheKey("prefix", "2024-01-01", "2024-01-31")
	assert.Equal(t, "prefix:2024-01-01:2024-01-31", key)
}

func TestStatsCache_ConcurrentAccess(t *testing.T) {
	cache := NewStatsCache(5*time.Minute, 100)
	done := make(chan bool)

	// Multiple goroutines writing
	for i := 0; i < 10; i++ {
		go func(id int) {
			for j := 0; j < 100; j++ {
				cache.Set("key", id*100+j)
			}
			done <- true
		}(i)
	}

	// Multiple goroutines reading
	for i := 0; i < 10; i++ {
		go func() {
			for j := 0; j < 100; j++ {
				cache.Get("key")
			}
			done <- true
		}()
	}

	// Wait for all goroutines
	for i := 0; i < 20; i++ {
		<-done
	}

	// Should not panic or deadlock
}
