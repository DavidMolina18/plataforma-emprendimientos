'use client';

import { useEffect, useRef } from 'react';
import { recordProfileVisit } from './profile-telemetry';

export function ProfileTelemetry({ businessId, referral }: { businessId: string; referral: string | null }) {
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    recordProfileVisit(recorded, businessId, referral);
  }, [businessId, referral]);
  return null;
}
