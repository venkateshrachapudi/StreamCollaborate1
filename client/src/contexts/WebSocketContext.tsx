import { createContext, useContext, useRef, useEffect, useState, useCallback, useMemo } from 'react';

export interface WebSocketMessage {
  type: string;
  [key: string]: any;
}

interface WebSocketContextType {
  isConnected: boolean;
  sendMessage: (message: WebSocketMessage) => void;
  subscribe: (callback: (message: WebSocketMessage) => void) => () => void;
}

const WebSocketContext = createContext<WebSocketContextType | null>(null);

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const subscribersRef = useRef<Set<(message: WebSocketMessage) => void>>(new Set());
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);

  const wsUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    // Ensure we have a valid host, fallback to current host if needed
    const validHost = host && host !== 'undefined' ? host : window.location.hostname + ':' + (window.location.port || '80');
    return `${protocol}//${validHost}/ws`;
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN ||
        wsRef.current?.readyState === WebSocket.CONNECTING) {
      return;
    }

    // Debug logging to understand URL construction
    console.log('WebSocket connection details:', {
      protocol: window.location.protocol,
      host: window.location.host,
      wsUrl
    });

    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      console.log('WebSocket connected');
      setIsConnected(true);
      reconnectAttempts.current = 0;

      // Clear any pending reconnect timeout
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };

    // Synchronize state from actual socket readyState (fixes HMR/remount desync)
    if (socket.readyState === WebSocket.OPEN) {
      setIsConnected(true);
    }

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);

        // Broadcast to all subscribers
        subscribersRef.current.forEach(callback => {
          try {
            callback(message);
          } catch (error) {
            console.error('Error in WebSocket message callback:', error);
          }
        });
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    socket.onclose = (event) => {
      console.log('WebSocket disconnected', event.code, event.reason);
      setIsConnected(false);

      // Attempt reconnection with exponential backoff
      if (!event.wasClean && reconnectAttempts.current < 5) {
        const delay = Math.pow(2, reconnectAttempts.current) * 1000 + Math.random() * 1000;
        reconnectAttempts.current++;

        console.log(`Attempting to reconnect in ${delay}ms... (attempt ${reconnectAttempts.current})`);

        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      }
    };

    socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    wsRef.current = socket;
  }, [wsUrl]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }

      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  const sendMessage = useCallback((message: WebSocketMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      console.warn('WebSocket not connected - message queued for retry');

      // Retry after a short delay if connection is being established
      if (wsRef.current?.readyState === WebSocket.CONNECTING) {
        setTimeout(() => sendMessage(message), 100);
      }
    }
  }, []);

  const subscribe = useCallback((callback: (message: WebSocketMessage) => void) => {
    subscribersRef.current.add(callback);

    return () => {
      subscribersRef.current.delete(callback);
    };
  }, []);

  const contextValue: WebSocketContextType = {
    isConnected,
    sendMessage,
    subscribe,
  };

  return (
    <WebSocketContext.Provider value={contextValue}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocketContext() {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocketContext must be used within a WebSocketProvider');
  }
  return context;
}