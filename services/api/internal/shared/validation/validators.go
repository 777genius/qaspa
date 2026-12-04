package validation

import (
	"errors"
	"regexp"
	"strings"
)

var (
	// Hash must be 64 hex characters
	hashRegex = regexp.MustCompile(`^[a-fA-F0-9]{64}$`)

	// Address patterns for various network prefixes
	// Supports: kaspa, kaspatest, kaspadev, kaspasim, qaspa, qaspatest, qs, qstest
	addressRegex = regexp.MustCompile(`^(kaspa|kaspatest|kaspadev|kaspasim|qaspa|qaspatest|qs|qstest):q[a-z0-9]{40,100}$`)

	// Stealth address prefixes
	stealthPrefixes = []string{"qs:", "qstest:"}
)

// Validation errors
var (
	ErrInvalidHash      = errors.New("invalid hash format: must be 64 hex characters")
	ErrInvalidAddress   = errors.New("invalid address format")
	ErrInvalidViewTag   = errors.New("view_tag must be 0-255")
	ErrInvalidLimit     = errors.New("limit must be 1-1000")
	ErrInvalidOffset    = errors.New("offset must be non-negative")
	ErrStealthAddress   = errors.New("cannot query balance for stealth address: stealth addresses provide receiver privacy by design")
)

// ValidateHash validates a block or transaction hash
func ValidateHash(h string) error {
	if !hashRegex.MatchString(h) {
		return ErrInvalidHash
	}
	return nil
}

// ValidateAddress validates a Kaspa/Qaspa address format
func ValidateAddress(addr string) error {
	if !addressRegex.MatchString(addr) {
		return ErrInvalidAddress
	}
	return nil
}

// ValidateViewTag validates a stealth view tag (0-255)
func ValidateViewTag(vt int) error {
	if vt < 0 || vt > 255 {
		return ErrInvalidViewTag
	}
	return nil
}

// ValidatePagination validates limit and offset parameters
func ValidatePagination(limit, offset int) error {
	if limit < 1 || limit > 1000 {
		return ErrInvalidLimit
	}
	if offset < 0 {
		return ErrInvalidOffset
	}
	return nil
}

// IsStealthAddress checks if address is a stealth address
func IsStealthAddress(addr string) bool {
	for _, prefix := range stealthPrefixes {
		if strings.HasPrefix(addr, prefix) {
			return true
		}
	}
	return false
}

// ValidateAddressForBalance validates address and rejects stealth addresses
func ValidateAddressForBalance(addr string) error {
	if err := ValidateAddress(addr); err != nil {
		return err
	}
	if IsStealthAddress(addr) {
		return ErrStealthAddress
	}
	return nil
}

// SanitizeForLog sanitizes sensitive data for logging
func SanitizeForLog(addr string) string {
	if len(addr) <= 15 {
		return addr
	}
	// Show prefix and first few chars only
	parts := strings.SplitN(addr, ":", 2)
	if len(parts) == 2 && len(parts[1]) > 8 {
		return parts[0] + ":" + parts[1][:8] + "****"
	}
	return addr[:12] + "****"
}

// SanitizeHash sanitizes hash for logging (show first/last 8 chars)
func SanitizeHash(hash string) string {
	if len(hash) <= 16 {
		return hash
	}
	return hash[:8] + "..." + hash[len(hash)-8:]
}
