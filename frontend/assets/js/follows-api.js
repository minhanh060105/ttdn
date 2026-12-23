window.FollowsApi = (() => {
  const ORIGIN = (
    window.API_ORIGIN ||
    (['localhost', '127.0.0.1'].includes(window.location.hostname)
      ? 'http://localhost:3000'
      : 'https://api.mikhangduong.id.vn')
  ).replace(/\/+$/, '');
  const BASE = `${ORIGIN}/follows`;

  const STATS_TTL_MS = 30000;
  const BATCH_404_COOLDOWN_MS = 300000;

  const statsCache = new Map();
  const statsInFlight = new Map();
  const batchInFlight = new Map();
  let batchCooldownUntil = 0;
  let singleFallbackDisabledUntil = 0;

  function getValidJwtToken() {
    const token = (localStorage.getItem('auth_token') || '').trim();
    if (!token || token.startsWith('token-')) return '';
    return token.split('.').length === 3 ? token : '';
  }

  function cleanupLegacyStorageKeys() {
    const rawToken = (localStorage.getItem('auth_token') || '').trim();
    if (rawToken.startsWith('token-')) {
      localStorage.removeItem('auth_token');
    }
    localStorage.removeItem('isWhitelist');
    localStorage.removeItem('register_user');
  }

  function getAuthContext() {
    cleanupLegacyStorageKeys();
    const token = getValidJwtToken();
    const user =
      window.Layout && typeof window.Layout.getCurrentUser === 'function'
        ? window.Layout.getCurrentUser()
        : JSON.parse(localStorage.getItem('auth_user') || 'null');
    const userId = user?.id != null ? String(user.id) : 'guest';
    const scope = `${userId}:${token ? 'jwt' : 'legacy'}`;
    return { token, user, userId, scope };
  }

  function headers(includeJsonContentType = false) {
    const { token, user } = getAuthContext();
    const h = {};
    if (includeJsonContentType) h['Content-Type'] = 'application/json';
    if (token) {
      h.Authorization = `Bearer ${token}`;
      return h;
    }
    if (user?.id != null) h['x-user-id'] = String(user.id);
    return h;
  }

  async function request(path, options = {}) {
    const hasBody = options.body !== undefined && options.body !== null;
    const res = await fetch(`${BASE}${path}`, {
      cache: 'no-store',
      ...options,
      headers: { ...headers(hasBody), ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && getValidJwtToken()) {
      localStorage.removeItem('auth_token');
    }
    if (!res.ok || data.success === false) {
      const err = new Error(data.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function invalidateStatsCache(userId) {
    const { scope } = getAuthContext();
    if (userId != null) {
      statsCache.delete(`${scope}:${String(userId)}`);
      return;
    }
    for (const key of statsCache.keys()) {
      if (key.startsWith(`${scope}:`)) statsCache.delete(key);
    }
  }

  async function getStats(userId, { force = false } = {}) {
    const id = String(userId ?? '').trim();
    if (!id) return null;

    const { scope } = getAuthContext();
    const key = `${scope}:${id}`;
    const now = Date.now();

    if (!force) {
      const cached = statsCache.get(key);
      if (cached && cached.expiresAt > now) return cached.data;
      if (statsInFlight.has(key)) return statsInFlight.get(key);
    }

    const promise = (async () => {
      try {
        const data = await request(`/${encodeURIComponent(id)}/stats`);
        statsCache.set(key, { expiresAt: Date.now() + STATS_TTL_MS, data });
        return data;
      } catch (err) {
        if (err?.status === 404 || err?.status === 405) {
          singleFallbackDisabledUntil = Date.now() + 30000;
        }
        return null;
      } finally {
        statsInFlight.delete(key);
      }
    })();

    statsInFlight.set(key, promise);
    return promise;
  }

  async function fetchSingleFallback(ids, limit = 6) {
    const out = new Map();
    if (Date.now() < singleFallbackDisabledUntil) return out;

    const capped = ids.slice(0, limit);
    for (let i = 0; i < capped.length; i += 3) {
      const chunk = capped.slice(i, i + 3);
      await Promise.all(
        chunk.map(async (id) => {
          const data = await getStats(id, { force: false });
          if (data) out.set(id, data);
        })
      );
    }
    return out;
  }

  async function getBatchStats(userIds = [], { force = false, allowFallback = true } = {}) {
    const uniqueIds = Array.from(
      new Set(
        (Array.isArray(userIds) ? userIds : [])
          .map((x) => String(x ?? '').trim())
          .filter(Boolean)
      )
    );
    const resultMap = new Map();
    if (uniqueIds.length === 0) return resultMap;

    const { scope } = getAuthContext();
    const now = Date.now();
    const missing = [];

    for (const id of uniqueIds) {
      const cached = statsCache.get(`${scope}:${id}`);
      if (!force && cached && cached.expiresAt > now) {
        resultMap.set(id, cached.data);
      } else {
        missing.push(id);
      }
    }

    if (missing.length === 0) return resultMap;

    const flightKey = `${scope}:batch`;
    if (!force && batchInFlight.has(flightKey)) {
      const inflightMap = await batchInFlight.get(flightKey);
      for (const id of uniqueIds) {
        if (!resultMap.has(id) && inflightMap.has(id)) {
          resultMap.set(id, inflightMap.get(id));
        }
      }
      const stillMissing = uniqueIds.filter((id) => !resultMap.has(id));
      if (stillMissing.length > 0 && allowFallback && now >= batchCooldownUntil) {
        const extra = await fetchSingleFallback(stillMissing);
        for (const [id, val] of extra.entries()) resultMap.set(id, val);
      }
      return resultMap;
    }

    const promise = (async () => {
      const localMap = new Map();
      const sortedMissing = [...missing].sort();
      const canTryBatch = force || now >= batchCooldownUntil;
      let batchSucceeded = false;

      if (canTryBatch) {
        try {
          const qs = encodeURIComponent(sortedMissing.join(','));
          const res = await request(`/stats?ids=${qs}`);
          const rows = Array.isArray(res?.data) ? res.data : [];
          batchSucceeded = true;

          for (const row of rows) {
            const id = String(row?.user_id ?? row?.userId ?? row?.id ?? '');
            if (!id) continue;
            const payload = { success: true, ...row };
            statsCache.set(`${scope}:${id}`, {
              expiresAt: Date.now() + STATS_TTL_MS,
              data: payload,
            });
            localMap.set(id, payload);
          }
        } catch (err) {
          if (err?.status === 404 || err?.status === 405) {
            batchCooldownUntil = Date.now() + BATCH_404_COOLDOWN_MS;
          }
        }
      }

      if (allowFallback) {
        const targetForFallback = batchSucceeded
          ? sortedMissing.filter((id) => !localMap.has(id))
          : sortedMissing.slice(0, 4);

        if (targetForFallback.length > 0) {
          const fallbackMap = await fetchSingleFallback(targetForFallback);
          for (const [id, val] of fallbackMap.entries()) localMap.set(id, val);
        }
      }

      return localMap;
    })();

    batchInFlight.set(flightKey, promise);
    try {
      const fetched = await promise;
      for (const id of uniqueIds) {
        if (!resultMap.has(id) && fetched.has(id)) {
          resultMap.set(id, fetched.get(id));
        }
      }
      return resultMap;
    } finally {
      batchInFlight.delete(flightKey);
    }
  }

  return {
    toggle: async (targetUserId) => {
      const res = await request(`/${encodeURIComponent(targetUserId)}/toggle`, {
        method: 'POST',
      });
      invalidateStatsCache(targetUserId);
      return res;
    },
    getStats,
    getBatchStats,
    invalidateStatsCache,
    getFollowers: (userId) => request(`/${encodeURIComponent(userId)}/followers`),
    getFollowing: (userId) => request(`/${encodeURIComponent(userId)}/following`),
  };
})();