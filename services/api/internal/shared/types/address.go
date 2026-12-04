package types

import (
	"fmt"
	"regexp"
	"strings"
)

// Address prefixes for Qaspa
const (
	PrefixMainnet        = "kaspa"
	PrefixTestnet        = "kaspatest"
	PrefixSimnet         = "kaspasim"
	PrefixDevnet         = "kaspadev"
	PrefixStealthMainnet = "qs"
	PrefixStealthTestnet = "qstest"

	// Qaspa aliases (accepted as input, displayed in UI)
	PrefixQaspaMainnet = "qaspa"
	PrefixQaspaTestnet = "qaspatest"
	PrefixQaspaSimnet  = "qaspasim"
	PrefixQaspaDevnet  = "qaspadev"
)

// Bech32 charset for validation
var bech32Charset = regexp.MustCompile(`^[qpzry9x8gf2tvdw0s3jn54khce6mua7l]+$`)

// Address represents a Qaspa address
type Address string

// ParseAddress validates and normalizes an address
// Accepts both kaspa* and qaspa* prefixes as aliases
func ParseAddress(s string) (Address, error) {
	if s == "" {
		return "", fmt.Errorf("address cannot be empty")
	}

	parts := strings.SplitN(s, ":", 2)
	if len(parts) != 2 {
		return "", fmt.Errorf("invalid address format: missing prefix separator")
	}

	prefix, payload := parts[0], parts[1]

	// Normalize qaspa* aliases to kaspa*
	normalizedPrefix := normalizePrefix(prefix)
	if normalizedPrefix == "" {
		return "", fmt.Errorf("invalid address prefix: %s", prefix)
	}

	// Validate payload charset (Bech32)
	if !bech32Charset.MatchString(payload) {
		return "", fmt.Errorf("invalid address payload: must be bech32 charset")
	}

	// Validate minimum length (very short addresses are invalid)
	if len(payload) < 20 {
		return "", fmt.Errorf("address payload too short")
	}

	// Store in normalized form (kaspa*)
	return Address(normalizedPrefix + ":" + payload), nil
}

func normalizePrefix(prefix string) string {
	switch prefix {
	case PrefixMainnet, PrefixQaspaMainnet:
		return PrefixMainnet
	case PrefixTestnet, PrefixQaspaTestnet:
		return PrefixTestnet
	case PrefixSimnet, PrefixQaspaSimnet:
		return PrefixSimnet
	case PrefixDevnet, PrefixQaspaDevnet:
		return PrefixDevnet
	case PrefixStealthMainnet:
		return PrefixStealthMainnet
	case PrefixStealthTestnet:
		return PrefixStealthTestnet
	default:
		return ""
	}
}

func (a Address) String() string {
	return string(a)
}

// IsStealthAddress returns true if address is a stealth address
func (a Address) IsStealthAddress() bool {
	s := string(a)
	return strings.HasPrefix(s, PrefixStealthMainnet+":") ||
		strings.HasPrefix(s, PrefixStealthTestnet+":")
}

// ToDisplayAddress converts kaspa* prefix to qaspa* for UI display
func (a Address) ToDisplayAddress() string {
	s := string(a)
	switch {
	case strings.HasPrefix(s, PrefixMainnet+":"):
		return PrefixQaspaMainnet + s[len(PrefixMainnet):]
	case strings.HasPrefix(s, PrefixTestnet+":"):
		return PrefixQaspaTestnet + s[len(PrefixTestnet):]
	case strings.HasPrefix(s, PrefixSimnet+":"):
		return PrefixQaspaSimnet + s[len(PrefixSimnet):]
	case strings.HasPrefix(s, PrefixDevnet+":"):
		return PrefixQaspaDevnet + s[len(PrefixDevnet):]
	default:
		// Stealth addresses keep their prefix
		return s
	}
}

// Prefix returns the address prefix
func (a Address) Prefix() string {
	s := string(a)
	if idx := strings.Index(s, ":"); idx > 0 {
		return s[:idx]
	}
	return ""
}

// IsValidAddressSyntax performs a quick syntax check
func IsValidAddressSyntax(s string) bool {
	_, err := ParseAddress(s)
	return err == nil
}
