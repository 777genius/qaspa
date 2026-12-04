package domain

import "time"

// MempoolTransaction represents a pending transaction in the mempool.
type MempoolTransaction struct {
	TxID         string
	Fee          uint64
	Mass         uint64
	FeeRate      float64 // sompi per gram (fee / mass)
	InputsCount  int
	OutputsCount int
	TotalAmount  uint64
	IsOrphan     bool
	ReceivedAt   time.Time
}

// MempoolInfo represents the current state of the mempool.
type MempoolInfo struct {
	Size              int
	TotalFees         uint64
	Transactions      []MempoolTransaction
	LastUpdated       time.Time
}

// FeeEstimate represents recommended fees for different priority levels.
type FeeEstimate struct {
	Low           float64 // sompi/gram for ~30 min confirmation
	Normal        float64 // sompi/gram for ~10 min confirmation
	High          float64 // sompi/gram for ~next block
	MempoolSize   int
	LastUpdated   time.Time
}
