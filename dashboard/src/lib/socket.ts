import { io, type Socket } from 'socket.io-client';
import { API_URL } from './endpoints';

let activeSocket: Socket | null = null;
let activeToken: string | null = null;
const statusListeners = new Set<() => void>();

function notifyStatusListeners() {
  statusListeners.forEach((listener) => listener());
}

export function getSocketBaseUrl(): string {
  const raw = (API_URL || '').replace(/\/+$/, '');
  if (!raw) return window.location.origin;
  try {
    return new URL(raw).origin;
  } catch {
    return window.location.origin;
  }
}

export function connectRealtimeSocket(token: string): Socket {
  if (activeSocket && activeToken === token) {
    if (!activeSocket.connected) {
      activeSocket.connect();
    }
    return activeSocket;
  }

  if (activeSocket) {
    activeSocket.removeAllListeners();
    activeSocket.disconnect();
    activeSocket = null;
  }

  activeToken = token;
  const socket = io(getSocketBaseUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
  });

  socket.on('connect', notifyStatusListeners);
  socket.on('disconnect', notifyStatusListeners);
  socket.on('connect_error', notifyStatusListeners);

  activeSocket = socket;
  notifyStatusListeners();
  return socket;
}

export function disconnectRealtimeSocket(): void {
  if (activeSocket) {
    activeSocket.removeAllListeners();
    activeSocket.disconnect();
    activeSocket = null;
  }
  activeToken = null;
  notifyStatusListeners();
}

export function getRealtimeSocket(): Socket | null {
  return activeSocket;
}

export function isRealtimeConnected(): boolean {
  return Boolean(activeSocket?.connected);
}

export function subscribeSocketStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}
