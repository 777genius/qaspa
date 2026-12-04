package domain

// StealthOutput represents a stealth transaction output.
type StealthOutput struct {
	TransactionID    string
	OutputIndex      int
	ViewTag          uint8
	EphemeralPubkey  string
	DestinationPubkey string
	Amount           uint64
	BlockHash        string
	BlockDAAScore    uint64
	BlockTime        int64
	AnchorHint       *string
	IsCoinbase       bool
	IsSpent          bool
}

// ViewTagOutput represents a compact view tag entry for scanning.
type ViewTagOutput struct {
	TransactionID     string
	OutputIndex       int
	ViewTag           uint8
	EphemeralPubkey   string
	DestinationPubkey string
	Amount            uint64
	BlockDAAScore     uint64
	IsCoinbase        bool
	AnchorHint        string
	IsSpent           bool
}

// ViewTagsResult represents result of GetViewTags query.
type ViewTagsResult struct {
	Outputs       []ViewTagOutput
	BlockDAAScore uint64
}
