package http

import (
	"fmt"

	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/domain"
)

const sompiPerKAS = 100_000_000

// NetworkStatsDTO represents network statistics response.
type NetworkStatsDTO struct {
	From            string  `json:"from"`
	To              string  `json:"to"`
	TPS             float64 `json:"tps"`
	TotalVolume     string  `json:"totalVolume"`
	TotalVolumeKAS  float64 `json:"totalVolumeKAS"`
	ActiveAddresses int     `json:"activeAddresses"`
	TotalTxCount    int64   `json:"totalTxCount"`
	TotalBlockCount int64   `json:"totalBlockCount"`
}

// NetworkStatsToDTO converts domain NetworkStats to DTO.
func NetworkStatsToDTO(s *domain.NetworkStats) *NetworkStatsDTO {
	return &NetworkStatsDTO{
		From:            s.From.Format("2006-01-02"),
		To:              s.To.Format("2006-01-02"),
		TPS:             s.TPS,
		TotalVolume:     fmt.Sprintf("%d", s.TotalVolume),
		TotalVolumeKAS:  float64(s.TotalVolume) / sompiPerKAS,
		ActiveAddresses: s.ActiveAddresses,
		TotalTxCount:    s.TotalTxCount,
		TotalBlockCount: s.TotalBlockCount,
	}
}
