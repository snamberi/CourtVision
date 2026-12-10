import { useEffect, useState } from 'react';
import { deskOwner } from '../../cloud/communityDesk';

export function deskError(error: unknown): string {
  return error instanceof Error ? error.message : 'The request could not be completed.';
}

export function useDeskQuery<T>(operation: string, data: Record<string, unknown> = {}, refresh = 0) {
  const [result, setResult] = useState<{ key: string; value: T } | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const params = JSON.stringify(data);
  const key = operation + params;
  useEffect(() => {
    let active = true;
    setError('');
    void deskOwner<T>(operation, JSON.parse(params) as Record<string, unknown>).then(value => {
      if (active) setResult({ key, value });
    }, problem => { if (active) setError(deskError(problem)); });
    return () => { active = false; };
  }, [operation, params, key, refresh, revision]);
  return { value: result?.key === key ? result.value : null, error, reload: () => setRevision(n => n + 1) };
}

export function useDeskAction(refresh: () => void) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  async function run(operation: string, data: Record<string, unknown>, message: string) {
    if (busy) return false;
    setBusy(true);
    setStatus('');
    setError('');
    try {
      await deskOwner(operation, data);
      setStatus(message);
      refresh();
      return true;
    } catch (problem) {
      setError(deskError(problem));
      return false;
    } finally { setBusy(false); }
  }
  return { busy, status, error, run };
}
