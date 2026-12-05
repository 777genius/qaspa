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

func TestValidateTrustedProxyCIDRs(t *testing.T) {
	tests := []struct {
		name    string
		cidrs   []string
		wantErr bool
	}{
		{name: "no proxy configuration", cidrs: nil},
		{name: "IPv4 and IPv6 prefixes", cidrs: []string{"10.0.0.0/8", "2001:db8::/32"}},
		{name: "host address without prefix length is rejected", cidrs: []string{"10.0.0.1"}, wantErr: true},
		{name: "invalid prefix", cidrs: []string{"not-a-cidr"}, wantErr: true},
		{name: "invalid entry after valid prefix", cidrs: []string{"10.0.0.0/8", "10.0.0.1/99"}, wantErr: true},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			cfg := &Config{Server: ServerConfig{TrustedProxyCIDRs: test.cidrs}}
			err := cfg.Validate()
			if (err != nil) != test.wantErr {
				t.Fatalf("Validate() error = %v, wantErr %v", err, test.wantErr)
			}
		})
	}
}
