import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

export const useFeeEstimate = () =>
  useQuery({
    queryKey: ["fee-estimate"],
    queryFn: async () => {
      const { data } = await api.get(`/info/fee-estimate`);
      return data as FeeEstimate;
    },
    retry: false,
  });

interface FeeBucket {
  feeRate: number;
  estimatedSeconds: number;
}

interface FeeEstimate {
  priorityBucket: FeeBucket;
  normalBuckets: FeeBucket[];
  lowBuckets: FeeBucket[];
}
