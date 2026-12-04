package validation_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/qaspa-org/qaspa/services/api/internal/shared/validation"
)

func TestValidateHash(t *testing.T) {
	tests := []struct {
		name    string
		hash    string
		wantErr bool
	}{
		{
			name:    "valid hash",
			hash:    "abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234",
			wantErr: false,
		},
		{
			name:    "valid hash uppercase",
			hash:    "ABCD1234567890ABCD1234567890ABCD1234567890ABCD1234567890ABCD1234",
			wantErr: false,
		},
		{
			name:    "too short",
			hash:    "abcd1234",
			wantErr: true,
		},
		{
			name:    "too long",
			hash:    "abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd12345",
			wantErr: true,
		},
		{
			name:    "invalid characters",
			hash:    "ghij1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234",
			wantErr: true,
		},
		{
			name:    "empty",
			hash:    "",
			wantErr: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validation.ValidateHash(tt.hash)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestValidateAddress(t *testing.T) {
	tests := []struct {
		name    string
		addr    string
		wantErr bool
	}{
		{
			name:    "valid kaspa address",
			addr:    "kaspa:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: false,
		},
		{
			name:    "valid kaspatest address",
			addr:    "kaspatest:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: false,
		},
		{
			name:    "valid qaspa address",
			addr:    "qaspa:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: false,
		},
		{
			name:    "valid stealth address",
			addr:    "qs:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: false,
		},
		{
			name:    "invalid prefix",
			addr:    "bitcoin:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: true,
		},
		{
			name:    "missing prefix",
			addr:    "qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: true,
		},
		{
			name:    "too short",
			addr:    "kaspa:qz7wd9",
			wantErr: true,
		},
		{
			name:    "empty",
			addr:    "",
			wantErr: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validation.ValidateAddress(tt.addr)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestValidateViewTag(t *testing.T) {
	tests := []struct {
		name    string
		viewTag int
		wantErr bool
	}{
		{"valid 0", 0, false},
		{"valid 128", 128, false},
		{"valid 255", 255, false},
		{"invalid negative", -1, true},
		{"invalid 256", 256, true},
		{"invalid large", 1000, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validation.ValidateViewTag(tt.viewTag)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestValidatePagination(t *testing.T) {
	tests := []struct {
		name    string
		limit   int
		offset  int
		wantErr bool
	}{
		{"valid default", 50, 0, false},
		{"valid max", 1000, 100, false},
		{"valid min", 1, 0, false},
		{"invalid limit 0", 0, 0, true},
		{"invalid limit negative", -1, 0, true},
		{"invalid limit too large", 1001, 0, true},
		{"invalid offset negative", 50, -1, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validation.ValidatePagination(tt.limit, tt.offset)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestIsStealthAddress(t *testing.T) {
	tests := []struct {
		name     string
		addr     string
		expected bool
	}{
		{"stealth qs", "qs:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj", true},
		{"stealth qstest", "qstest:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj", true},
		{"regular kaspa", "kaspa:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj", false},
		{"regular qaspa", "qaspa:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj", false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result := validation.IsStealthAddress(tt.addr)
			assert.Equal(t, tt.expected, result)
		})
	}
}

func TestValidateAddressForBalance(t *testing.T) {
	tests := []struct {
		name    string
		addr    string
		wantErr error
	}{
		{
			name:    "valid regular address",
			addr:    "kaspa:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: nil,
		},
		{
			name:    "stealth address rejected",
			addr:    "qs:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj",
			wantErr: validation.ErrStealthAddress,
		},
		{
			name:    "invalid address format",
			addr:    "invalid",
			wantErr: validation.ErrInvalidAddress,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validation.ValidateAddressForBalance(tt.addr)
			if tt.wantErr != nil {
				assert.ErrorIs(t, err, tt.wantErr)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestSanitizeForLog(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected string
	}{
		{"short address", "kaspa:q1234", "kaspa:q1234"},
		{"long address", "kaspa:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj", "kaspa:qz7wd9qj****"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result := validation.SanitizeForLog(tt.input)
			assert.Equal(t, tt.expected, result)
		})
	}
}

func TestSanitizeHash(t *testing.T) {
	hash := "abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234"
	result := validation.SanitizeHash(hash)
	assert.Equal(t, "abcd1234...abcd1234", result)

	shortHash := "abcd1234"
	result = validation.SanitizeHash(shortHash)
	assert.Equal(t, shortHash, result)
}
