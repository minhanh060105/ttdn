window.InteractionsApi = (() => {
  const POSTS_BASE = 'http://localhost:3000/posts';
  const REPORTS_BASE = 'http://localhost:3000/reports';

  function buildHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('auth_token') || '';
    if (token) headers.Authorization = `Bearer ${token}`;

    const user =
      window.Layout && typeof window.Layout.getCurrentUser === 'function'
        ? window.Layout.getCurrentUser()
        : JSON.parse(localStorage.getItem('auth_user') || 'null');

    if (user?.id != null) headers['x-user-id'] = String(user.id);
    if (user?.role) headers['x-user-role'] = String(user.role).toLowerCase();
    return headers;
  }

  async function request(url, options = {}) {
    const res = await fetch(url, {
      cache: 'no-store',
      ...options,
      headers: {
        ...buildHeaders(),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.message || `HTTP ${res.status}`);
    }
    return data;
  }

  return {
    getReactions: (postId) =>
      request(`${POSTS_BASE}/${encodeURIComponent(postId)}/reactions`),
    toggleReaction: (postId, type = 'like') =>
      request(`${POSTS_BASE}/${encodeURIComponent(postId)}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ type }),
      }),
    getComments: (postId) =>
      request(`${POSTS_BASE}/${encodeURIComponent(postId)}/comments`),
    createComment: (postId, content, parentId = null) =>
      request(`${POSTS_BASE}/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content, parent_id: parentId }),
      }),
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
