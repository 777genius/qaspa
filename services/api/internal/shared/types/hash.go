package types

import (
	"encoding/hex"
	"fmt"
	"regexp"
)

var hashRegex = regexp.MustCompile(`^[a-fA-F0-9]{64}$`)

// BlockHash represents a 32-byte block hash
type BlockHash string

// TxID represents a 32-byte transaction ID
type TxID string

// ParseBlockHash validates and returns a BlockHash
func ParseBlockHash(s string) (BlockHash, error) {
	if !hashRegex.MatchString(s) {
		return "", fmt.Errorf("invalid block hash format: must be 64 hex characters")
	}
	return BlockHash(s), nil
}

// ParseTxID validates and returns a TxID
func ParseTxID(s string) (TxID, error) {
	if !hashRegex.MatchString(s) {
		return "", fmt.Errorf("invalid transaction ID format: must be 64 hex characters")
	}
	return TxID(s), nil
}

func (h BlockHash) String() string {
	return string(h)
}

func (h BlockHash) Bytes() ([]byte, error) {
	return hex.DecodeString(string(h))
}

func (t TxID) String() string {
	return string(t)
}

func (t TxID) Bytes() ([]byte, error) {
	return hex.DecodeString(string(t))
}

// IsValidHash checks if a string is a valid 64-char hex hash
func IsValidHash(s string) bool {
	return hashRegex.MatchString(s)
}
