export const DELIVERY_PRESETS = ['Medellín', 'Envigado', 'Itagüí', 'Bello', 'Sabaneta', 'La Estrella', 'Rionegro', 'Envíos Nacionales'];

export function normalizeZones(zones: string[]): string[] {
  return [...new Set(zones.map((zone) => zone.trim()).filter(Boolean))];
}

export function toggleZone(zones: string[], zone: string): string[] {
  const current = normalizeZones(zones);
  const trimmed = zone.trim();
  return current.includes(trimmed) ? current.filter((value) => value !== trimmed) : normalizeZones([...current, trimmed]);
}
