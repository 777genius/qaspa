package domain

import "errors"

var (
	// ErrQueryRequired indicates that a search query is required.
	ErrQueryRequired = errors.New("query parameter is required")

	// ErrInvalidQueryFormat indicates that the query format is not recognized.
	ErrInvalidQueryFormat = errors.New("query format not recognized")

	// ErrNotFound indicates that no results were found.
	ErrNotFound = errors.New("not found")

	// ErrStealthAddress indicates that stealth addresses are not searchable.
	ErrStealthAddress = errors.New("stealth addresses are not searchable")
)
