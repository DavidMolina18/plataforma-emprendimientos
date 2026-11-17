import type { Business } from '../types/business';
import { normalizeZones } from './delivery-zones';
import type { LocationValue } from './location-picker';

export type Modality = 'PHYSICAL' | 'HYBRID' | 'ONLINE';
export type LocationDraft = { modality: Modality; location: LocationValue; zones: string[] };

export function locationDraft(business: Business): LocationDraft {
  return {
    modality: business.modality ?? 'PHYSICAL',
    location: { latitude: business.latitude ?? null, longitude: business.longitude ?? null, address: business.address ?? '' },
    zones: [...(business.delivery_zones ?? [])],
  };
}

export function locationPayload(draft: LocationDraft) {
  const online = draft.modality === 'ONLINE';
  return {
    modality: draft.modality,
    latitude: online ? null : draft.location.latitude,
    longitude: online ? null : draft.location.longitude,
    address: online ? null : draft.location.address.trim() || null,
    deliveryZones: draft.modality === 'PHYSICAL' ? [] : normalizeZones(draft.zones),
  };
}

/** General editing must preserve even legacy stored spatial fields, not normalize by mode. */
export function storedSpatialPayload(business: Business) {
  return {
    modality: business.modality ?? 'PHYSICAL', latitude: business.latitude ?? null,
    longitude: business.longitude ?? null, address: business.address ?? null,
    deliveryZones: [...(business.delivery_zones ?? [])],
  };
}

/** A modal lifetime owns its mutation. Closing, business/session changes invalidate late results. */
export function createLocationSaveScope() {
  const controller = new AbortController();
  let busy = false;
  return {
    get active() { return !controller.signal.aborted; },
    async save<T>(write: (signal: AbortSignal) => Promise<T>, accept: (result: T) => void): Promise<boolean> {
      if (busy || controller.signal.aborted) return false;
      busy = true;
      try {
        const result = await write(controller.signal);
        if (controller.signal.aborted) return false;
        accept(result);
        return true;
      } catch (error) {
        if (controller.signal.aborted) return false;
        throw error;
      } finally { busy = false; }
    },
    dispose() { controller.abort(); },
  };
}
