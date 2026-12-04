import { getTransactionCountHistory, type TransactionCountHistory } from "../api/qaspa-api-client";
import { useQuery } from "@tanstack/react-query";

export function useTransactionVolumeHistory(days = 30) {
  return useQuery<TransactionCountHistory>({
    queryKey: ["transactionVolumeHistory", days],
    queryFn: () => getTransactionCountHistory(days),
    staleTime: 60 * 60 * 1000, // Consider data fresh for 1 hour
    gcTime: 2 * 60 * 60 * 1000, // Keep in cache for 2 hours
  });
}
