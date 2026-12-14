import { useEffect, useRef, useState } from 'react';

function resolveWsUrl() {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function useWebSocket(onMessage) {
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    let ws = null;
    let reconnectTimer = null;
    let unmounted = false;

    function connect() {
      if (unmounted) return;
      try {
        ws = new WebSocket(resolveWsUrl());

        ws.onopen = () => {
          if (unmounted) return;
          setConnected(true);
          setError(null);
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data);
            onMessageRef.current?.(parsed);
          } catch {
            // Ignore malformed non-JSON messages
          }
        };

        ws.onerror = () => {
          if (unmounted) return;
          setConnected(false);
          setError('WebSocket connection error — attempting reconnect');
        };

        ws.onclose = () => {
          if (unmounted) return;
          setConnected(false);
          reconnectTimer = setTimeout(connect, 2500);
        };
      } catch (err) {
        setConnected(false);
        setError(err.message);
        reconnectTimer = setTimeout(connect, 2500);
      }
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  return { connected, error };
}
