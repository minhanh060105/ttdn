window.PostsApi = (function () {
  const BASE = 'http://localhost:3000/api/posts';

  function readStoredUser() {
    try {
      return JSON.parse(localStorage.getItem('auth_user') || 'null');
    } catch (e) {
      return null;
    }
  }

  function decodeJwtPayload(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = atob(normalized);
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  function resolveUserAndRole() {
    const layoutUser =
      window.Layout && typeof window.Layout.getCurrentUser === 'function'
        ? window.Layout.getCurrentUser()
        : null;
    const storedUser = readStoredUser();
    const token = localStorage.getItem('auth_token') || '';
    const jwtPayload = decodeJwtPayload(token);

    const user = layoutUser || storedUser || {};
    const id = user.id ?? jwtPayload?.sub ?? jwtPayload?.userId ?? jwtPayload?.id ?? null;

    const rawRole =
      user.role ||
      (window.Layout && typeof window.Layout.getDemoRole === 'function'
        ? window.Layout.getDemoRole()
        : null) ||
      jwtPayload?.role ||
      '';

    let role = String(rawRole).toLowerCase();
    if (!role || role === 'guest') {
      const roleId = Number(user.role_id ?? jwtPayload?.role_id);
      if (roleId === 1) role = 'admin';
      else if (roleId === 2) role = 'blogger';
      else if (roleId === 3) role = 'user';
    }

    return {
      id: id !== null && id !== undefined && String(id).trim() !== '' ? String(id) : null,
      role: role && role !== 'guest' ? role : null,
      token: token || null,
    };
  }

  async function ensureSessionReady() {
    let auth = resolveUserAndRole();
    if (!auth.id && window.Layout && typeof window.Layout.syncSession === 'function') {
      await window.Layout.syncSession({ rerender: false });
      auth = resolveUserAndRole();
    }
    return auth;
  }

  function buildHeaders(auth) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
    if (auth.id) headers['x-user-id'] = auth.id;
    if (auth.role) headers['x-user-role'] = auth.role;
    return headers;
  }

  async function request(path, options = {}) {
    const auth = await ensureSessionReady();
    const res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        ...buildHeaders(auth),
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
    createPost: (payload) =>
      request('', { method: 'POST', body: JSON.stringify(payload) }),
    updatePost: (id, payload) =>
      request(`/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    deletePost: (id) => request(`/${id}`, { method: 'DELETE' }),
    deleteComment: (postId, commentId) =>
      request(`/${postId}/comments/${commentId}`, { method: 'DELETE' }),
    getMine: (status = '') =>
      request(`/mine${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    getAdminReview: (status = 'pending') =>
      request(`/admin/review${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    approvePost: (id) => request(`/${id}/approve`, { method: 'PATCH' }),
    rejectPost: (id, rejection_reason) =>
      request(`/${id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ rejection_reason, reject_reason: rejection_reason }),
      }),
  };
})();
