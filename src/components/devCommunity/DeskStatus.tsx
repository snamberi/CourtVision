export function DeskStatus({ error, status, loading, retry }: { error?: string; status?: string; loading?: boolean; retry?: () => void }) {
  if (error) return <div className="cvd-formrow"><p role="alert">{error}</p>{retry && <button onClick={retry}>Retry</button>}</div>;
  if (status || loading) return <p role="status">{status || 'Loading…'}</p>;
  return null;
}
