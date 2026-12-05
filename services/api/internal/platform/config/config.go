package config

import (
	"fmt"
	"net/netip"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	NetworkName string
	Database  DatabaseConfig
	Server    ServerConfig
	WebSocket WebSocketConfig
	CORS      CORSConfig
	RateLimit RateLimitConfig
	Features  FeaturesConfig
	Kaspad    KaspadConfig
	LogLevel  string
}

type KaspadConfig struct {
	RPCAddress string
	Enabled    bool
}

type WebSocketConfig struct {
	Enabled bool
	Path    string
}

type DatabaseConfig struct {
	URL string
}

type ServerConfig struct {
	Host              string
	Port              int
	TrustedProxyCIDRs []string
}

type CORSConfig struct {
	AllowedOrigins []string
}

type RateLimitConfig struct {
	Enabled bool
	RPS     int
	Burst   int
}

type FeaturesConfig struct {
	EnableStealth bool
}

func (c *Config) Validate() error {
	for i, cidr := range c.Server.TrustedProxyCIDRs {
		if _, err := netip.ParsePrefix(cidr); err != nil {
			return fmt.Errorf("invalid TRUSTED_PROXY_CIDRS entry %d (%q): %w", i+1, cidr, err)
		}
	}
	return nil
}

func Load() *Config {
	return &Config{
		NetworkName: getEnv("NETWORK_NAME", "qaspa-mainnet"),
		Database: DatabaseConfig{
			// DATABASE_URL must be set in environment - no default credentials
			URL: getEnv("DATABASE_URL", ""),
		},
		Server: ServerConfig{
			Host:              getEnv("HOST", "0.0.0.0"),
			Port:              getEnvInt("PORT", 8080),
			TrustedProxyCIDRs: getEnvSlice("TRUSTED_PROXY_CIDRS", nil),
		},
		WebSocket: WebSocketConfig{
			Enabled: getEnvBool("WEBSOCKET_ENABLED", true),
			Path:    getEnv("WEBSOCKET_PATH", "/ws/socket.io"),
		},
		CORS: CORSConfig{
			AllowedOrigins: getEnvSlice("CORS_ALLOWED_ORIGINS", []string{"*"}),
		},
		RateLimit: RateLimitConfig{
			Enabled: getEnvBool("RATE_LIMIT_ENABLED", true),
			RPS:     getEnvInt("RATE_LIMIT_RPS", 100),
			Burst:   getEnvInt("RATE_LIMIT_BURST", 200),
		},
		Features: FeaturesConfig{
			EnableStealth: getEnvBool("ENABLE_STEALTH", true),
		},
		Kaspad: KaspadConfig{
			RPCAddress: getEnv("KASPAD_RPC_ADDRESS", "localhost:16110"),
			Enabled:    getEnvBool("KASPAD_ENABLED", false),
		},
		LogLevel: getEnv("LOG_LEVEL", "info"),
	}
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if i, err := strconv.Atoi(value); err == nil {
			return i
		}
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		return strings.ToLower(value) == "true" || value == "1"
	}
	return defaultValue
}

func getEnvSlice(key string, defaultValue []string) []string {
	if value := os.Getenv(key); value != "" {
		parts := strings.Split(value, ",")
		result := make([]string, 0, len(parts))
		for _, p := range parts {
			if trimmed := strings.TrimSpace(p); trimmed != "" {
				result = append(result, trimmed)
			}
		}
		if len(result) > 0 {
			return result
		}
	}
	return defaultValue
}
