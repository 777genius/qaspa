package config

import "testing"

func TestLoadNetworkNameDefaultsToMainnet(t *testing.T) {
	t.Setenv("NETWORK_NAME", "")

	if got := Load().NetworkName; got != "qaspa-mainnet" {
		t.Fatalf("Load().NetworkName = %q, want %q", got, "qaspa-mainnet")
	}
}

func TestLoadUsesConfiguredNetworkName(t *testing.T) {
	t.Setenv("NETWORK_NAME", "qaspa-devnet")

	if got := Load().NetworkName; got != "qaspa-devnet" {
		t.Fatalf("Load().NetworkName = %q, want %q", got, "qaspa-devnet")
	}
}
