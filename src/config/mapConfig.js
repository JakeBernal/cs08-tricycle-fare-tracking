// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
// Only explicitly public tile configuration leaves the server. No provider secrets.
export function publicMapConfig(env = process.env) {
    const tileUrl = env.MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attributionUrl = env.MAP_TILE_ATTRIBUTION_URL || 'https://www.openstreetmap.org/copyright';
    if (!tileUrl.startsWith('https://') || !['{z}', '{x}', '{y}'].every(part => tileUrl.includes(part)) ||
        !attributionUrl.startsWith('https://')) {
        throw new Error('Invalid public map configuration.');
    }
    return {
        tileUrl,
        attributionText: env.MAP_TILE_ATTRIBUTION_TEXT || 'OpenStreetMap contributors',
        attributionUrl,
        maxZoom: 19,
        center: [16.02182, 120.23194],
        zoom: 14
    };
}
