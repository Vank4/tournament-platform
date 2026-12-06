import 'dart:async';
import 'package:flutter/foundation.dart';
// ignore: library_prefixes
import 'package:socket_io_client/socket_io_client.dart' as IO;

/// Authoritative realtime event envelope matching System Spec v2.5 Section 24.2
class RealtimeEnvelope {
  final String eventId;
  final String eventType;
  final int eventVersion;
  final String aggregateType;
  final String aggregateId;
  final int aggregateVersion;
  final String occurredAt;
  final String correlationId;
  final Map<String, dynamic> data;

  const RealtimeEnvelope({
    required this.eventId,
    required this.eventType,
    required this.eventVersion,
    required this.aggregateType,
    required this.aggregateId,
    required this.aggregateVersion,
    required this.occurredAt,
    required this.correlationId,
    required this.data,
  });

  factory RealtimeEnvelope.fromJson(Map<String, dynamic> json) {
    return RealtimeEnvelope(
      eventId: json['event_id'] as String? ?? '',
      eventType: json['event_type'] as String? ?? '',
      eventVersion: (json['event_version'] as num?)?.toInt() ?? 1,
      aggregateType: json['aggregate_type'] as String? ?? '',
      aggregateId: json['aggregate_id'] as String? ?? '',
      aggregateVersion: (json['aggregate_version'] as num?)?.toInt() ?? 0,
      occurredAt: json['occurred_at'] as String? ?? '',
      correlationId: json['correlation_id'] as String? ?? '',
      data: json['data'] is Map ? Map<String, dynamic>.from(json['data'] as Map) : {},
    );
  }
}

typedef RealtimeEventCallback = void Function(RealtimeEnvelope event);
typedef RealtimeGapCallback = void Function(String aggregateId, int expectedVersion, int receivedVersion);

/// Interface for Realtime Client enabling effortless testing and live socket communication
abstract class IRealtimeClient {
  bool get isConnected;
  Stream<bool> get connectionStateStream;

  void connect({required String token, String? url});
  void disconnect();
  void subscribe(String channel);
  void unsubscribe(String channel);
  void addListener(String eventType, RealtimeEventCallback callback);
  void removeListener(String eventType, RealtimeEventCallback callback);
  void setGapCallback(RealtimeGapCallback? callback);
}

/// Socket.io implementation of Tournament Platform Realtime Client
class SocketIoRealtimeClient implements IRealtimeClient {
  IO.Socket? _socket;
  final Map<String, Set<RealtimeEventCallback>> _listeners = {};
  final Set<String> _subscribedChannels = {};
  final Map<String, int> _lastSeenVersions = {};
  RealtimeGapCallback? _gapCallback;

  final StreamController<bool> _connectionStateController = StreamController<bool>.broadcast();

  @override
  bool get isConnected => _socket?.connected ?? false;

  @override
  Stream<bool> get connectionStateStream => _connectionStateController.stream;

  @override
  void setGapCallback(RealtimeGapCallback? callback) {
    _gapCallback = callback;
  }

  @override
  void connect({
    required String token,
    String? url,
  }) {
    disconnect();

    final serverUrl = url ?? 'http://127.0.0.1:3001/realtime';

    try {
      _socket = IO.io(
        serverUrl,
        IO.OptionBuilder()
            .setTransports(['websocket'])
            .disableAutoConnect()
            .setAuth({'token': token})
            .build(),
      );

      _socket?.onConnect((_) {
        debugPrint('[RealtimeClient] Connected to $serverUrl');
        _connectionStateController.add(true);

        // Re-subscribe to channels upon reconnect (Spec v2.5 Section 25.2)
        for (final channel in _subscribedChannels) {
          _socket?.emit('subscribe', {'channel': channel});
        }
      });

      _socket?.onDisconnect((_) {
        debugPrint('[RealtimeClient] Disconnected');
        _connectionStateController.add(false);
      });

      _socket?.onConnectError((err) {
        debugPrint('[RealtimeClient] Connect error: $err');
        _connectionStateController.add(false);
      });

      // Generic realtime event listener
      _socket?.on('realtime_event', (raw) {
        if (raw is Map) {
          _handleIncomingEvent(RealtimeEnvelope.fromJson(Map<String, dynamic>.from(raw)));
        }
      });

      _socket?.connect();
    } catch (e) {
      debugPrint('[RealtimeClient] Socket initialization failed: $e');
      _connectionStateController.add(false);
    }
  }

