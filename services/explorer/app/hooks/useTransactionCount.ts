import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

// Maximum days to look back for transaction count data
const MAX_LOOKBACK_DAYS = 30;

export const useTransactionCount = () =>
  useQuery({
    queryKey: ["transactionCount", {}],
    queryFn: async () => {
      const fetchForDate = async (date: string, depth: number = 0): Promise<TransactionCount[]> => {
        // Prevent infinite recursion
        if (depth >= MAX_LOOKBACK_DAYS) {
          return [];
        }

        try {
          const { data } = await api.get<TransactionCount | TransactionCount[]>(`/transactions/count/${date}`);

          // Handle both array and object responses from API
          if (data) {
            if (Array.isArray(data) && data.length > 0) {
              return data;
            }
            // API returns single object - wrap in array
            if (!Array.isArray(data) && (data as TransactionCount).coinbase !== undefined) {
              return [data as TransactionCount];
            }
          }

          // If no data, try previous day with depth limit
          const previousDay = new Date(date);
          previousDay.setDate(previousDay.getDate() - 1);
          const formattedPreviousDay = previousDay.toISOString().split("T")[0];

          return fetchForDate(formattedPreviousDay, depth + 1);
        } catch {
          // On error, return empty array instead of crashing
          return [];
        }
      };

      const initialDate = new Date().toISOString().split("T")[0];
      return fetchForDate(initialDate);
    },
  });

export interface TransactionCount {
  timestamp: number;
  dateTime: string;
  coinbase: number;
  regular: number;
}
