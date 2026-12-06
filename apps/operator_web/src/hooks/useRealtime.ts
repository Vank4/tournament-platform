'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

export interface RealtimeEnvelope<T = Record<string, unknown>> {
  event_id: string;
  event_type: string;
  event_version: number;
  aggregate_type: string;
  aggregate_id: string;
  aggregate_version: number;
  occurred_at: string;
  correlation_id: string;
  data: T;
}

export type RealtimeEventHandler<T = any> = (envelope: RealtimeEnvelope<T>) => void;
export type RealtimeGapHandler = (aggregateId: string, expectedVersion: number, receivedVersion: number) => void;

interface UseRealtimeOptions {
  url?: string;
  token?: string;
  autoConnect?: boolean;
  onGap?: RealtimeGapHandler;
}

export function useRealtime(options: UseRealtimeOptions = {}) {
  const {
    url = process.env.NEXT_PUBLIC_REALTIME_URL || 'http://127.0.0.1:3001/realtime',
    token = 'mock-operator-session-token',
    autoConnect = true,
    onGap,
  } = options;

  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'connecting' | 'disconnected'>('disconnected');

  const socketRef = useRef<Socket | null>(null);
  const listenersRef = useRef<Map<string, Set<RealtimeEventHandler>>>(new Map());
  const activeChannelsRef = useRef<Set<string>>(new Set());
  const lastSeenVersionsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!autoConnect) return;

    setConnectionStatus('connecting');

    const socket = io(url, {
      transports: ['websocket'],
      auth: { token },
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      setConnectionStatus('connected');

      // Re-subscribe to all active channels upon reconnect
      activeChannelsRef.current.forEach((channel) => {
        socket.emit('subscribe', { channel });
      });
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      setConnectionStatus('disconnected');
    });

    socket.on('connect_error', () => {
      setIsConnected(false);
      setConnectionStatus('disconnected');
    });

    // Listen to generic realtime_event fan-out
    socket.on('realtime_event', (envelope: RealtimeEnvelope) => {
      if (!envelope || !envelope.event_type) return;

      const { aggregate_id, aggregate_version, event_type } = envelope;

      // Handle monotonic versioning & gap detection
      if (aggregate_id && aggregate_version > 0) {
        const lastVer = lastSeenVersionsRef.current.get(aggregate_id) ?? 0;

        // Drop stale events
        if (lastVer > 0 && aggregate_version <= lastVer) {
          return;
        }

        // Gap detected: trigger recovery callback
        if (lastVer > 0 && aggregate_version > lastVer + 1) {
          onGap?.(aggregate_id, lastVer + 1, aggregate_version);
        }

        lastSeenVersionsRef.current.set(aggregate_id, aggregate_version);
      }

      // Dispatch to event handlers
      const handlers = listenersRef.current.get(event_type);
      if (handlers) {
        handlers.forEach((handler) => handler(envelope));
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [url, token, autoConnect, onGap]);

  const subscribe = useCallback((channel: string) => {
    activeChannelsRef.current.add(channel);
    if (socketRef.current?.connected) {
      socketRef.current.emit('subscribe', { channel });
    }
  }, []);

  const unsubscribe = useCallback((channel: string) => {
    activeChannelsRef.current.delete(channel);
    if (socketRef.current?.connected) {
      socketRef.current.emit('unsubscribe', { channel });
    }
  }, []);

  const onEvent = useCallback((eventType: string, handler: RealtimeEventHandler) => {
    let handlers = listenersRef.current.get(eventType);
    if (!handlers) {
      handlers = new Set();
      listenersRef.current.set(eventType, handlers);
    }
    handlers.add(handler);

    return () => {
      handlers?.delete(handler);
    };
  }, []);

  return {
    isConnected,
    connectionStatus,
    subscribe,
    unsubscribe,
    onEvent,
  };
}
