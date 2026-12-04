import { getHashrate, type HashRate } from "../api/qaspa-api-client";
import { useQuery } from "@tanstack/react-query";

export function useHashrate() {
  return useQuery<HashRate>({
    queryKey: ["hashrate"],
    queryFn: getHashrate,
    refetchInterval: 30000, // Refetch every 30 seconds
    staleTime: 15000, // Consider data fresh for 15 seconds
  });
}
