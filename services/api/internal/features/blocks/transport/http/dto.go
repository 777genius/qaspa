package http

import (
	"fmt"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
)

// BlockDTO represents full block response DTO (for GET /blocks/:hash).
type BlockDTO struct {
	Header      BlockHeaderDTO      `json:"header"`
	VerboseData BlockVerboseDataDTO `json:"verboseData"`
	Extra       *BlockExtraDTO      `json:"extra,omitempty"`
}

// BlockHeaderDTO represents block header DTO.
type BlockHeaderDTO struct {
	Version              uint16      `json:"version"`
	HashMerkleRoot       string      `json:"hashMerkleRoot"`
	AcceptedIDMerkleRoot string      `json:"acceptedIdMerkleRoot"`
	UTXOCommitment       string      `json:"utxoCommitment"`
	Timestamp            string      `json:"timestamp"`
	Bits                 uint64      `json:"bits"`
	Nonce                string      `json:"nonce"`
	DAAScore             string      `json:"daaScore"`
	BlueWork             string      `json:"blueWork"`
	BlueScore            string      `json:"blueScore"`
	PruningPoint         string      `json:"pruningPoint,omitempty"`
	Parents              []ParentDTO `json:"parents"`
}

// ParentDTO represents block parents.
type ParentDTO struct {
	ParentHashes []string `json:"parentHashes"`
}

// BlockVerboseDataDTO represents block verbose data.
type BlockVerboseDataDTO struct {
	Hash               string   `json:"hash"`
	Difficulty         float64  `json:"difficulty"`
	SelectedParentHash string   `json:"selectedParentHash,omitempty"`
	TransactionIDs     []string `json:"transactionIds"`
	BlueScore          string   `json:"blueScore"`
	ChildrenHashes     []string `json:"childrenHashes"`
	MergeSetBluesHashes []string `json:"mergeSetBluesHashes"`
	MergeSetRedsHashes []string `json:"mergeSetRedsHashes"`
	IsChainBlock       bool     `json:"isChainBlock"`
}

// BlockExtraDTO represents extra block data.
type BlockExtraDTO struct {
	Color        string `json:"color,omitempty"`
	MinerAddress string `json:"minerAddress,omitempty"`
	MinerInfo    string `json:"minerInfo,omitempty"`
}

// BlockToDTO converts domain Block to full DTO.
func BlockToDTO(b *domain.Block) *BlockDTO {
	dto := &BlockDTO{
		Header: BlockHeaderDTO{
			Version:              b.Version,
			HashMerkleRoot:       b.HashMerkleRoot,
			AcceptedIDMerkleRoot: b.AcceptedIDMerkleRoot,
			UTXOCommitment:       b.UTXOCommitment,
			Timestamp:            fmt.Sprintf("%d", b.Timestamp.UnixMilli()),
			Bits:                 b.Bits,
			Nonce:                b.Nonce,
			DAAScore:             fmt.Sprintf("%d", b.DAAScore),
			BlueWork:             b.BlueWork,
			BlueScore:            fmt.Sprintf("%d", b.BlueScore),
			PruningPoint:         b.PruningPoint,
			Parents: []ParentDTO{
				{ParentHashes: b.ParentHashes},
			},
		},
		VerboseData: BlockVerboseDataDTO{
			Hash:               b.Hash,
			Difficulty:         b.Difficulty,
			SelectedParentHash: b.SelectedParentHash,
			TransactionIDs:     ensureSlice(b.TransactionIDs),
			BlueScore:          fmt.Sprintf("%d", b.BlueScore),
			ChildrenHashes:     ensureSlice(b.ChildrenHashes),
			MergeSetBluesHashes: ensureSlice(b.MergeSetBluesHashes),
			MergeSetRedsHashes: ensureSlice(b.MergeSetRedsHashes),
			IsChainBlock:       b.IsChainBlock,
		},
	}

	if b.Color != nil || b.MinerAddress != nil || b.MinerInfo != nil {
		dto.Extra = &BlockExtraDTO{}
		if b.Color != nil {
			dto.Extra.Color = *b.Color
		}
		if b.MinerAddress != nil {
			dto.Extra.MinerAddress = *b.MinerAddress
		}
		if b.MinerInfo != nil {
			dto.Extra.MinerInfo = *b.MinerInfo
		}
	}

	return dto
}

// BlockSummaryDTO represents simplified block for list endpoint.
type BlockSummaryDTO struct {
	Hash         string `json:"hash"`
	DAAScore     uint64 `json:"daaScore"`
	BlueScore    uint64 `json:"blueScore"`
	Timestamp    string `json:"timestamp"`
	IsChainBlock bool   `json:"isChainBlock"`
	TxCount      int    `json:"txCount"`
	MinerAddress string `json:"minerAddress,omitempty"`
}

// BlockToSummaryDTO converts domain Block to summary DTO.
func BlockToSummaryDTO(b *domain.Block) *BlockSummaryDTO {
	dto := &BlockSummaryDTO{
		Hash:         b.Hash,
		DAAScore:     b.DAAScore,
		BlueScore:    b.BlueScore,
		Timestamp:    fmt.Sprintf("%d", b.Timestamp.UnixMilli()),
		IsChainBlock: b.IsChainBlock,
		TxCount:      len(b.TransactionIDs),
	}
	if b.MinerAddress != nil {
		dto.MinerAddress = *b.MinerAddress
	}
	return dto
}

func ensureSlice(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}
