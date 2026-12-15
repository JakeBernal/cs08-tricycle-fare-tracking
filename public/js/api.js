// Browser requests remain on the application's origin in local and hosted environments.
export const SESSION_KEY = 'trifare.session';
export class ApiError extends Error {
    constructor(message, status = 0) { super(message); this.name = 'ApiError'; this.status = status; }
}
export async function apiRequest(path, { method = 'GET', body, authenticated = false, timeoutMs = 15000, expectedSettingsVersion, expectedRevision, idempotencyKey, documentUpload } = {}) {
    if (!path.startsWith('/api/')) throw new Error('An API path is required.');
    const headers = { Accept: 'application/json' };
    if (Number.isSafeInteger(expectedSettingsVersion) && expectedSettingsVersion > 0) headers['If-Match'] = '"' + expectedSettingsVersion + '"';
    if (Number.isSafeInteger(expectedRevision) && expectedRevision > 0) headers['If-Match'] = '"' + expectedRevision + '"';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (documentUpload) {
        if (body !== undefined || !(documentUpload.file instanceof Blob)) throw new Error('One image file is required.');
        headers['Content-Type'] = documentUpload.file.type;
        headers['X-Document-Name'] = encodeURIComponent(documentUpload.file.name);
        headers['X-Synthetic-Evidence'] = String(documentUpload.synthetic === true);
        if(documentUpload.documentType)headers['X-Document-Type']=documentUpload.documentType;
        if (documentUpload.expiresAt) headers['X-Document-Expires'] = documentUpload.expiresAt;
    }
    if (authenticated) {
        try { const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
            if (session?.token) headers.Authorization = 'Bearer ' + session.token;
        } catch { /* Missing or corrupt storage is handled by the protected endpoint. */ }
    }
    let response;
    try {
        response = await fetch(path, { method, headers, body: documentUpload ? documentUpload.file : body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs), cache: 'no-store', credentials: 'same-origin' });
    } catch { throw new ApiError('Unable to reach the server. Check your connection and try again.'); }
    let data;
    try { data = await response.json(); }
    catch { if (response.ok) throw new ApiError('The server returned an unexpected response. Please try again.'); }
    if (response.status === 401) {
        try { sessionStorage.removeItem(SESSION_KEY); } catch { /* Storage may be unavailable. */ }
        if (authenticated) window.location.replace('/login.html?reason=expired');
    }
    if (!response.ok) {
        let message=data?.message || 'The request could not be completed. Please try again.';
        const retry=response.status===429?response.headers.get('Retry-After'):null;
        if(response.status===429&&/^\d+$/.test(retry||'')&&Number(retry)>0&&Number(retry)<=86400){const minutes=Math.ceil(Number(retry)/60);message='Too many attempts. Try again in about '+minutes+' '+(minutes===1?'minute.':'minutes.');}
        throw new ApiError(message,response.status);
    }
    return data;
}
