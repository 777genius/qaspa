import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

interface HalvingInfo {
  nextHalvingTimestamp: number;
  nextHalvingDate: string;
  nextHalvingAmount: number;
}

export const useHalving = () =>
  useQuery({
    queryKey: ["halving"],
    queryFn: async () => {
      const { data } = await api.get("/info/halving");
      return data as HalvingInfo;
    },
  });
