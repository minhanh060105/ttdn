window.FollowsApi = (() => {
  const BASE = 'http://localhost:3000/follows';

  function headers() {
    const h = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('auth_token') || '';
    if (token) h.Authorization = `Bearer ${token}`;
    const user =
      window.Layout && typeof window.Layout.getCurrentUser === 'function'
        ? window.Layout.getCurrentUser()
        : JSON.parse(localStorage.getItem('auth_user') || 'null');
    if (user?.id != null) h['x-user-id'] = String(user.id);
    if (user?.role) h['x-user-role'] = String(user.role).toLowerCase();
    return h;
  }

  async function request(path, options = {}) {
    const res = await fetch(`${BASE}${path}`, {
      cache: 'no-store',
      ...options,
      headers: { ...headers(), ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.message || `HTTP ${res.status}`);
    }
    return data;
  }

  return {
    toggle: (targetUserId) => request(`/${encodeURIComponent(targetUserId)}/toggle`, { method: 'POST' }),
    getStats: (userId) => request(`/${encodeURIComponent(userId)}/stats`),
    getFollowers: (userId) => request(`/${encodeURIComponent(userId)}/followers`),
    getFollowing: (userId) => request(`/${encodeURIComponent(userId)}/following`),
  };
})();
