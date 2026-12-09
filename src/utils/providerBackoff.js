// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
export function retryDelay(response, now = Date.now()) {
    const value = response.headers?.get('retry-after');
    const milliseconds = value && /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
    return Number.isFinite(milliseconds) ? Math.min(3600000, Math.max(60000, milliseconds)) : 60000;
}
