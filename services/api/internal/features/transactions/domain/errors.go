package domain

import "errors"

var (
	ErrTransactionNotFound  = errors.New("transaction not found")
	ErrInvalidTransactionID = errors.New("invalid transaction ID")
	ErrTooManyTransactions  = errors.New("too many transaction IDs requested")
)

// MaxTransactionIDs is the maximum number of transaction IDs that can be searched at once
const MaxTransactionIDs = 100
