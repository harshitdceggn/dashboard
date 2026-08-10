import { useEffect, useRef, useState } from 'react';
import type { LiveFeedServerMessage, Transaction } from '@payflow/shared';
import { wsUrl } from '../api/client';

export type ConnectionState = 'connecting' | 'open' | 'closed' | 'reconnecting';

interface UseLiveFeedOptions {
  paymentMethod?: string;
  onTransaction: (txn: Transaction) => void;
  enabled?: boolean;
}

const MAX_BACKOFF_MS = 15_000;

/**
 * WebSocket client for the live transaction feed with exponential backoff
 * reconnect - a dashboard that silently stops updating after one dropped
 * connection is worse than one that never had live data, so reconnection
 * is not optional here.
 */
export function useLiveFeed({ paymentMethod, onTransaction, enabled = true }: UseLiveFeedOptions) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const socketRef = useRef<WebSocket | null>(null);
  const attemptRef = useRef(0);
  const onTransactionRef = useRef(onTransaction);
  // Keep the "latest callback" ref in sync via an effect rather than
  // mutating it during render - mutating refs mid-render is unsafe under
  // concurrent rendering (React can render a component multiple times
  // before committing).
  useEffect(() => {
    onTransactionRef.current = onTransaction;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    function connect() {
      setConnectionState(attemptRef.current === 0 ? 'connecting' : 'reconnecting');
      const socket = new WebSocket(wsUrl('/api/live'));
      socketRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        attemptRef.current = 0;
        setConnectionState('open');
        socket.send(JSON.stringify({ type: 'subscribe', payload: { paymentMethod } }));
      };

      socket.onmessage = (event) => {
        try {
          const msg: LiveFeedServerMessage = JSON.parse(event.data);
          if (msg.type === 'transaction') onTransactionRef.current(msg.payload);
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        setConnectionState('closed');
        const delay = Math.min(1000 * 2 ** attemptRef.current, MAX_BACKOFF_MS);
        attemptRef.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      socketRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paymentMethod change resubscribes via message, not reconnect
  }, [enabled]);

  // Re-subscribe in place when the payment method filter changes, without
  // tearing down the socket.
  useEffect(() => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'subscribe', payload: { paymentMethod } }));
    }
  }, [paymentMethod]);

  return { connectionState };
}
