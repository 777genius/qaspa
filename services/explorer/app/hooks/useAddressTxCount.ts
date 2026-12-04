import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

export const useAddressTxCount = (address: string) =>
  useQuery({
    queryKey: ["txCount", { address }],
    queryFn: async () => {
      const { data } = await api.get(`/addresses/${address}/transactions-count`);
      return data as TxCount;
    },
    enabled: !!address,
  });

interface TxCount {
  total: number;
  limit_exceeded: boolean;
}
