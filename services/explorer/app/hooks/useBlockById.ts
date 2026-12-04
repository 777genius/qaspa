import { useQuery } from "@tanstack/react-query";
import { api } from "../api/http";

export const useBlockById = (blockId: string) =>
  useQuery({
    queryKey: ["block", { blockId }],
    queryFn: async () => {
      const { data } = await api.get(`/blocks/${blockId}`, { params: { includeColor: true } });
      return data as BlockData;
    },
    enabled: !!blockId,
    retry: false,
  });

export interface BlockData {
  header: {
    version: number;
    hashMerkleRoot: string;
    acceptedIdMerkleRoot: string;
    utxoCommitment: string;
    timestamp: string;
    bits: number;
    nonce: string;
    daaScore: string;
    blueWork: string;
    parents: {
      parentHashes: string[];
    }[];
    blueScore: string;
    pruningPoint: string;
  };
  verboseData: {
    hash: string;
    difficulty: number;
    selectedParentHash: string;
    transactionIds: string[];
    blueScore: string;
    childrenHashes: string[];
    mergeSetBluesHashes: string[];
    mergeSetRedsHashes: string[];
    isChainBlock: boolean;
  };
  extra?: {
    color?: string;
    minerAddress?: string;
    minerInfo?: string;
  };
}
