// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
export const isProduction = () => process.env.NODE_ENV === 'production';
export function blockedDemoIdentity(email, production = isProduction()) {
    return production && typeof email === 'string' && email.trim().toLowerCase().endsWith('@example.invalid');
}
export function runtimeConfig(env = process.env) {
    const production = env.NODE_ENV === 'production';
    const port = Number(env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid server port.');
    const ttl = env.JWT_EXPIRES_IN || '24h';
    // Explicit units prevent jsonwebtoken interpreting numeric strings as milliseconds.
    const match = /^(\d+)(s|m|h|d)$/.exec(ttl);
    const seconds = match && Number(match[1]) * {s:1,m:60,h:3600,d:86400}[match[2]];
    if (!seconds || seconds > 86400) throw new Error('JWT_EXPIRES_IN must be between 1s and 24h with an explicit unit.');
    if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || /replace_with|your[_ -]|change[_ -]?me/i.test(env.JWT_SECRET)) throw new Error('A secure JWT secret is required.');
    if (production && (env.DEMO_ACCOUNTS_REVIEWED !== 'true' || env.DEPLOYMENT_MODE !== 'single-process')) {
        throw new Error('Production requires credential review and explicit single-process deployment acknowledgement.');
    }
    if (production && ((env.WEB_CONCURRENCY && env.WEB_CONCURRENCY !== '1') || (env.NODE_APP_INSTANCE && env.NODE_APP_INSTANCE !== '0'))) throw new Error('Multiple application workers are not supported by in-memory security controls.');
    if (env.DB_SSL && !['true', 'false'].includes(env.DB_SSL)) throw new Error('DB_SSL must be true or false.');
    const proxy = env.TRUST_PROXY || '';
    if (proxy && (proxy === 'true' || /^\d+$/.test(proxy))) throw new Error('TRUST_PROXY must identify trusted proxy addresses or subnets, not a blanket trust setting.');
    return { port, host: env.HOST || (production ? '0.0.0.0' : '127.0.0.1'), jwtTtl: ttl, trustProxy: proxy ? proxy.split(',').map(value => value.trim()) : false };
}
