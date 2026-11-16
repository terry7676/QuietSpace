import {
  CheckInReport,
  CommunityPlaceStatus,
  QuietShiftBroadcast,
  WsCommunityEvent,
} from '../types';

export interface CommunityStateResponse {
  checkIns: CheckInReport[];
  placeStatuses: Record<string, CommunityPlaceStatus>;
  activeClients: number;
  serverTime?: string;
}

export async function fetchCommunityState(): Promise<CommunityStateResponse> {
  const res = await fetch('/api/community/state');
  if (!res.ok) {
    throw new Error('Failed to load live community state.');
  }
  return (await res.json()) as CommunityStateResponse;
}

export async function submitCommunityCheckIn(payload: {
  placeId: string;
  placeName?: string;
  authorName?: string;
  noiseLevel: 'Very quiet' | 'Moderate' | 'Busy';
  tags: string[];
  note: string;
}): Promise<{
  checkIn: CheckInReport;
  placeStatus: CommunityPlaceStatus;
  quietShiftAlert?: QuietShiftBroadcast;
}> {
  const res = await fetch('/api/community/checkins', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    checkIn?: CheckInReport;
    placeStatus?: CommunityPlaceStatus;
    quietShiftAlert?: QuietShiftBroadcast;
    error?: string;
  };
  if (!res.ok || !data.checkIn || !data.placeStatus) {
    throw new Error(data.error || 'Unable to submit check-in.');
  }
  return {
    checkIn: data.checkIn,
    placeStatus: data.placeStatus,
    quietShiftAlert: data.quietShiftAlert,
  };
}

export async function triggerServerQuietShift(payload?: {
  placeId?: string;
  placeName?: string;
}): Promise<{
  checkIn: CheckInReport;
  placeStatus: CommunityPlaceStatus;
  quietShiftAlert?: QuietShiftBroadcast;
}> {
  const res = await fetch('/api/community/broadcast-shift', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  const data = (await res.json()) as {
    checkIn?: CheckInReport;
    placeStatus?: CommunityPlaceStatus;
    quietShiftAlert?: QuietShiftBroadcast;
    error?: string;
  };
  if (!res.ok || !data.checkIn || !data.placeStatus) {
    throw new Error(data.error || 'Unable to broadcast live shift.');
  }
  return {
    checkIn: data.checkIn,
    placeStatus: data.placeStatus,
    quietShiftAlert: data.quietShiftAlert,
  };
}

export function connectCommunitySocket(handlers: {
  onEvent: (event: WsCommunityEvent) => void;
  onStatusChange?: (status: 'connecting' | 'connected' | 'reconnecting') => void;
}): () => void {
  let socket: WebSocket | null = null;
  let closedByCaller = false;
  let reconnectTimer: number | null = null;
  let pingTimer: number | null = null;
  let attempt = 0;

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const connect = () => {
    if (closedByCaller || typeof window === 'undefined') return;
    handlers.onStatusChange?.(attempt === 0 ? 'connecting' : 'reconnecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      socket = new WebSocket(wsUrl);
    } catch {
      scheduleReconnect();
      return;
    }

    socket.onopen = () => {
      attempt = 0;
      handlers.onStatusChange?.('connected');
      pingTimer = window.setInterval(() => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    socket.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as WsCommunityEvent | { type: 'pong' };
        if (parsed && parsed.type !== 'pong') {
          handlers.onEvent(parsed);
        }
      } catch {
        // Ignore malformed frames
      }
    };

    socket.onclose = () => {
      clearTimers();
      if (!closedByCaller) {
        scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect
    };
  };

  const scheduleReconnect = () => {
    if (closedByCaller) return;
    handlers.onStatusChange?.('reconnecting');
    const delayMs = Math.min(10000, 1000 * Math.pow(1.6, attempt));
    attempt += 1;
    reconnectTimer = window.setTimeout(connect, delayMs);
  };

  connect();

  return () => {
    closedByCaller = true;
    clearTimers();
    if (socket) {
      try {
        socket.close();
      } catch {
        // Ignore close errors
      }
    }
  };
}
