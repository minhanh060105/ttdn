(function () {
  if (window.AuthSession) return;

  const API_ORIGIN = (
    window.resolveApiOrigin
      ? window.resolveApiOrigin()
      : (window.API_ORIGIN || (['localhost', '127.0.0.1'].includes(window.location.hostname)
          ? 'http://localhost:3000'
          : 'https://api.mikhangduong.id.vn'))
  ).replace(/\/+$/, '');

  let refreshPromise = null;

  function getToken() {
    return (localStorage.getItem('auth_token') || localStorage.getItem('token') || '').trim();
  }

  function getRefreshToken() {
    return (localStorage.getItem('refresh_token') || '').trim();
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem('current_user') || localStorage.getItem('auth_user') || 'null');
    } catch {
      return null;
    }
  }

  function extractAuthPayload(payload) {
    const src = payload && typeof payload === 'object' ? payload : {};
    const nested = src.data && typeof src.data === 'object' ? src.data : {};
    const token =
      src.token ||
      src.accessToken ||
      src.access_token ||
      nested.token ||
      nested.accessToken ||
      nested.access_token ||
      '';
    const refreshToken =
      src.refreshToken ||
      src.refresh_token ||
      nested.refreshToken ||
      nested.refresh_token ||
      '';
    const user = src.user || nested.user || null;
    return { token, refreshToken, user };
  }

  function setSession(arg1, arg2) {
    let token;
    let refreshToken;
    let user;

    if (arg1 && typeof arg1 === 'object' && !Array.isArray(arg1)) {
      token = arg1.token;
      refreshToken = arg1.refreshToken;
      user = arg1.user;
    } else {
      token = arg1;
      user = arg2;
    }

    if (token) {
      const cleanToken = String(token).trim();
      localStorage.setItem('auth_token', cleanToken);
      localStorage.setItem('token', cleanToken); // Đồng bộ cho các trang cũ
    }
    if (refreshToken) {
      localStorage.setItem('refresh_token', String(refreshToken).trim());
    }
    if (user) {
      localStorage.setItem('current_user', JSON.stringify(user));
      localStorage.removeItem('auth_user');
    }
  }

  function clearSession() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('current_user');
    localStorage.removeItem('auth_user');
  }

  function normalizeHeaders(headersInit) {
    const out = {};
    if (!headersInit) return out;
    if (headersInit instanceof Headers) {
      headersInit.forEach((v, k) => {
        out[k] = v;
      });
      return out;
    }
    if (Array.isArray(headersInit)) {
      for (const [k, v] of headersInit) out[k] = v;
      return out;
    }
    return { ...headersInit };
  }

  function setHeaderCaseInsensitive(headers, key, value) {
    const lower = key.toLowerCase();
    for (const k of Object.keys(headers)) {
      if (k.toLowerCase() === lower) delete headers[k];
    }
    headers[key] = value;
  }

  function removeHeaderCaseInsensitive(headers, key) {
    const lower = key.toLowerCase();
    for (const k of Object.keys(headers)) {
      if (k.toLowerCase() === lower) delete headers[k];
    }
  }

  function buildHeaders(includeJson = true) {
    const headers = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  async function refreshAccessToken() {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      try {
        const rt = getRefreshToken();
        const res = await fetch(`${API_ORIGIN}/api/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rt ? { refreshToken: rt } : {}),
        });
        if (!res.ok) {
          clearSession();
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
          return null;
        }
        const raw = await res.json().catch(() => null);
        const { token, refreshToken, user } = extractAuthPayload(raw);
        if (!token) {
          clearSession();
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
          return null;
        }
        setSession({ token, refreshToken, user });
        return token;
      } catch {
        return null;
      }
    })().finally(() => {
      refreshPromise = null;
    });
    return refreshPromise;
  }

  async function logout() {
    const rt = getRefreshToken();
    try {
      await fetch(`${API_ORIGIN}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rt ? { refreshToken: rt } : {}),
      });
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất
    } finally {
      clearSession();
      window.dispatchEvent(new CustomEvent('auth:logged-out'));
    }
  }

  async function authFetch(url, options = {}) {
    const { publicFallback = false, _retried = false, ...fetchOptions } = options;
    const headers = normalizeHeaders(fetchOptions.headers);
    const token = getToken();
    const hasAuth = Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');
    if (token && !hasAuth) {
      setHeaderCaseInsensitive(headers, 'Authorization', `Bearer ${token}`);
    }

    const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
    const contentTypeKey = Object.keys(headers).find((k) => k.toLowerCase() === 'content-type');
    if (isFormData && contentTypeKey) {
      delete headers[contentTypeKey];
    } else if (!isFormData && fetchOptions.body && !contentTypeKey) {
      setHeaderCaseInsensitive(headers, 'Content-Type', 'application/json');
    }

    const opts = {
      credentials: 'include',
      ...fetchOptions,
      headers,
    };

    let res = await fetch(url, opts);
    const isAuthRoute = /\/api\/auth\/(login|register|verify-email|resend-otp|refresh|logout)/.test(
      String(url),
    );

    if (res.status === 401 && !isAuthRoute && !_retried) {
      const nextToken = await refreshAccessToken();
      if (nextToken) {
        const retryHeaders = normalizeHeaders(opts.headers);
        setHeaderCaseInsensitive(retryHeaders, 'Authorization', `Bearer ${nextToken}`);
        res = await fetch(url, { ...opts, headers: retryHeaders });
      } else if (publicFallback) {
        const publicHeaders = normalizeHeaders(opts.headers);
        removeHeaderCaseInsensitive(publicHeaders, 'Authorization');
        res = await fetch(url, { ...opts, headers: publicHeaders });
      }
    }
    return res;
  }

  window.AuthSession = {
    getToken,
    getRefreshToken,
    getUser,
    extractAuthPayload,
    setSession,
    clearSession,
    buildHeaders,
    refreshAccessToken,
    logout,
    authFetch,
  };
})();
