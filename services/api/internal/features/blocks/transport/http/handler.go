package http

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
	"github.com/qaspa-org/qaspa/services/api/internal/platform/httpserver"
)

// Handler handles HTTP requests for blocks.
type Handler struct {
	getBlock           *app.GetBlockUseCase
	listBlocks         *app.ListBlocksUseCase
	listFromBlueScore  *app.ListFromBlueScoreUseCase
}

// NewHandler creates a new blocks HTTP handler.
func NewHandler(
	getBlock *app.GetBlockUseCase,
	listBlocks *app.ListBlocksUseCase,
	listFromBlueScore *app.ListFromBlueScoreUseCase,
) *Handler {
	return &Handler{
		getBlock:          getBlock,
		listBlocks:        listBlocks,
		listFromBlueScore: listFromBlueScore,
	}
}

// RegisterRoutes registers block routes.
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Get("/blocks/{hash}", h.GetBlock)
	r.Get("/blocks", h.ListBlocks)
	r.Get("/blocks-from-bluescore", h.GetBlocksFromBlueScore)
}

// GetBlock handles GET /blocks/{hash}.
func (h *Handler) GetBlock(w http.ResponseWriter, r *http.Request) {
	hash := chi.URLParam(r, "hash")
	includeColor := r.URL.Query().Get("includeColor") == "true"

	block, err := h.getBlock.Execute(r.Context(), app.GetBlockInput{
		Hash:         hash,
		IncludeColor: includeColor,
	})

	if errors.Is(err, domain.ErrBlockNotFound) {
		httpserver.NotFound(w, "Block not found")
		return
	}
	if errors.Is(err, domain.ErrInvalidHash) {
		httpserver.BadRequest(w, "Invalid block hash")
		return
	}
	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	dto := BlockToDTO(block)
	httpserver.JSON(w, http.StatusOK, dto)
}

// ListBlocks handles GET /blocks.
func (h *Handler) ListBlocks(w http.ResponseWriter, r *http.Request) {
	limit, offset := httpserver.ParsePagination(r, 20, 0)
	lowHash := r.URL.Query().Get("lowHash")

	result, err := h.listBlocks.Execute(r.Context(), app.ListBlocksInput{
		Limit:   limit,
		Offset:  offset,
		LowHash: lowHash,
	})

	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	// Return array of summaries per contract
	dtos := make([]*BlockSummaryDTO, len(result.Blocks))
	for i, b := range result.Blocks {
		dtos[i] = BlockToSummaryDTO(b)
	}

	httpserver.JSON(w, http.StatusOK, dtos)
}

// GetBlocksFromBlueScore handles GET /blocks-from-bluescore.
func (h *Handler) GetBlocksFromBlueScore(w http.ResponseWriter, r *http.Request) {
	blueScoreStr := r.URL.Query().Get("blueScore")
	if blueScoreStr == "" {
		httpserver.BadRequest(w, "blueScore parameter is required")
		return
	}

	blueScore, err := strconv.ParseUint(blueScoreStr, 10, 64)
	if err != nil {
		httpserver.BadRequest(w, "blueScore must be a valid unsigned integer")
		return
	}

	limit := 20
	if limitStr := r.URL.Query().Get("limit"); limitStr != "" {
		l, err := strconv.Atoi(limitStr)
		if err != nil || l <= 0 {
			httpserver.BadRequest(w, "limit must be a positive integer")
			return
		}
		limit = l
	}

	result, err := h.listFromBlueScore.Execute(r.Context(), app.ListFromBlueScoreInput{
		BlueScore: blueScore,
		Limit:     limit,
	})

	if err != nil {
		httpserver.InternalError(w, err)
		return
	}

	// Return array of full blocks per E2E test expectation
	dtos := make([]*BlockDTO, len(result.Blocks))
	for i, b := range result.Blocks {
		dtos[i] = BlockToDTO(b)
	}

	httpserver.JSON(w, http.StatusOK, dtos)
}
