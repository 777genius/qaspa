import { useEffect, useState, useCallback, useRef } from "react";
import {
  socket,
  joinRoom,
  leaveRoom,
  onNewBlock,
  onStealthStats,
  requestLastBlocks,
  onLastBlocks,
  type BlockAddedEvent,
  type StealthStatsEvent,
} from "../api/socket";

interface UseRealtimeBlocksOptions {
  maxBlocks?: number;
  includeStealthStats?: boolean;
  onNewBlock?: (block: BlockAddedEvent) => void;
  onStealthStats?: (stats: StealthStatsEvent) => void;
}

interface RealtimeBlocksState {
  blocks: BlockAddedEvent[];
  stealthStats: StealthStatsEvent | null;
  isConnected: boolean;
  blockCount: number;
  avgBlockTime: number;
  totalStealthOutputs: number;
}

export function useRealtimeBlocks(options: UseRealtimeBlocksOptions = {}) {
  const {
    maxBlocks = 50,
    includeStealthStats = false,
    onNewBlock: onNewBlockCallback,
    onStealthStats: onStealthStatsCallback,
  } = options;

  const [state, setState] = useState<RealtimeBlocksState>({
    blocks: [],
    stealthStats: null,
    isConnected: false,
    blockCount: 0,
    avgBlockTime: 0,
    totalStealthOutputs: 0,
  });

  const startTimeRef = useRef(Date.now());

  // Store callbacks in refs to avoid re-subscriptions when callbacks change
  const onNewBlockRef = useRef(onNewBlockCallback);
  const onStealthStatsRef = useRef(onStealthStatsCallback);

  useEffect(() => {
    onNewBlockRef.current = onNewBlockCallback;
    onStealthStatsRef.current = onStealthStatsCallback;
  }, [onNewBlockCallback, onStealthStatsCallback]);

  useEffect(() => {
    const handleConnect = () => {
      setState((prev) => ({ ...prev, isConnected: true }));
    };

    const handleDisconnect = () => {
      setState((prev) => ({ ...prev, isConnected: false }));
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    // Check initial state
    if (socket.connected) {
      setState((prev) => ({ ...prev, isConnected: true }));
    }

    // Join blocks room
    joinRoom("blocks");

    // Request last blocks on connection
    requestLastBlocks();

    // Handle last blocks
    const unsubLastBlocks = onLastBlocks((blocks) => {
      setState((prev) => ({
        ...prev,
        blocks: blocks.slice(0, maxBlocks),
      }));
    });

    // Subscribe to new blocks
    const unsubNewBlock = onNewBlock((event) => {
      setState((prev) => {
        const now = Date.now();
        const elapsed = (now - startTimeRef.current) / 1000;
        const newBlockCount = prev.blockCount + 1;

        return {
          ...prev,
          blocks: [event, ...prev.blocks].slice(0, maxBlocks),
          blockCount: newBlockCount,
          avgBlockTime: elapsed > 0 ? newBlockCount / elapsed : 0,
          totalStealthOutputs:
            prev.totalStealthOutputs + (event.stealthOutputCount || 0),
        };
      });

      onNewBlockRef.current?.(event);
    });

    // Handle stealth stats if enabled
    let unsubStealthStats: (() => void) | undefined;
    if (includeStealthStats) {
      joinRoom("stealth");

      unsubStealthStats = onStealthStats((stats) => {
        setState((prev) => ({
          ...prev,
          stealthStats: stats,
        }));

        onStealthStatsRef.current?.(stats);
      });
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      unsubNewBlock();
      unsubLastBlocks();
      leaveRoom("blocks");

      if (unsubStealthStats) {
        unsubStealthStats();
        leaveRoom("stealth");
      }
    };
  }, [maxBlocks, includeStealthStats]);

  // Derived data
  const recentTransactions = state.blocks
    .flatMap((block) => block.txs)
    .slice(0, 20);

  const recentStealthOutputs = state.blocks
    .filter((block) => (block.stealthOutputCount || 0) > 0)
    .slice(0, 10);

  return {
    ...state,
    recentTransactions,
    recentStealthOutputs,
  };
}

export function useStealthStats() {
  const [stats, setStats] = useState<StealthStatsEvent | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    if (socket.connected) {
      setIsConnected(true);
    }

    joinRoom("stealth");

    const unsubStealthStats = onStealthStats((event) => {
      setStats(event);
    });

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      unsubStealthStats();
      leaveRoom("stealth");
    };
  }, []);

  return { stats, isConnected };
}
