'use client';

import { useEffect, useState } from 'react';
import { watchDropClock, type DropMetadata } from './business-drops';

export function useDropClock(rows: DropMetadata[]): number | null {
  // Identical server and first-client render; time-sensitive markup starts after mount.
  const [now, setNow] = useState<number | null>(null);
  const deadlines = JSON.stringify(rows.map((row) => row.active_drop?.expires_at ?? row.active_drop_expires_at ?? null));
  useEffect(() => watchDropClock(
    JSON.parse(deadlines).map((expires_at: string | null) => ({ active_drop_expires_at: expires_at })),
    setNow, window, document,
  ), [deadlines]);
  return now;
}
