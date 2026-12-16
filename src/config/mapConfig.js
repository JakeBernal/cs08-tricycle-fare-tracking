// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
// Server-only. The single-process synthetic demo uses the documented public
// services when omitted. Never switch providers on an error or retry a search.
export function routeProviderConfig(env = process.env) {
    const staging = env.TRIKE_DEPLOYMENT === 'synthetic-staging';
    const appAgent = 'CS08-Tricycle-Fare-Tracking/1.0';
    const agent = env.NOMINATIM_USER_AGENT?.trim() || (staging ? appAgent : undefined);
    const timeoutMs = Number(env.EXTERNAL_API_TIMEOUT_MS?.trim() || 8000);
    return {
        nominatim: {
            baseUrl: env.NOMINATIM_BASE_URL?.trim() || (staging ? 'https://nominatim.openstreetmap.org' : undefined),
            userAgent: agent,
            timeoutMs
        },
        osrm: {
            baseUrl: env.OSRM_BASE_URL?.trim() || (staging ? 'https://router.project-osrm.org' : undefined),
            userAgent: env.OSRM_USER_AGENT?.trim() || agent || appAgent,
            timeoutMs
        }
    };
}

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
