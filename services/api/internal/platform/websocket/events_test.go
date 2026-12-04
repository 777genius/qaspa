package websocket

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func ptrString(s string) *string {
	return &s
}

func TestBlockEvent_JSONSerialization(t *testing.T) {
	event := BlockEvent{
		BlockHash:          "abc123def456",
		DAAScore:           1000,
		BlueScore:          999,
		Timestamp:          1234567890,
		TxCount:            5,
		IsChainBlock:       true,
		Difficulty:         123.456,
		StealthOutputCount: 2,
		StealthAmount:      50000,
		TotalAmount:        100000,
		Txs: []TxSummary{
			{
				TxID: "tx1",
				Outputs: []TxOutput{
					{Address: ptrString("addr1"), Amount: 1000, IsStealth: false},
					{Address: nil, Amount: 500, IsStealth: true},
				},
			},
		},
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	var decoded BlockEvent
	err = json.Unmarshal(data, &decoded)
	require.NoError(t, err)

	assert.Equal(t, event.BlockHash, decoded.BlockHash)
	assert.Equal(t, event.DAAScore, decoded.DAAScore)
	assert.Equal(t, event.BlueScore, decoded.BlueScore)
	assert.Equal(t, event.Timestamp, decoded.Timestamp)
	assert.Equal(t, event.TxCount, decoded.TxCount)
	assert.Equal(t, event.IsChainBlock, decoded.IsChainBlock)
	assert.Equal(t, event.Difficulty, decoded.Difficulty)
	assert.Equal(t, event.StealthOutputCount, decoded.StealthOutputCount)
	assert.Equal(t, event.StealthAmount, decoded.StealthAmount)
	assert.Equal(t, event.TotalAmount, decoded.TotalAmount)
	assert.Len(t, decoded.Txs, 1)
	assert.Len(t, decoded.Txs[0].Outputs, 2)
	assert.NotNil(t, decoded.Txs[0].Outputs[0].Address)
	assert.Nil(t, decoded.Txs[0].Outputs[1].Address) // stealth has nil address
}

func TestBlockEvent_JSONKeys(t *testing.T) {
	event := BlockEvent{
		BlockHash:          "test",
		DAAScore:           100,
		BlueScore:          99,
		Timestamp:          123,
		TxCount:            1,
		IsChainBlock:       true,
		Difficulty:         1.5,
		StealthOutputCount: 0,
		StealthAmount:      0,
		TotalAmount:        1000,
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	jsonStr := string(data)

	// Check JSON keys are camelCase
	assert.Contains(t, jsonStr, `"block_hash"`)
	assert.Contains(t, jsonStr, `"daaScore"`)
	assert.Contains(t, jsonStr, `"blueScore"`)
	assert.Contains(t, jsonStr, `"timestamp"`)
	assert.Contains(t, jsonStr, `"txCount"`)
	assert.Contains(t, jsonStr, `"isChainBlock"`)
	assert.Contains(t, jsonStr, `"difficulty"`)
	assert.Contains(t, jsonStr, `"stealthOutputCount"`)
	assert.Contains(t, jsonStr, `"stealthAmount"`)
	assert.Contains(t, jsonStr, `"totalAmount"`)
}

func TestStealthStatsEvent_JSONSerialization(t *testing.T) {
	event := StealthStatsEvent{
		PeriodStartDAA:      1000,
		TotalStealthOutputs: 50,
		TotalStealthAmount:  1000000,
		BlockCount:          100,
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	var decoded StealthStatsEvent
	err = json.Unmarshal(data, &decoded)
	require.NoError(t, err)

	assert.Equal(t, event.PeriodStartDAA, decoded.PeriodStartDAA)
	assert.Equal(t, event.TotalStealthOutputs, decoded.TotalStealthOutputs)
	assert.Equal(t, event.TotalStealthAmount, decoded.TotalStealthAmount)
	assert.Equal(t, event.BlockCount, decoded.BlockCount)
}

func TestStealthStatsEvent_JSONKeys(t *testing.T) {
	event := StealthStatsEvent{
		PeriodStartDAA:      1000,
		TotalStealthOutputs: 50,
		TotalStealthAmount:  1000000,
		BlockCount:          100,
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	jsonStr := string(data)

	// Check JSON keys are camelCase
	assert.Contains(t, jsonStr, `"periodStartDaa"`)
	assert.Contains(t, jsonStr, `"totalStealthOutputs"`)
	assert.Contains(t, jsonStr, `"totalStealthAmount"`)
	assert.Contains(t, jsonStr, `"blockCount"`)
}

func TestMempoolEvent_JSONSerialization(t *testing.T) {
	event := MempoolEvent{
		Size: 42,
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	var decoded MempoolEvent
	err = json.Unmarshal(data, &decoded)
	require.NoError(t, err)

	assert.Equal(t, event.Size, decoded.Size)
}

func TestMempoolEvent_JSONKeys(t *testing.T) {
	event := MempoolEvent{
		Size: 42,
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	assert.Contains(t, string(data), `"size"`)
}

func TestTxSummary_JSONSerialization(t *testing.T) {
	addr := "qaspa:test"
	tx := TxSummary{
		TxID: "tx123",
		Outputs: []TxOutput{
			{Address: &addr, Amount: 1000, IsStealth: false},
			{Address: nil, Amount: 500, IsStealth: true},
		},
	}

	data, err := json.Marshal(tx)
	require.NoError(t, err)

	var decoded TxSummary
	err = json.Unmarshal(data, &decoded)
	require.NoError(t, err)

	assert.Equal(t, tx.TxID, decoded.TxID)
	assert.Len(t, decoded.Outputs, 2)
	assert.Equal(t, "qaspa:test", *decoded.Outputs[0].Address)
	assert.Nil(t, decoded.Outputs[1].Address)
}

func TestTxOutput_JSONSerialization(t *testing.T) {
	tests := []struct {
		name   string
		output TxOutput
	}{
		{
			name: "regular output",
			output: TxOutput{
				Address:   ptrString("qaspa:regular"),
				Amount:    1000,
				IsStealth: false,
			},
		},
		{
			name: "stealth output",
			output: TxOutput{
				Address:   nil,
				Amount:    500,
				IsStealth: true,
			},
		},
		{
			name: "zero amount",
			output: TxOutput{
				Address:   ptrString("qaspa:zero"),
				Amount:    0,
				IsStealth: false,
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			data, err := json.Marshal(tt.output)
			require.NoError(t, err)

			var decoded TxOutput
			err = json.Unmarshal(data, &decoded)
			require.NoError(t, err)

			if tt.output.Address != nil {
				require.NotNil(t, decoded.Address)
				assert.Equal(t, *tt.output.Address, *decoded.Address)
			} else {
				assert.Nil(t, decoded.Address)
			}
			assert.Equal(t, tt.output.Amount, decoded.Amount)
			assert.Equal(t, tt.output.IsStealth, decoded.IsStealth)
		})
	}
}

func TestBlockEvent_EmptyTxs(t *testing.T) {
	event := BlockEvent{
		BlockHash: "empty-txs-block",
		Txs:       []TxSummary{},
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	var decoded BlockEvent
	err = json.Unmarshal(data, &decoded)
	require.NoError(t, err)

	assert.Empty(t, decoded.Txs)
}

func TestBlockEvent_NilTxs(t *testing.T) {
	event := BlockEvent{
		BlockHash: "nil-txs-block",
		Txs:       nil,
	}

	data, err := json.Marshal(event)
	require.NoError(t, err)

	var decoded BlockEvent
	err = json.Unmarshal(data, &decoded)
	require.NoError(t, err)

	assert.Nil(t, decoded.Txs)
}

func TestRoom_Constants(t *testing.T) {
	// Verify room constants match expected values
	assert.Equal(t, Room("blocks"), RoomBlocks)
	assert.Equal(t, Room("stealth"), RoomStealth)
	assert.Equal(t, Room("coinsupply"), RoomCoinSupply)
	assert.Equal(t, Room("blockdag"), RoomBlockDAG)
	assert.Equal(t, Room("bluescore"), RoomBlueScore)
	assert.Equal(t, Room("mempool"), RoomMempool)
}

func TestEvent_Constants(t *testing.T) {
	// Verify event constants match expected values
	assert.Equal(t, "new-block", EventNewBlock)
	assert.Equal(t, "virtual-chain-changed", EventVirtualChainChanged)
	assert.Equal(t, "stealth-stats", EventStealthStats)
	assert.Equal(t, "last-blocks", EventLastBlocks)
	assert.Equal(t, "coin-supply", EventCoinSupply)
	assert.Equal(t, "mempool-size", EventMempoolSize)
}
