import { config } from "../config";

const API_BASE = config.api.baseUrl;

const DEFAULT_HEADERS = {
  "Cache-Control": "no-cache",
};

export async function getMarketData() {
  try {
    const response = await fetch(`${API_BASE}/info/market-data`, {
      headers: DEFAULT_HEADERS,
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    // Silently fail for market data - non-critical feature
    return null;
  }
}
