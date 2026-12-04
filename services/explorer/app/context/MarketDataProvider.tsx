import { getMarketData } from "../api/kaspa-api-client";
import numeral from "numeral";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface MarketData {
  price: number | undefined;
  change24h: string | undefined;
}

export const MarketDataContext = createContext<MarketData | undefined>(undefined);

/**
 * Hook to access market data context.
 * Returns undefined for price/change24h if data is not available.
 */
export const useMarketData = (): MarketData => {
  const context = useContext(MarketDataContext);
  if (context === undefined) {
    // Return safe default if used outside provider
    return { price: undefined, change24h: undefined };
  }
  return context;
};

export const MarketDataProvider = ({ children }: { children: React.ReactNode }) => {
  const [marketData, setMarketData] = useState<MarketData>({
    price: undefined,
    change24h: undefined,
  });

  const updateMarketData = useCallback(async () => {
    const marketDataResp = await getMarketData();
    // Validate that price is actually a number before using it
    const price = marketDataResp?.current_price?.usd;
    if (typeof price === "number" && !isNaN(price)) {
      const change = marketDataResp?.price_change_percentage_24h;
      setMarketData({
        price: price,
        change24h: typeof change === "number" ? numeral(change).format("+0.00") : undefined,
      });
    }
  }, []);

  useEffect(() => {
    updateMarketData().catch((err) => {
      console.warn("Failed to fetch market data:", err);
    });
    const updateInterval = setInterval(() => {
      updateMarketData().catch((err) => {
        console.warn("Failed to update market data:", err);
      });
    }, 60_000);
    return () => {
      clearInterval(updateInterval);
    };
  }, [updateMarketData]);

  return <MarketDataContext.Provider value={marketData}>{children}</MarketDataContext.Provider>;
};
