import { socket, useSocketConnected } from "../api/socket";
import { useEffect, useRef } from "react";

// Use Map for thread-safe reference counting (prevents race conditions)
const roomReferences = new Map<string, number>();

interface UseSocketRoomOptions<T> {
  room: string;
  eventName: string;
  onMessage: (message: T) => void;
}

export const useSocketRoom = <T>({ room, onMessage, eventName }: UseSocketRoomOptions<T>) => {
  const { connected } = useSocketConnected();

  // Use ref to avoid re-subscribing when callback changes
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    const handleMessage = (message: T) => {
      onMessageRef.current(message);
    };

    const currentCount = roomReferences.get(room) || 0;
    roomReferences.set(room, currentCount + 1);
    if (currentCount === 0) {
      socket.emit("join-room", room);
    }
    socket.on(eventName, handleMessage);

    return () => {
      socket.off(eventName, handleMessage);

      const count = roomReferences.get(room) || 1;
      if (count <= 1) {
        roomReferences.delete(room);
        socket.emit("leave-room", room);
      } else {
        roomReferences.set(room, count - 1);
      }
    };
  }, [room, eventName, connected]);

  return { connected };
};
