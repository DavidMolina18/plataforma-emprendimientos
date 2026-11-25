import type { StyleSpecification } from 'maplibre-gl';

/** Local style document; only the attributed raster tiles require a provider request. */
export const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'carto-dark': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      minzoom: 0,
      maxzoom: 20,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
  },
  // Do not set layer maxzoom: its exclusive bound would hide tiles at that zoom.
  layers: [{ id: 'carto-dark', type: 'raster', source: 'carto-dark' }],
};
