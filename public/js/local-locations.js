// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
export const normalizeLocation = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const validText = (value, maximum) => typeof value === 'string' && value.trim().length > 0 && value.length <= maximum && !/[\u0000-\u001f\u007f]/.test(value);
export function validateLocations(data) {
    if (!Array.isArray(data) || !data.length || data.length > 500) throw new Error('Invalid local directory.');
    const ids = new Set(), queries = new Set();
    for (const place of data) {
        if (!place || typeof place !== 'object' || !validText(place.id, 100) || !/^[a-z0-9-]+$/i.test(place.id) ||
            !['name', 'municipality', 'province', 'category'].every(key => validText(place[key], 150)) ||
            !validText(place.searchQuery, 200) || !Array.isArray(place.aliases) || place.aliases.length > 20 ||
            !place.aliases.every(alias => validText(alias, 200)) || typeof place.geocodingVerified !== 'boolean' ||
            !validText(place.sourceUrl, 500) || !/^\d{4}-\d{2}-\d{2}$/.test(place.sourceReviewedOn) ||
            !Number.isFinite(Date.parse(place.sourceReviewedOn)) || new Date(place.sourceReviewedOn).toISOString().slice(0, 10) !== place.sourceReviewedOn) throw new Error('Invalid local directory entry.');
        const source = new URL(place.sourceUrl);
        if (source.protocol !== 'https:' || source.username || source.password) throw new Error('Invalid directory source.');
        const id = place.id.toLowerCase(), query = normalizeLocation(place.searchQuery);
        if (!query || ids.has(id) || queries.has(query)) throw new Error('Duplicate local directory entry.');
        ids.add(id); queries.add(query);
    }
    return data;
}
// Short, bounded Damerau-Levenshtein comparison; adjacent transpositions cost one edit.
function closeSpelling(a, b, maximum) {
    if (Math.abs(a.length - b.length) > maximum) return false;
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i), earlier;
    for (let i = 1; i <= a.length; i++) {
        const current = [i];
        for (let j = 1; j <= b.length; j++) {
            current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] !== b[j - 1]));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) current[j] = Math.min(current[j], earlier[j - 2] + 1);
        }
        if (Math.min(...current) > maximum) return false;
        earlier = previous; previous = current;
    }
    return previous[b.length] <= maximum;
}
export function matchLocations(locations, text) {
    const query = normalizeLocation(text);
    if (query.length < 2 || query.length > 200) return [];
    const matches = [];
    for (const [index, place] of locations.entries()) {
        const name = normalizeLocation(place.name), aliases = place.aliases.map(normalizeLocation), search = normalizeLocation(place.searchQuery);
        let score = name === query ? 0 : aliases.includes(query) ? 1 : name.startsWith(query) ? 2 : aliases.some(value => value.startsWith(query)) ? 3 : search.startsWith(query) ? 4 : name.includes(query) ? 5 : aliases.some(value => value.includes(query)) ? 6 : search.includes(query) ? 7 : Infinity;
        if (score === Infinity && query.length >= 5 && query.length <= 48) {
            const terms = [name, ...aliases];
            if (!query.includes(' ')) terms.push(...terms.flatMap(value => value.split(' ')));
            if (terms.some(value => closeSpelling(query, value, query.length >= 9 ? 2 : 1))) score = 8;
        }
        if (score !== Infinity) matches.push({ place, score, index });
    }
    return matches.sort((a, b) => a.score - b.score || a.index - b.index).slice(0, 6).map(match => match.place);
}
export function createLocationLoader(fetchFn = globalThis.fetch) {
    let request;
    return () => request ||= (async () => {
        const response = await fetchFn('/data/lingayen-locations.json', { credentials: 'same-origin', signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('Local directory unavailable.');
        return validateLocations(await response.json());
    })();
}
export function createLocationSelection() {
    let selected = null;
    return { select(place) { selected = place; return place.searchQuery; }, invalidate() { selected = null; }, get selected() { return selected; } };
}