  void _handleIncomingEvent(RealtimeEnvelope envelope) {
    final aggregateId = envelope.aggregateId;
    final version = envelope.aggregateVersion;

    if (aggregateId.isNotEmpty && version > 0) {
      final lastVersion = _lastSeenVersions[aggregateId] ?? 0;

      // 1. Stale event check: drop if older or equal to last seen
      if (lastVersion > 0 && version <= lastVersion) {
        debugPrint('[RealtimeClient] Dropping stale event ${envelope.eventType} (v$version <= v$lastVersion)');
        return;
      }

      // 2. Gap detection: if more than 1 version ahead, trigger REST refetch callback!
      if (lastVersion > 0 && version > lastVersion + 1) {
        debugPrint('[RealtimeClient] Version GAP detected for $aggregateId (v$lastVersion -> v$version)');
        _gapCallback?.call(aggregateId, lastVersion + 1, version);
      }

      _lastSeenVersions[aggregateId] = version;
    }

    // Dispatch to registered event listeners
    final callbacks = _listeners[envelope.eventType];
    if (callbacks != null) {
      for (final cb in List.from(callbacks)) {
        cb(envelope);
      }
    }
  }

  @override
  void subscribe(String channel) {
    _subscribedChannels.add(channel);
    if (isConnected) {
      _socket?.emit('subscribe', {'channel': channel});
    }
  }

  @override
  void unsubscribe(String channel) {
    _subscribedChannels.remove(channel);
    if (isConnected) {
      _socket?.emit('unsubscribe', {'channel': channel});
    }
  }

  @override
  void addListener(String eventType, RealtimeEventCallback callback) {
    _listeners.putIfAbsent(eventType, () => <RealtimeEventCallback>{}).add(callback);
  }

  @override
  void removeListener(String eventType, RealtimeEventCallback callback) {
    _listeners[eventType]?.remove(callback);
  }

  @override
  void disconnect() {
    _socket?.dispose();
    _socket = null;
    _connectionStateController.add(false);
  }

  /// Helper for unit test simulation
  @visibleForTesting
  void simulateEvent(RealtimeEnvelope envelope) {
    _handleIncomingEvent(envelope);
  }
}

/// Mock client for Flutter widget & unit tests
class MockRealtimeClient implements IRealtimeClient {
  bool _connected = false;
  final StreamController<bool> _controller = StreamController<bool>.broadcast();
  final Map<String, Set<RealtimeEventCallback>> _listeners = {};
  final Set<String> _channels = {};
  RealtimeGapCallback? _gapCallback;
  final Map<String, int> _lastVersions = {};

  @override
  bool get isConnected => _connected;

  @override
  Stream<bool> get connectionStateStream => _controller.stream;

  @override
  void connect({required String token, String? url}) {
    _connected = true;
    _controller.add(true);
  }

  @override
  void disconnect() {
    _connected = false;
    _controller.add(false);
  }

  @override
  void subscribe(String channel) {
    _channels.add(channel);
  }

  @override
  void unsubscribe(String channel) {
    _channels.remove(channel);
  }

  @override
  void addListener(String eventType, RealtimeEventCallback callback) {
    _listeners.putIfAbsent(eventType, () => <RealtimeEventCallback>{}).add(callback);
  }

  @override
  void removeListener(String eventType, RealtimeEventCallback callback) {
    _listeners[eventType]?.remove(callback);
  }

  @override
  void setGapCallback(RealtimeGapCallback? callback) {
    _gapCallback = callback;
  }

  void emit(RealtimeEnvelope event) {
    final lastVer = _lastVersions[event.aggregateId] ?? 0;
    if (lastVer > 0 && event.aggregateVersion > lastVer + 1) {
      _gapCallback?.call(event.aggregateId, lastVer + 1, event.aggregateVersion);
    }
    _lastVersions[event.aggregateId] = event.aggregateVersion;

    final list = _listeners[event.eventType];
    if (list != null) {
      for (final cb in List.from(list)) {
        cb(event);
      }
    }
  }

  Set<String> get subscribedChannels => Set.unmodifiable(_channels);
}
