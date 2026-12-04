import { socket, useSocketConnected } from "../api/socket";
import { useEffect, useRef } from "react";

interface UseSocketCommand<T> {
  command: string;
  onReceive?: (data: T) => void;
}

export const useSocketCommand = <T>({ command, onReceive }: UseSocketCommand<T>) => {
  const { connected } = useSocketConnected();

  // Use ref to avoid re-subscribing when callback changes
  const onReceiveRef = useRef(onReceive);
  onReceiveRef.current = onReceive;

  useEffect(() => {
    if (!connected || !command) return;

    socket.emit(command, "");

    const handleResponse = (data: T) => {
      onReceiveRef.current?.(data);
    };

    socket.on(command, handleResponse);
    return () => {
      socket.off(command, handleResponse);
    };
  }, [connected, command]);

  return {};
};
