export function formatDistance(meters?: number | null): string | null {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return null;
  return meters < 1000 ? `A ${Math.round(meters / 10) * 10} m` : `A ${(meters / 1000).toFixed(1)} km`;
}
