package domain

import (
	"time"
)

// Block represents a block in the DAG.
type Block struct {
	Hash                 string
	Version              uint16
	DAAScore             uint64
	BlueScore            uint64
	BlueWork             string
	PruningPoint         string
	Timestamp            time.Time
	HashMerkleRoot       string
	AcceptedIDMerkleRoot string
	UTXOCommitment       string
	Bits                 uint64
	Nonce                string
	Difficulty           float64
	SelectedParentHash   string
	IsChainBlock         bool
	ParentHashes         []string
	ChildrenHashes       []string
	MergeSetBluesHashes  []string
	MergeSetRedsHashes   []string
	TransactionIDs       []string
	MinerAddress         *string
	MinerInfo            *string
	Color                *string
}

// TransactionCount returns the number of transactions in the block.
func (b *Block) TransactionCount() int {
	return len(b.TransactionIDs)
}
