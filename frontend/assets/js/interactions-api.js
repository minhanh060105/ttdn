window.InteractionsApi = (() => {
  const ORIGIN = (
    window.resolveApiOrigin
      ? window.resolveApiOrigin()
      : (window.API_ORIGIN || (['localhost', '127.0.0.1'].includes(window.location.hostname)
          ? 'http://localhost:3000'
          : 'https://api.mikhangduong.id.vn'))
  ).replace(/\/+$/, '');
  const API_BASE = `${ORIGIN}/api`;
  const POSTS_BASE = `${API_BASE}/posts`;
  const REPORTS_BASE = `${API_BASE}/reports`;

  const READ_TTL_MS = 5000;
  const readCache = new Map();
  const readInFlight = new Map();

  function buildHeaders(includeJsonContentType = false) {
    const headers = {};
    if (includeJsonContentType) headers['Content-Type'] = 'application/json';

    const token = window.AuthSession?.getToken
      ? window.AuthSession.getToken()
      : (localStorage.getItem('auth_token') || localStorage.getItem('token') || '');
    if (token) headers.Authorization = `Bearer ${token}`;

    const user =
      window.Layout && typeof window.Layout.getCurrentUser === 'function'
        ? window.Layout.getCurrentUser()
        : (window.AuthSession?.getUser
            ? window.AuthSession.getUser()
            : JSON.parse(localStorage.getItem('current_user') || localStorage.getItem('auth_user') || 'null'));

    if (user?.id != null) headers['x-user-id'] = String(user.id);
    if (user?.role) headers['x-user-role'] = String(user.role).toLowerCase();
    return headers;
  }

  async function request(url, options = {}) {
    const hasBody = options.body !== undefined && options.body !== null;
    const fetcher = window.AuthSession?.authFetch
      ? (u, opts) => window.AuthSession.authFetch(u, opts)
      : (u, opts) => fetch(u, { credentials: 'include', ...opts });

    const res = await fetcher(url, {
      cache: 'no-store',
      ...options,
      headers: {
        ...buildHeaders(hasBody),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.message || `HTTP ${res.status}`);
    }
    return data;
  }

  function cachedGet(cacheKey, url, { force = false } = {}) {
    const now = Date.now();
    if (!force) {
      const hit = readCache.get(cacheKey);
      if (hit && hit.expiresAt > now) return Promise.resolve(hit.data);
      if (readInFlight.has(cacheKey)) return readInFlight.get(cacheKey);
    }

    const promise = (async () => {
      try {
        const data = await request(url);
        readCache.set(cacheKey, { expiresAt: Date.now() + READ_TTL_MS, data });
        return data;
      } finally {
        readInFlight.delete(cacheKey);
      }
    })();

    readInFlight.set(cacheKey, promise);
    return promise;
  }

  function invalidatePostReads(postId) {
    const prefix = `post:${String(postId)}:`;
    for (const key of readCache.keys()) {
      if (key.startsWith(prefix)) readCache.delete(key);
    }
  }

  return {
    getReactions: (postId, opts = {}) =>
      cachedGet(
        `post:${String(postId)}:reactions`,
        `${POSTS_BASE}/${encodeURIComponent(postId)}/reactions`,
        opts
      ),
    toggleReaction: async (postId, type = 'like') => {
      const res = await request(`${POSTS_BASE}/${encodeURIComponent(postId)}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ type }),
      });
      invalidatePostReads(postId);
      return res;
    },
    getComments: (postId, opts = {}) =>
      cachedGet(
        `post:${String(postId)}:comments`,
        `${POSTS_BASE}/${encodeURIComponent(postId)}/comments`,
        opts
      ),
    createComment: async (postId, content, parentId = null) => {
      const res = await request(`${POSTS_BASE}/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content, parent_id: parentId }),
      });
      invalidatePostReads(postId);
      return res;
    },
    createReport: (payload) =>
      request(`${REPORTS_BASE}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getAdminReports: (status = '') => {
      const qs = status ? `?status=${encodeURIComponent(status)}` : '';
      return request(`${REPORTS_BASE}/admin${qs}`);
    },
    handleAdminReport: (reportId, payload) =>
      request(`${REPORTS_BASE}/admin/${encodeURIComponent(reportId)}/handle`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  };
})();
