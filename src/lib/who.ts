import { useCallback } from 'react';
import { useApi } from './data';

/** The name of whoever did something. Records hold the email, which stays the same when a name changes. */
export function useWho() {
  const names = useApi<Record<string, string>>('/api/names').data;
  return useCallback((email: string) => names?.[email] ?? (email.includes('@') ? email.split('@')[0] : email), [names]);
}
export type Who = ReturnType<typeof useWho>;
