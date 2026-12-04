package domain

import "errors"

var (
	ErrInvalidViewTag    = errors.New("invalid view tag (must be 0-255)")
	ErrInvalidBlockHash  = errors.New("invalid block hash")
	ErrBlockNotFound     = errors.New("block not found")
)
