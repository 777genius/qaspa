import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

export interface BlockSummary {
  hash: string;
  daaScore: number;
  blueScore: number;
  timestamp: string;
  isChainBlock: boolean;
  txCount: number;
  minerAddress?: string;
}

export const useBlocks = (limit = 20) =>
  useQuery({
    queryKey: ["blocks", limit],
    queryFn: async () => {
      const { data } = await api.get(`/blocks?limit=${limit}`);
      return data as BlockSummary[];
    },
    refetchInterval: 5000,
    staleTime: 3000,
  });
