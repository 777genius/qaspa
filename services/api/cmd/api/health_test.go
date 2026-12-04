package main

import (
	"errors"
	"net/http"
	"testing"
)

func TestServiceReadiness(t *testing.T) {
	dbFailure := errors.New("database unavailable")
	tests := []struct {
		name            string
		databaseErr     error
		kaspadEnabled   bool
		kaspadConnected bool
		wantStatus      string
		wantDB          string
		wantNode        string
		wantHTTP        int
	}{
		{
			name: "database ready and optional node disabled",
			wantStatus: "healthy", wantDB: "connected", wantNode: "disabled", wantHTTP: http.StatusOK,
		},
		{
			name: "database and required node ready",
			kaspadEnabled: true, kaspadConnected: true,
			wantStatus: "healthy", wantDB: "connected", wantNode: "connected", wantHTTP: http.StatusOK,
		},
		{
			name: "database unavailable",
			databaseErr: dbFailure,
			wantStatus: "unhealthy", wantDB: "disconnected", wantNode: "disabled", wantHTTP: http.StatusServiceUnavailable,
		},
		{
			name: "required node unavailable",
			kaspadEnabled: true,
			wantStatus: "unhealthy", wantDB: "connected", wantNode: "disconnected", wantHTTP: http.StatusServiceUnavailable,
		},
		{
			name: "database and required node unavailable",
			databaseErr: dbFailure, kaspadEnabled: true,
			wantStatus: "unhealthy", wantDB: "disconnected", wantNode: "disconnected", wantHTTP: http.StatusServiceUnavailable,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			status, dbStatus, nodeStatus, httpStatus := serviceReadiness(test.databaseErr, test.kaspadEnabled, test.kaspadConnected)
			if status != test.wantStatus || dbStatus != test.wantDB || nodeStatus != test.wantNode || httpStatus != test.wantHTTP {
				t.Fatalf("serviceReadiness() = (%q, %q, %q, %d), want (%q, %q, %q, %d)",
					status, dbStatus, nodeStatus, httpStatus,
					test.wantStatus, test.wantDB, test.wantNode, test.wantHTTP)
			}
		})
	}
}
