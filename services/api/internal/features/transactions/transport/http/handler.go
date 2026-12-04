package http

import (
	"errors"
	"net/http"
	"regexp"
	"strconv"

	"github.com/go-chi/chi/v5"

	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/domain"
	"github.com/qaspa-org/qaspa/services/api/internal/platform/httpserver"
)

// dateRegex validates YYYY-MM-DD format.
var dateRegex = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

// Handler handles HTTP requests for transactions.
type Handler struct {
	getTx     *app.GetTransactionUseCase
	searchTxs *app.SearchTransactionsUseCase
	getCount  *app.GetTransactionCountUseCase
}

// NewHandler creates a new transactions HTTP handler.
func NewHandler(
	getTx *app.GetTransactionUseCase,
	searchTxs *app.SearchTransactionsUseCase,
	getCount *app.GetTransactionCountUseCase,
) *Handler {
	return &Handler{
		getTx:     getTx,
		searchTxs: searchTxs,
		getCount:  getCount,
	}
}

// RegisterRoutes registers transaction routes.
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Get("/transactions/count", h.GetCount)
	r.Get("/transactions/count/", h.GetCount) // Support trailing slash
	r.Get("/transactions/count/{date}", h.GetCountByDate)
	r.Get("/transactions/{txid}", h.GetTransaction)
	r.Post("/transactions/search", h.SearchTransactions)
}

// GetCount handles GET /transactions/count.
// Supports optional ?days=N query parameter for historical data (max 90 days).
func (h *Handler) GetCount(w http.ResponseWriter, r *http.Request) {
	// Check for days parameter (for historical data)
	daysParam := r.URL.Query().Get("days")
	if daysParam != "" {
		days, err := strconv.Atoi(daysParam)
		if err != nil || days < 1 {
			httpserver.BadRequest(w, "Invalid days parameter, must be a positive integer")
			return
		}
		if days > 90 {
			httpserver.BadRequest(w, "Days parameter cannot exceed 90")
			return
		}

		history, err := h.getCount.ExecuteCountsByDays(r.Context(), days)
		if err != nil {
			httpserver.InternalError(w, err)
			return
		}

		counts := make([]DailyTransactionCountDTO, len(history))
		for i, c := range history {
			counts[i] = DailyTransactionCountDTO{
				Date:      c.Date,
				Timestamp: c.Timestamp,
				Total:     c.Regular + c.Coinbase,
				Regular:   c.Regular,
				Coinbase:  c.Coinbase,
			}
		}

		dto := TransactionCountHistoryDTO{
			Counts: counts,
			Days:   days,
		}
		httpserver.JSON(w, http.StatusOK, dto)
		return
	}

	// Default: return current total counts
	counts, err := h.getCount.ExecuteCounts(r.Context())
	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	dto := TransactionCountDTO{
		Total:    counts.Regular + counts.Coinbase,
		Regular:  counts.Regular,
		Coinbase: counts.Coinbase,
	}
	httpserver.JSON(w, http.StatusOK, dto)
}

// GetCountByDate handles GET /transactions/count/{date}.
// Returns transaction count for a specific date (YYYY-MM-DD format).
func (h *Handler) GetCountByDate(w http.ResponseWriter, r *http.Request) {
	date := chi.URLParam(r, "date")
	if date == "" {
		httpserver.BadRequest(w, "Date is required")
		return
	}

	if !dateRegex.MatchString(date) {
		httpserver.BadRequest(w, "Invalid date format, expected YYYY-MM-DD")
		return
	}

	counts, err := h.getCount.ExecuteCountsByDate(r.Context(), date)
	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	dto := TransactionCountDTO{
		Total:    counts.Regular + counts.Coinbase,
		Regular:  counts.Regular,
		Coinbase: counts.Coinbase,
	}
	httpserver.JSON(w, http.StatusOK, dto)
}

// parseResolveMode converts query param to resolve mode.
func parseResolveMode(value string) app.ResolveMode {
	switch value {
	case "light":
		return app.ResolveModeLight
	case "full":
		return app.ResolveModeFull
	default:
		return app.ResolveModeNone
	}
}

// GetTransaction handles GET /transactions/{txid}.
func (h *Handler) GetTransaction(w http.ResponseWriter, r *http.Request) {
	txID := chi.URLParam(r, "txid")
	resolveMode := parseResolveMode(r.URL.Query().Get("resolve_previous_outpoints"))

	tx, err := h.getTx.Execute(r.Context(), app.GetTransactionInput{
		TransactionID: txID,
		ResolveMode:   resolveMode,
	})

	if errors.Is(err, domain.ErrTransactionNotFound) {
		httpserver.NotFound(w, "Transaction not found")
		return
	}
	if errors.Is(err, domain.ErrInvalidTransactionID) {
		httpserver.BadRequest(w, "Invalid transaction ID")
		return
	}
	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	dto := TransactionToDTO(tx)
	httpserver.JSON(w, http.StatusOK, dto)
}

// SearchTransactionsRequest represents search request body.
type SearchTransactionsRequest struct {
	TransactionIDs []string `json:"transactionIds"`
}

// SearchTransactions handles POST /transactions/search.
func (h *Handler) SearchTransactions(w http.ResponseWriter, r *http.Request) {
	var req SearchTransactionsRequest
	if err := httpserver.DecodeJSONWithWriter(w, r, &req); err != nil {
		// DecodeJSONWithWriter handles 413 response for large payloads
		if w.Header().Get("Content-Type") == "" {
			httpserver.BadRequest(w, "Invalid request body")
		}
		return
	}

	if len(req.TransactionIDs) == 0 {
		httpserver.BadRequest(w, "transactionIds is required")
		return
	}

	if len(req.TransactionIDs) > 100 {
		httpserver.BadRequest(w, "Maximum 100 transaction IDs allowed")
		return
	}

	result, err := h.searchTxs.Execute(r.Context(), app.SearchTransactionsInput{
		TransactionIDs: req.TransactionIDs,
	})

	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	dtos := make([]*TransactionDTO, len(result.Transactions))
	for i, tx := range result.Transactions {
		dtos[i] = TransactionToDTO(tx)
	}

	// Return array directly per contract
	httpserver.JSON(w, http.StatusOK, dtos)
}
