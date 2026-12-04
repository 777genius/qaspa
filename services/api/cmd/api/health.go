package main

import (
	"net/http"
)

func serviceReadiness(databaseErr error, kaspadEnabled, kaspadConnected bool) (status, databaseStatus, nodeStatus string, httpStatus int) {
	status = "healthy"
	databaseStatus = "connected"
	nodeStatus = "disabled"

	if databaseErr != nil {
		status = "unhealthy"
		databaseStatus = "disconnected"
	}

	if kaspadEnabled {
		nodeStatus = "disconnected"
		if kaspadConnected {
			nodeStatus = "connected"
		} else {
			status = "unhealthy"
		}
	}

	httpStatus = http.StatusOK
	if status != "healthy" {
		httpStatus = http.StatusServiceUnavailable
	}
	return
}
