import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

interface CoinSupplyInfo {
  circulatingSupply: number;
  maxSupply: number;
}

export const useCoinSupply = () =>
  useQuery({
    queryKey: ["coinSupply"],
    queryFn: async () => {
      const { data } = await api.get("/info/coinsupply");
      return data as CoinSupplyInfo;
    },
    refetchInterval: 60000,
  });
