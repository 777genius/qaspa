import { useSocketRoom } from "./useSocketRoom";
import { useCallback, useState } from "react";

export const useVirtualChainBlueScore = () => {
  const [virtualChainBlueScore, setVirtualChainBlueScore] = useState<number>();

  const handleResponse = useCallback((blueScore: { blueScore: string }) => {
    const parsed = parseInt(blueScore.blueScore, 10);
    if (!isNaN(parsed)) {
      setVirtualChainBlueScore(parsed);
    }
  }, []);

  const { connected } = useSocketRoom({
    room: "bluescore",
    eventName: "bluescore",
    onMessage: handleResponse,
  });

  const isLoading = connected && virtualChainBlueScore === undefined;

  return {
    virtualChainBlueScore,
    isConnected: connected,
    isLoading,
  };
};
