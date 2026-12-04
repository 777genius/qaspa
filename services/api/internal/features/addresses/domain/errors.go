package domain

import "errors"

var (
	ErrInvalidAddress    = errors.New("invalid address")
	ErrStealthAddress    = errors.New("balance queries not available for stealth addresses")
	ErrAddressNotFound   = errors.New("address not found")
	ErrEmptyAddressList  = errors.New("addresses list cannot be empty")
	ErrTooManyAddresses  = errors.New("too many addresses, maximum 100 allowed")
)
