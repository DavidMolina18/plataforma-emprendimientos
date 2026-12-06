import type { Business } from '../types/business';
import type { MapBusiness } from './map-businesses';

export type BusinessDestination = Pick<Business, 'modality' | 'latitude' | 'longitude' | 'address'>;
export interface DirectionsLinks { google: string; waze: string }

export function mapDestination(row: Pick<MapBusiness, 'modality' | 'lat' | 'lng' | 'address'>): BusinessDestination {
  return { modality: row.modality, latitude: row.lat, longitude: row.lng, address: row.address };
}

export function businessDirections(destination: BusinessDestination): DirectionsLinks | null {
  if (destination.modality === 'ONLINE') return null;
  const { latitude: lat, longitude: lng } = destination;
  if (typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90
    && typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180) {
    return {
      google: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
      waze: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
    };
  }
  const address = destination.address;
  if (!address?.trim()) return null;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`,
    waze: `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`,
  };
}
