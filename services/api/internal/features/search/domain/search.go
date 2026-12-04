package domain

// SearchResultType represents the type of search result.
type SearchResultType string

const (
	SearchResultBlock       SearchResultType = "block"
	SearchResultTransaction SearchResultType = "transaction"
	SearchResultAddress     SearchResultType = "address"
)

// SearchResult represents a search result with typed data.
type SearchResult struct {
	Type        SearchResultType
	Block       interface{} // *blocks.Block
	Transaction interface{} // *transactions.Transaction
	Address     *AddressInfo
}

// AddressInfo represents basic address information for search results.
type AddressInfo struct {
	Address          string
	Balance          uint64
	TransactionCount int
}
