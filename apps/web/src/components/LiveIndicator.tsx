import type { ConnectionState } from '../hooks/useLiveFeed';

const LABEL: Record<ConnectionState, string> = {
  open: 'Live',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  closed: 'Offline',
};

const COLOR: Record<ConnectionState, string> = {
  open: 'var(--success)',
  connecting: 'var(--warning)',
  reconnecting: 'var(--warning)',
  closed: 'var(--text-muted)',
};

export function LiveIndicator({ state }: { state: ConnectionState }) {
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: COLOR[state], fontWeight: 600 }}
      title={`Live feed: ${LABEL[state]}`}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          backgroundColor: COLOR[state],
          boxShadow: state === 'open' ? `0 0 0 3px ${COLOR[state]}33` : 'none',
        }}
      />
      {LABEL[state]}
    </div>
  );
}
