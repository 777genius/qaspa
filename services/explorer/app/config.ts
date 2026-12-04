const addressPrefix = import.meta.env.VITE_ADDRESS_PREFIX ?? "qaspa";

export const config = {
  api: {
    // Vite env (available at build time)
    baseUrl: import.meta.env.VITE_API_BASE ?? "https://api.qaspa.org",
    // socket.io URL is usually http(s); transport upgrades to ws automatically
    socketUrl: import.meta.env.VITE_SOCKET_URL ?? "https://api.qaspa.org",
  },
  network: {
    id: import.meta.env.VITE_NETWORK_ID ?? "qaspa-mainnet",
    // Prefixes from crypto/addresses: kaspa/kaspatest/kaspasim/kaspadev + stealth qs/qstest
    addressPrefix,
    stealthPrefix: ["kaspa", "qaspa"].includes(addressPrefix) ? "qs" : "qstest",
  },
  features: {
    stealth: import.meta.env.VITE_ENABLE_STEALTH === "true",
  },
} as const;


