package domain

import "time"

// MetricType represents available metric types.
type MetricType string

const (
	MetricTPS             MetricType = "tps"
	MetricVolume          MetricType = "volume"
	MetricActiveAddresses MetricType = "active_addresses"
)

// IsValid checks if the metric type is valid.
func (m MetricType) IsValid() bool {
	switch m {
	case MetricTPS, MetricVolume, MetricActiveAddresses:
		return true
	}
	return false
}

// NetworkStats represents aggregated network statistics.
type NetworkStats struct {
	From            time.Time
	To              time.Time
	TPS             float64
	TotalVolume     uint64
	ActiveAddresses int
	TotalTxCount    int64
	TotalBlockCount int64
}

// MetricPoint represents a single data point in history.
type MetricPoint struct {
	Date  string  `json:"date"`
	Value float64 `json:"value"`
}

// MetricHistory represents historical data for a metric.
type MetricHistory struct {
	Metric MetricType    `json:"metric"`
	From   string        `json:"from"`
	To     string        `json:"to"`
	Data   []MetricPoint `json:"data"`
}
