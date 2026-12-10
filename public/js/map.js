// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
export async function createRouteMap(element, status, { historical = false } = {}) {
    let map, layer, tiles, observer;
    const unavailable = { clear() {}, show() {}, resize() {} };
    try {
        const config = await apiRequest('/api/map/config');
        if (!window.L) throw new Error('The map library could not load. Fare details remain available.');
        if (!config.tileUrl?.startsWith('https://') || !config.attributionUrl?.startsWith('https://')) throw new Error('Map configuration is unavailable.');
        const L = window.L;
        map = L.map(element, { scrollWheelZoom: false }).setView(config.center, config.zoom);
        layer = L.featureGroup().addTo(map);
        const attribution = document.createElement('a');
        attribution.href = config.attributionUrl; attribution.textContent = config.attributionText;
        attribution.target = '_blank'; attribution.rel = 'noopener';
        tiles = L.tileLayer(config.tileUrl, {
            maxZoom: config.maxZoom, attribution: attribution.outerHTML,
            updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 0
        });
        let failed = false;
        tiles.on('tileerror', () => { failed = true; status.textContent = historical ? 'Street map tiles are unavailable. Stored route geometry and historical record details remain available.' : 'Street map tiles are unavailable. Any calculated route is still shown; fare details remain available below.'; });
        tiles.on('loading', () => { failed = false; });
        tiles.on('load', () => { if (!failed) status.textContent = historical ? 'Stored route geometry. Drag to explore; use + / - to zoom.' : 'Drag to explore. Use + / - to zoom. A route appears after calculation.'; });
        tiles.addTo(map);
        status.textContent = 'Loading street map tiles...';
        observer = new ResizeObserver(() => map.invalidateSize({ pan: false })); observer.observe(element);
        window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
        return {
            resize() { map.invalidateSize({ pan: false }); },
            clear(reset = false) { layer.clearLayers(); if (reset) map.setView(config.center, config.zoom); },
            show(route) {
                layer.clearLayers();
                L.geoJSON(route.route_geometry, { style: { color: '#B63770', weight: 5, opacity: .95 } }).addTo(layer);
                for (const [key, label, color] of [['origin','A','#50356D'],['destination','B','#B63770']]) {
                    const point = route[key];
                    const popup = document.createElement('span'); popup.textContent = label + ': ' + point.name;
                    const icon = L.divIcon({ className: 'route-pin', html: '<span style="background:' + color + '">' + label + '</span>', iconSize: [32,32], iconAnchor: [16,16] });
                    L.marker([point.lat, point.lon], { icon, title: label + ': ' + point.name, alt: label === 'A' ? 'Origin' : 'Destination' }).bindPopup(popup).addTo(layer);
                }
                map.invalidateSize({ pan: false }); map.fitBounds(layer.getBounds(), { padding: [32,32], maxZoom: 16 });
            }
        };
    } catch (error) {
        observer?.disconnect(); map?.remove(); status.textContent = error.message + (historical ? ' Historical record details remain available.' : ' You can still calculate and read fare details.');
        element.classList.add('map-unavailable'); element.textContent = 'Interactive map unavailable';
        return unavailable;
    }
}
