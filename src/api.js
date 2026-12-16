export const API_URL = import.meta.env.VITE_API_URL || 'https://backend.cafetheaterfestival.nl';

// Na het inloggen bewaren we het sessietoken van de backend, niet de pincode
// (audit BE-S-01, 22-11-2026). Een pincode die een tabblad van vóór die dag
// nog bewaard had, opent sinds 16-12-2026 niets meer: alleen nog opruimen.
const SESSIE_KEY = 'ctfprogrammeur_sessie_v1';
const PINCODE_KEY = 'ctfprogrammeur_pincode_v1';

function lees(sleutel) {
    try { return sessionStorage.getItem(sleutel) || ''; } catch { return ''; }
}
export function isIngelogd() {
    return !!lees(SESSIE_KEY);
}
export function bewaarSessie(sessie) {
    try {
        sessionStorage.setItem(SESSIE_KEY, sessie);
        sessionStorage.removeItem(PINCODE_KEY);
    } catch { /* privévenster zonder opslag */ }
}
export function vergeetSessie() {
    try {
        sessionStorage.removeItem(SESSIE_KEY);
        sessionStorage.removeItem(PINCODE_KEY);
    } catch { /* geen opslag */ }
}

/** De header waarmee de backend weet wie er is: het sessietoken. */
export function authHeaders() {
    const sessie = lees(SESSIE_KEY);
    return sessie ? { 'X-Portaal-Sessie': sessie } : {};
}

// Event als de pincode niet meer geldt (401 met pincode, bijvoorbeeld na
// het roteren in de Controlekamer). App luistert en gaat terug naar het
// inlogscherm, in plaats van tabbladen leeg te laten (audit POR-10).
export const PINCODE_WEG = 'ctf-pincode-weg';

async function request(path, options = {}) {
    const headers = { Accept: 'application/json', ...authHeaders(), ...(options.headers || {}) };
    const ingelogd = isIngelogd();
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${API_URL}${path}`, { ...options, headers });
    if (res.status === 204) return null;
    const ct = res.headers.get('content-type') || '';
    const body = ct.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
        if (res.status === 401 && ingelogd) {
            vergeetSessie();
            window.dispatchEvent(new Event(PINCODE_WEG));
        }
        const err = new Error(body?.message || `HTTP ${res.status}`);
        err.status = res.status;
        err.body = body;
        throw err;
    }
    return body;
}

export const api = {
    // Login met naam + pincode. Bewaart de pincode pas als 'ie klopt.
    login: (name, pincode) => request('/api/programmer/public/login', {
        method: 'POST',
        body: JSON.stringify({ name, pincode }),
    }),
    // Uitloggen trekt het sessietoken in (audit BE-S-01).
    logout: () => request('/api/programmer/public/logout', { method: 'POST' }),
    bundle: () => request('/api/programmer/public/bundle'),
    overview: () => request('/api/programmer/public/overview'),
    maker: (performanceId) => request(`/api/programmer/public/maker/${performanceId}`),
    // Link naar de artiestenomgeving van deze maker in de kijkmodus (alleen lezen).
    kijklink: (performanceId) => request(`/api/programmer/public/maker/${performanceId}/kijklink`, { method: 'POST' }),
    saveTekst: (performanceId, programmeurstekst) => request(`/api/programmer/public/maker/${performanceId}/tekst`, {
        method: 'PUT',
        body: JSON.stringify({ programmeurstekst }),
    }),
    createProposal: (performanceId, data) => request(`/api/programmer/public/maker/${performanceId}/proposals`, {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    deleteProposal: (id) => request(`/api/programmer/public/proposals/${id}`, { method: 'DELETE' }),
    // Meeloopcoach: meegaan met een bezoek van de hoofdbegeleider (of niet).
    meelopen: (id, mee) => request(`/api/programmer/public/proposals/${id}/mee`, { method: 'POST', body: JSON.stringify({ mee }) }),
    // Google Agenda-koppeling.
    calendarStatus: () => request('/api/programmer/public/calendar/status'),
    calendarConnect: () => request(`/api/programmer/public/calendar/connect?return_to=${encodeURIComponent(window.location.origin + window.location.pathname)}`),
    calendarSync: () => request('/api/programmer/public/calendar/sync', { method: 'POST' }),
    calendarAutoSync: (enabled) => request('/api/programmer/public/calendar/auto-sync', { method: 'POST', body: JSON.stringify({ enabled }) }),
    calendarDisconnect: () => request('/api/programmer/public/calendar/disconnect', { method: 'POST' }),
};
