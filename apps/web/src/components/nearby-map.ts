import type { NearbyRadius, UserLocation } from '../lib/nearby-businesses';
import type { ExplorerState } from './map-explorer';

export interface NearbyMapInput { location: UserLocation; radiusKm: NearbyRadius; state: ExplorerState }

/** Great-circle destination points, not screen-space or latitude-scaled approximations. */
export function radiusCircle(location: UserLocation, radiusKm: NearbyRadius) {
  const coordinates: number[][] = [];
  if (radiusKm !== null) {
    const latitude = location.lat * Math.PI / 180;
    const longitude = location.lng * Math.PI / 180;
    const angle = radiusKm / 6371.0088;
    for (let index = 0; index < 64; index++) {
      const bearing = index * 2 * Math.PI / 64;
      const lat = Math.asin(Math.sin(latitude) * Math.cos(angle) + Math.cos(latitude) * Math.sin(angle) * Math.cos(bearing));
      const lng = longitude + Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(latitude), Math.cos(angle) - Math.sin(latitude) * Math.sin(lat));
      coordinates.push([lng * 180 / Math.PI, lat * 180 / Math.PI]);
    }
    coordinates.push([...coordinates[0]]);
  }
  return { type: 'FeatureCollection' as const, features: radiusKm === null ? [] : [{ type: 'Feature' as const,
    properties: {}, geometry: { type: 'Polygon' as const, coordinates: [coordinates] } }] };
}
