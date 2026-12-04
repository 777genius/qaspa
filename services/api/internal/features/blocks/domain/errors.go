package domain

import "errors"

var (
	ErrBlockNotFound = errors.New("block not found")
	ErrInvalidHash   = errors.New("invalid block hash")
)
