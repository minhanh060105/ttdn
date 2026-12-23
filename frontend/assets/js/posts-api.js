window.PostsApi = (function () {
    const ORIGIN = (
    window.API_BASE_URL ||
    (['localhost', '127.0.0.1'].includes(window.location.hostname)
      ? 'http://localhost:3000'
      : 'https://api.mikhangduong.id.vn')
  ).replace(/\/+$/, '');
  const BASE = `${ORIGIN}/posts`;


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

  function getActiveLang() {
    const raw =
      (window.I18n && typeof window.I18n.getCurrentLang === 'function'
        ? window.I18n.getCurrentLang()
        : null) ||
      localStorage.getItem('lang') ||
      localStorage.getItem('i18n_lang') ||
      'vi';
    return String(raw).toLowerCase().slice(0, 2);
  }

  return {
    getFeed: ({ feed = 'for_you', q = '', seen = [], lang, strictLang = true } = {}) => {
      const qs = new URLSearchParams();
      if (feed) qs.set('feed', feed);
      if (q) qs.set('q', q);
      if (Array.isArray(seen) && seen.length > 0) qs.set('seen', seen.join(','));
      const activeLang = (lang || getActiveLang()).toLowerCase().slice(0, 2);
      if (activeLang) qs.set('lang', activeLang);
      qs.set('strict_lang', strictLang ? '1' : '0');
      return request(`?${qs.toString()}`, { cache: 'no-store' });
    },
    getPublished: ({ q = '', lang, strictLang = true } = {}) => {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      const activeLang = (lang || getActiveLang()).toLowerCase().slice(0, 2);
      if (activeLang) qs.set('lang', activeLang);
      qs.set('strict_lang', strictLang ? '1' : '0');
      return request(`?${qs.toString()}`, { cache: 'no-store' });
    },
    createPost: (payload) =>
      request('', { method: 'POST', body: JSON.stringify(payload) }),
    updatePost: (id, payload) =>
      request(`/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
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
