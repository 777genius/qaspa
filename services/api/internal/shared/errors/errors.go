package errors

import "errors"

var (
	// Block errors
	ErrBlockNotFound = errors.New("block not found")
	ErrInvalidBlockHash = errors.New("invalid block hash")

	// Transaction errors
	ErrTransactionNotFound = errors.New("transaction not found")
	ErrInvalidTransactionID = errors.New("invalid transaction ID")

	// Address errors
	ErrAddressNotFound = errors.New("address not found")
	ErrInvalidAddress = errors.New("invalid address")
	ErrStealthAddressQuery = errors.New("cannot query balance for stealth address")

	// Stealth errors
	ErrInvalidViewTag = errors.New("view_tag must be 0-255")
	ErrInvalidDAAScore = errors.New("invalid DAA score")

	// Validation errors
	ErrInvalidInput = errors.New("invalid input")
	ErrPaginationLimit = errors.New("limit must be 1-100")
)

// IsNotFound returns true if the error is a not-found error
func IsNotFound(err error) bool {
	return errors.Is(err, ErrBlockNotFound) ||
		errors.Is(err, ErrTransactionNotFound) ||
		errors.Is(err, ErrAddressNotFound)
}

// IsBadRequest returns true if the error is a bad request error
func IsBadRequest(err error) bool {
	return errors.Is(err, ErrInvalidBlockHash) ||
		errors.Is(err, ErrInvalidTransactionID) ||
		errors.Is(err, ErrInvalidAddress) ||
		errors.Is(err, ErrStealthAddressQuery) ||
		errors.Is(err, ErrInvalidViewTag) ||
		errors.Is(err, ErrInvalidDAAScore) ||
		errors.Is(err, ErrInvalidInput) ||
		errors.Is(err, ErrPaginationLimit)
}
