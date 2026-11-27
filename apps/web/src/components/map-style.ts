import type { StyleSpecification } from 'maplibre-gl';

/** Local style document; only the attributed raster tiles require a provider request. */
export const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'osm-tiles': {
      type: 'raster',
      tiles: [
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      minzoom: 0,
      maxzoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  },
  // Do not set layer maxzoom: its exclusive bound would hide tiles at that zoom.
  layers: [{ id: 'osm-dark-layer', type: 'raster', source: 'osm-tiles', paint: { 'raster-opacity': 1 } }],
};
