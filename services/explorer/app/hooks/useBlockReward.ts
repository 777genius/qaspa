import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

interface BlockRewardInfo {
  blockreward: string;
}

export const useBlockReward = () =>
  useQuery({
    staleTime: 60000,
    queryKey: ["blockReward"],
    queryFn: async () => {
      const { data } = await api.get("/info/blockreward");
      return data as BlockRewardInfo;
    },
  });
