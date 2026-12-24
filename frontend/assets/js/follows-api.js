(() => {
    if (window.FollowsApi) return;

    const API_ORIGIN = (
        window.resolveApiOrigin
            ? window.resolveApiOrigin()
            : (window.API_ORIGIN || (['localhost', '127.0.0.1'].includes(window.location.hostname)
                ? 'http://localhost:3000'
                : 'https://api.mikhangduong.id.vn'))
    ).replace(/\/+$/, '');

    const inFlightToggles = new Map();

    function getAuthHeaders(extra = {}) {
        const headers = { ...extra };
        const token = window.AuthSession?.getToken?.();
        if (token && !headers.Authorization) {
            headers.Authorization = `Bearer ${token}`;
        }
        return headers;
    }

    async function requestFollow(path, options = {}) {
        const url = `${API_ORIGIN}${path}`;
        const init = {
            credentials: 'include',
            ...options,
            headers: getAuthHeaders(options.headers || {})
        };

        if (typeof window.AuthSession?.authFetch === 'function') {
            return window.AuthSession.authFetch(url, init);
        }
        return fetch(url, init);
    }

    async function getStats(authorId) {
        const res = await requestFollow(`/follows/${encodeURIComponent(authorId)}/stats`, {
            method: 'GET'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
        return data?.data || data;
    }

    async function getBatchStats(authorIds = []) {
        const ids = Array.from(new Set((authorIds || []).map(String).filter(Boolean)));
        const map = new Map();
        if (ids.length === 0) return map;

        const res = await requestFollow(`/follows/stats?ids=${encodeURIComponent(ids.join(','))}`, {
            method: 'GET'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);

        const rows = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
        for (const row of rows) {
            if (row?.user_id != null) map.set(String(row.user_id), row);
            else if (row?.id != null) map.set(String(row.id), row);
        }
        return map;
    }

    async function toggle(authorId) {
        const key = String(authorId);
        if (inFlightToggles.has(key)) {
            return inFlightToggles.get(key);
        }

        const token = window.AuthSession?.getToken?.();
        if (!token) {
            window.Layout?.openAuthModal?.();
            throw new Error('Vui lòng đăng nhập để theo dõi người dùng.');
        }

        const promise = (async () => {
            try {
                const res = await requestFollow(`/follows/${encodeURIComponent(key)}/toggle`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                const data = await res.json().catch(() => ({}));

                if (res.status === 401 || res.status === 403) {
                    window.Layout?.openAuthModal?.();
                    throw new Error(data.message || 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
                }
                if (!res.ok) {
                    throw new Error(data.message || `HTTP ${res.status}`);
                }
                return data?.data || data;
            } finally {
                inFlightToggles.delete(key);
            }
        })();

        inFlightToggles.set(key, promise);
        return promise;
    }

    window.FollowsApi = { getStats, getBatchStats, toggle };
})();
