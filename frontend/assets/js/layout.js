/**
 * layout.js - Khung sườn điều hướng, phân quyền và thành phần dùng chung
 * Substack Clone Frontend (JWT Bearer, không còn demo switcher/mock token)
 */

window.Layout = (function () {
    const ENABLE_DEMO_BAR = false;
    const API_ORIGIN = (
        window.API_ORIGIN ||
        (['localhost', '127.0.0.1'].includes(window.location.hostname)
            ? 'http://localhost:3000'
            : 'https://api.mikhangduong.id.vn')
    ).replace(/\/+$/, '');
    const API_BASE_URL = `${API_ORIGIN}/api`;

    window.API_ORIGIN = API_ORIGIN;
    window.resolveApiOrigin = () => API_ORIGIN;

    const LEGACY_KEYS = [
        'demo_role',
        'isWhitelist',
        'register_user',
        'isLoggedIn',
        'userHandle',
        'onboarding_completed',
    ];

    function cleanupLegacyKeys() {
        for (const k of LEGACY_KEYS) {
            localStorage.removeItem(k);
        }
        const raw = (localStorage.getItem('auth_token') || '').trim();
        if (raw && (raw.startsWith('token-') || raw.startsWith('session-') || raw.split('.').length !== 3)) {
            localStorage.removeItem('auth_token');
        }
    }

    function getAuthToken() {
        if (window.AuthSession && typeof window.AuthSession.getToken === 'function') {
            return window.AuthSession.getToken();
        }
        cleanupLegacyKeys();
        const t = (localStorage.getItem('auth_token') || '').trim();
        return t.split('.').length === 3 ? t : '';
    }

    function roleNameFromId(roleId) {
        const id = Number(roleId);
        if (id === 1) return 'admin';
        if (id === 2) return 'blogger';
        return 'user';
    }

    function readStoredUser() {
        if (window.AuthSession && typeof window.AuthSession.getUser === 'function') {
            return window.AuthSession.getUser();
        }
        try {
            return JSON.parse(localStorage.getItem('auth_user') || localStorage.getItem('current_user') || 'null');
        } catch (e) {
            return null;
        }
    }

    function detectAdminNav() {
        const p = (window.location.pathname || '').toLowerCase();
        if (p.includes('/admin/categories')) return 'categories';
        if (p.includes('/admin/reports')) return 'reports';
        if (p.includes('/admin/users')) return 'users';
        if (p.includes('/admin/languages')) return 'languages';
        return 'review';
    }

    function getInitials(nameOrHandle = '') {
        const clean = String(nameOrHandle || '').trim();
        if (!clean) return 'U';
        const parts = clean.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return clean.slice(0, 2).toUpperCase();
    }

    function renderAvatar(options = {}) {
        const {
            src = '',
            name = '',
            handle = '',
            sizeClass = 'w-10 h-10',
            textClass = 'text-xs',
            imgExtraClass = '',
            wrapperClass = ''
        } = options || {};

        const url = String(src || '').trim();
        const label = escapeHtml(name || handle || 'User');
        const initials = escapeHtml(getInitials(name || handle));

        const fallbackHtml = `
            <span data-avatar-fallback
                  class="${sizeClass} rounded-full bg-cardBg border border-borderDark text-gray-200 font-bold ${textClass} flex items-center justify-center flex-shrink-0 select-none ${url ? 'hidden' : ''}">
                ${initials}
            </span>
        `;

        const imgHtml = url
            ? `
                <img src="${escapeHtml(url)}"
                     alt="${label}"
                     class="${sizeClass} rounded-full object-cover border border-borderDark flex-shrink-0 ${imgExtraClass}"
                     onerror="this.classList.add('hidden'); const fb = this.parentElement?.querySelector('[data-avatar-fallback]'); if (fb) fb.classList.remove('hidden');">
            `
            : '';

        if (wrapperClass) {
            return `<span class="inline-flex flex-shrink-0 ${wrapperClass}">${imgHtml}${fallbackHtml}</span>`;
        }
        return `${imgHtml}${fallbackHtml}`;
    }

    window.NotificationsUI = (() => {
        const BASE = `${API_BASE_URL}/notifications`;

        const SEEN_KEY = 'seen_notification_ids';
        const DEDUPE_TTL_MS = 800;
        let currentTab = 'all';
        let cachedItems = [];
        let isOpen = false;
        let outsideBound = false;
        let inFlightFetch = null;
        let inFlightKey = '';
        let lastFetchedKey = '';
        let lastFetchedAt = 0;

        function tNotif(key, params = {}, fallback = '') {
            if (window.I18n && typeof window.I18n.t === 'function') {
                const val = window.I18n.t(key, params, fallback);
                if (val && val !== key) return val;
            }
            let out = fallback || key;
            Object.keys(params || {}).forEach((k) => {
                out = String(out).replace(new RegExp(`\\{${k}\\}`, 'g'), params[k]);
            });
            return out;
        }

        function getHeaders() {
            const h = { 'Content-Type': 'application/json' };
            const token = getAuthToken();
            if (token) h.Authorization = `Bearer ${token}`;
            return h;
        }

        function getSeenSet() {
            try {
                const arr = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
                return new Set(Array.isArray(arr) ? arr.map(String) : []);
            } catch (_) {
                return new Set();
            }
        }

        function saveSeenSet(set) {
            try {
                localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(set).slice(-200)));
            } catch (_) {}
        }

        function isItemUnread(item) {
            if (item?.is_read === true) return false;
            const seen = getSeenSet();
            return !seen.has(String(item?.id ?? ''));
        }

        function updateBadge(count) {
            const badge = document.getElementById('notifBadgeCount');
            if (!badge) return;
            if (count > 0) {
                badge.textContent = count > 99 ? '99+' : String(count);
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }

        function formatRelativeTime(dateStr) {
            if (!dateStr) return '';
            const ts = new Date(dateStr).getTime();
            if (Number.isNaN(ts)) return Layout.formatDate(dateStr);
            const diffMs = Math.max(0, Date.now() - ts);
            const mins = Math.floor(diffMs / 60000);
            if (mins < 1) return tNotif('notif.just_now', {}, 'Vừa xong');
            if (mins < 60) return tNotif('notif.minutes_ago', { n: mins }, `${mins} phút`);
            const hours = Math.floor(mins / 60);
            if (hours < 24) return tNotif('notif.hours_ago', { n: hours }, `${hours} giờ`);
            const days = Math.floor(hours / 24);
            if (days < 7) return tNotif('notif.days_ago', { n: days }, `${days} ngày`);
            return Layout.formatDate(dateStr);
        }

        function getTypeBadge(type) {
            switch (type) {
                case 'follow':
                    return { icon: 'fa-solid fa-user-plus', bg: 'bg-sky-500' };
                case 'reaction':
                    return { icon: 'fa-solid fa-heart', bg: 'bg-rose-500' };
                case 'comment':
                    return { icon: 'fa-solid fa-comment', bg: 'bg-emerald-500' };
                case 'report_handled':
                    return { icon: 'fa-solid fa-shield-halved', bg: 'bg-indigo-500' };
                case 'moderation_action':
                    return { icon: 'fa-solid fa-triangle-exclamation', bg: 'bg-amber-500' };
                default:
                    return { icon: 'fa-solid fa-bell', bg: 'bg-substackOrange' };
            }
        }

        function ensurePopover() {
            let pop = document.getElementById('notifDropdownPopover');
            if (pop) return pop;

            pop = document.createElement('div');
            pop.id = 'notifDropdownPopover';
            pop.className = 'hidden fixed right-4 top-14 w-[360px] max-w-[92vw] max-h-[82vh] bg-[#242526] border border-[#3a3b3c] rounded-2xl shadow-2xl overflow-hidden z-50 flex flex-col text-xs';
            document.body.appendChild(pop);

            if (!outsideBound) {
                outsideBound = true;
                document.addEventListener('click', (e) => {
                    const currentPop = document.getElementById('notifDropdownPopover');
                    const bellBtn = document.getElementById('notifBellBtn');
                    if (currentPop && !currentPop.classList.contains('hidden')) {
                        const clickedInside =
                            currentPop.contains(e.target) ||
                            Boolean(bellBtn?.contains(e.target)) ||
                            Boolean(e.target?.closest?.('#notifDropdownPopover, #notifBellBtn'));
                        if (!clickedInside) {
                            currentPop.classList.add('hidden');
                            document.getElementById('notifOptionsMenu')?.classList.add('hidden');
                            isOpen = false;
                        }
                    }
                });
            }
            return pop;
        }

        function buildRowHtml(item) {
            const unread = isItemUnread(item);
            const badge = getTypeBadge(item.type);
            const idStr = String(item.id ?? '');
            const timeLabel = formatRelativeTime(item.created_at);
            const actorName = item.actor_name || tNotif('notif.system', {}, 'Hệ thống');
            const avatarHtml = renderAvatar({
                src: item.actor_avatar_url || item.avatar_url || '',
                name: actorName,
                handle: item.actor_handle || '',
                sizeClass: 'w-12 h-12',
                textClass: 'text-sm',
                imgExtraClass: 'border-[#3a3b3c]'
            });

            return `
                <a href="${Layout.escapeHtml(item.target_url || 'index.html')}"
                   onclick="NotificationsUI.markOneRead('${Layout.escapeHtml(idStr)}')"
                   class="flex items-start gap-3 px-2.5 py-2 rounded-xl hover:bg-[#3a3b3c] transition ${unread ? 'bg-[#2e3033]/60' : ''}">
                    <div class="relative flex-shrink-0">
                        ${avatarHtml}
                        <span class="w-6 h-6 rounded-full ${badge.bg} border-2 border-[#242526] flex items-center justify-center absolute -bottom-0.5 -right-0.5 text-white text-[10px]">
                            <i class="${badge.icon}"></i>
                        </span>
                    </div>
                    <div class="flex-1 min-w-0 pr-1">
                        <p class="text-[13px] leading-snug ${unread ? 'text-gray-100' : 'text-gray-300'} line-clamp-3">
                            <strong class="font-semibold text-white">${Layout.escapeHtml(actorName)}</strong>
                            ${item.actor_handle ? `<span class="text-gray-400"> @${Layout.escapeHtml(item.actor_handle)}</span>` : ''}
                            ${Layout.escapeHtml(item.message || '')}
                        </p>
                        <span class="text-[11px] font-medium mt-0.5 block ${unread ? 'text-sky-400' : 'text-gray-400'}">
                            ${Layout.escapeHtml(timeLabel)}
                        </span>
                    </div>
                    ${unread ? `<span class="w-2.5 h-2.5 rounded-full bg-sky-500 flex-shrink-0 mt-5"></span>` : ''}
                </a>
            `;
        }

        function renderPopover(pop, loading = false, errorMsg = '') {
            const tabAllCls = currentTab === 'all'
                ? 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-400 transition'
                : 'px-3.5 py-1.5 rounded-full text-xs font-semibold text-gray-300 hover:bg-[#3a3b3c] transition';
            const tabUnreadCls = currentTab === 'unread'
                ? 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-400 transition'
                : 'px-3.5 py-1.5 rounded-full text-xs font-semibold text-gray-300 hover:bg-[#3a3b3c] transition';

            let bodyHtml = '';
            if (loading) {
                bodyHtml = `<div class="py-10 text-center text-gray-400">${Layout.escapeHtml(tNotif('notif.loading', {}, 'Đang tải thông báo...'))}</div>`;
            } else if (errorMsg) {
                bodyHtml = `<div class="py-10 text-center text-rose-400">${Layout.escapeHtml(errorMsg)}</div>`;
            } else {
                const filtered = currentTab === 'unread'
                    ? cachedItems.filter(isItemUnread)
                    : cachedItems;

                if (filtered.length === 0) {
                    const emptyText = currentTab === 'unread'
                        ? tNotif('notif.empty_unread', {}, 'Bạn không có thông báo chưa đọc nào.')
                        : tNotif('notif.empty_all', {}, 'Chưa có thông báo mới.');
                    bodyHtml = `<div class="py-10 text-center text-gray-400">${Layout.escapeHtml(emptyText)}</div>`;
                } else {
                    const now = Date.now();
                    const groupNew = [];
                    const groupToday = [];
                    const groupEarlier = [];

                    for (const it of filtered) {
                        const diffHours = (now - new Date(it.created_at || 0).getTime()) / 3600000;
                        if (diffHours <= 6) groupNew.push(it);
                        else if (diffHours <= 24) groupToday.push(it);
                        else groupEarlier.push(it);
                    }

                    const readAllLabel = tNotif('notif.read_all', {}, 'Đọc tất cả');
                    const renderSection = (title, rows, showReadAll) => {
                        if (!rows.length) return '';
                        return `
                            <div class="pt-2">
                                <div class="flex items-center justify-between px-2.5 pb-1">
                                    <span class="text-[13px] font-bold text-white">${Layout.escapeHtml(title)}</span>
                                    ${showReadAll ? `<button type="button" onmousedown="event.stopPropagation()" onclick="NotificationsUI.markAllRead(event)" class="text-xs text-sky-400 hover:underline">${Layout.escapeHtml(readAllLabel)}</button>` : ''}
                                </div>
                                <div class="space-y-0.5">${rows.map(buildRowHtml).join('')}</div>
                            </div>
                        `;
                    };

                    bodyHtml =
                        renderSection(tNotif('notif.group_new', {}, 'Mới'), groupNew, true) +
                        renderSection(tNotif('notif.group_today', {}, 'Hôm nay'), groupToday, groupNew.length === 0) +
                        renderSection(tNotif('notif.group_earlier', {}, 'Trước đó'), groupEarlier, groupNew.length === 0 && groupToday.length === 0);
                }
            }

            pop.innerHTML = `
                <div class="px-4 pt-3 pb-2 border-b border-[#3a3b3c]">
                    <div class="flex items-center justify-between">
                        <h3 class="text-lg font-bold text-white">${Layout.escapeHtml(tNotif('notif.title', {}, 'Thông báo'))}</h3>
                        <div class="relative">
                            <button type="button" onmousedown="event.stopPropagation()" onclick="NotificationsUI.toggleOptions(event)"
                                class="w-8 h-8 rounded-full hover:bg-[#3a3b3c] text-gray-300 flex items-center justify-center transition"
                                title="${Layout.escapeHtml(tNotif('common.options', {}, 'Tùy chọn'))}">
                                <i class="fa-solid fa-ellipsis"></i>
                            </button>
                            <div id="notifOptionsMenu"
                                class="hidden absolute right-0 mt-1 w-56 bg-[#242526] border border-[#3a3b3c] rounded-xl shadow-xl py-1.5 z-50 text-xs">
                                <button type="button" onmousedown="event.stopPropagation()" onclick="NotificationsUI.markAllRead(event)"
                                    class="w-full px-3.5 py-2 text-left text-gray-200 hover:bg-[#3a3b3c] flex items-center gap-2.5">
                                    <i class="fa-solid fa-check-double text-sky-400"></i>
                                    <span>${Layout.escapeHtml(tNotif('notif.mark_all_read', {}, 'Đánh dấu tất cả là đã đọc'))}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 mt-2.5">
                        <button type="button" onmousedown="event.stopPropagation()" onclick="NotificationsUI.setTab('all', event)" class="${tabAllCls}">${Layout.escapeHtml(tNotif('notif.tab_all', {}, 'Tất cả'))}</button>
                        <button type="button" onmousedown="event.stopPropagation()" onclick="NotificationsUI.setTab('unread', event)" class="${tabUnreadCls}">${Layout.escapeHtml(tNotif('notif.tab_unread', {}, 'Chưa đọc'))}</button>
                    </div>
                </div>
                <div class="flex-1 overflow-y-auto px-2 pb-3 space-y-1">${bodyHtml}</div>
            `;
        }

        async function fetchNotifications(options = {}) {
            const { force = false } = options || {};
            const user = readStoredUser();
            const token = getAuthToken();
            if (!user?.id || !token) {
                cachedItems = [];
                inFlightFetch = null;
                inFlightKey = '';
                lastFetchedKey = '';
                lastFetchedAt = 0;
                updateBadge(0);
                return [];
            }

            const lang = (window.I18n ? window.I18n.getCurrentLang() : 'vi').toLowerCase().slice(0, 2);
            const key = `${user.id}:${lang}`;
            const now = Date.now();

            if (!force && inFlightFetch && inFlightKey === key) {
                return inFlightFetch;
            }
            if (!force && lastFetchedKey === key && now - lastFetchedAt < DEDUPE_TTL_MS) {
                updateBadge(cachedItems.filter(isItemUnread).length);
                return cachedItems;
            }

            const url = `${BASE}?lang=${encodeURIComponent(lang)}`;
            inFlightKey = key;
            inFlightFetch = (async () => {
                try {
                    const fetcher = (window.AuthSession && typeof window.AuthSession.authFetch === 'function')
                        ? window.AuthSession.authFetch
                        : fetch;
                    const res = await fetcher(url, { cache: 'no-store', headers: getHeaders() });
                    if (res.status === 401) {
                        cachedItems = [];
                        updateBadge(0);
                        return [];
                    }
                    const json = await res.json().catch(() => ({}));
                    const items = Array.isArray(json?.data) ? json.data : [];
                    cachedItems = items;
                    lastFetchedKey = key;
                    lastFetchedAt = Date.now();
                    updateBadge(items.filter(isItemUnread).length);
                    return items;
                } finally {
                    if (inFlightFetch) {
                        inFlightFetch = null;
                        inFlightKey = '';
                    }
                }
            })();

            return inFlightFetch;
        }

        async function loadInto(pop) {
            renderPopover(pop, true);
            try {
                await fetchNotifications({ force: true });
                renderPopover(pop, false);
            } catch (_) {
                renderPopover(pop, false, tNotif('notif.load_error', {}, 'Không tải được thông báo.'));
            }
        }

        async function toggleDropdown(anchorBtn, event) {
            if (event) event.stopPropagation();
            document.getElementById('headerUserDropdown')?.classList.add('hidden');

            const pop = ensurePopover();
            const willOpen = pop.classList.contains('hidden');
            pop.classList.toggle('hidden', !willOpen);
            isOpen = willOpen;

            if (willOpen) {
                await loadInto(pop);
            } else {
                document.getElementById('notifOptionsMenu')?.classList.add('hidden');
            }
        }

        function toggleOptions(e) {
            if (e) e.stopPropagation();
            document.getElementById('notifOptionsMenu')?.classList.toggle('hidden');
        }

        function setTab(tab, event) {
            if (event) event.stopPropagation();
            currentTab = tab === 'unread' ? 'unread' : 'all';
            const pop = document.getElementById('notifDropdownPopover');
            if (pop) {
                pop.classList.remove('hidden');
                isOpen = true;
                renderPopover(pop, false);
            }
        }

        function markOneRead(id) {
            const seen = getSeenSet();
            seen.add(String(id));
            saveSeenSet(seen);
            cachedItems = cachedItems.map((it) =>
                String(it.id) === String(id) ? { ...it, is_read: true } : it
            );
            updateBadge(cachedItems.filter(isItemUnread).length);
        }

        async function markAllRead(event) {
            if (event) event.stopPropagation();
            const seen = getSeenSet();
            cachedItems.forEach((it) => seen.add(String(it.id)));
            saveSeenSet(seen);
            cachedItems = cachedItems.map((it) => ({ ...it, is_read: true }));
            lastFetchedAt = Date.now();
            updateBadge(0);

            const pop = document.getElementById('notifDropdownPopover');
            if (pop) {
                pop.classList.remove('hidden');
                isOpen = true;
                renderPopover(pop, false);
            }

            try {
                const fetcher = (window.AuthSession && typeof window.AuthSession.authFetch === 'function')
                    ? window.AuthSession.authFetch
                    : fetch;
                await fetcher(`${BASE}/read-all`, { method: 'PATCH', headers: getHeaders() });
            } catch (_) {}
        }

        async function refreshBadge(force = false) {
            try {
                await fetchNotifications({ force });
                if (isOpen) {
                    const pop = document.getElementById('notifDropdownPopover');
                    if (pop && !pop.classList.contains('hidden')) {
                        renderPopover(pop, false);
                    }
                }
            } catch (_) {}
        }

        function invalidateCache() {
            lastFetchedKey = '';
            lastFetchedAt = 0;
        }

        return {
            toggleDropdown,
            toggleOptions,
            setTab,
            markOneRead,
            markAllRead,
            refreshBadge,
            invalidateCache,
        };
    })();

    function getDemoRole() {
        const token = getAuthToken();
        const savedUser = readStoredUser();
        if (!token || !savedUser) return 'guest';
        if (savedUser.role_id !== undefined) return roleNameFromId(savedUser.role_id);
        return String(savedUser.role || 'user').toLowerCase();
    }

    async function setDemoRole(newRole, autoReload = true) {
        if (newRole === 'guest') {
            if (window.AuthSession && typeof window.AuthSession.logout === 'function') {
                await window.AuthSession.logout();
            } else {
                clearSession();
            }
        }
        if (autoReload) {
            window.location.reload();
        }
    }

    function isLoggedIn() {
        return Boolean(getAuthToken() && readStoredUser());
    }

    function clearSession() {
        if (window.AuthSession && typeof window.AuthSession.clearSession === 'function') {
            window.AuthSession.clearSession();
        }
        cleanupLegacyKeys();
        localStorage.removeItem('auth_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('auth_user');
        localStorage.removeItem('current_user');
        window.NotificationsUI?.invalidateCache?.();
    }

    function saveSession(user, token, refreshToken) {
        const validToken = token || getAuthToken();
        if (!validToken || !user) return 'guest';

        if (window.AuthSession && typeof window.AuthSession.setSession === 'function') {
            window.AuthSession.setSession({
                token: validToken,
                refreshToken: refreshToken || window.AuthSession.getRefreshToken?.() || '',
                user,
            });
        } else {
            cleanupLegacyKeys();
            localStorage.setItem('auth_token', validToken);
            if (refreshToken) localStorage.setItem('refresh_token', refreshToken);
            const roleId = Number(user.role_id ?? 3);
            const roleName = roleNameFromId(roleId);
            localStorage.setItem('auth_user', JSON.stringify({
                id: user.id,
                email: user.email,
                handle: user.handle,
                display_name: user.display_name,
                bio: user.bio ?? null,
                avatar_url: user.avatar_url ?? null,
                preferred_language: user.preferred_language ?? 'vi',
                role_id: roleId,
                role: roleName,
            }));
        }
        window.NotificationsUI?.invalidateCache?.();
        return roleNameFromId(user.role_id ?? 3);
    }

    async function syncSession(options = {}) {
        const { rerender = true } = options;
        const token = getAuthToken();
        const savedUser = readStoredUser();
        if (!token || !savedUser) {
            cleanupLegacyKeys();
            return null;
        }

        const identifier = savedUser.id || savedUser.handle;
        if (!identifier) return savedUser;

        try {
            const fetcher = (window.AuthSession && typeof window.AuthSession.authFetch === 'function')
                ? window.AuthSession.authFetch
                : fetch;
            const res = await fetcher(`${API_BASE_URL}/users/${encodeURIComponent(String(identifier))}`, {
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(3500),
            });
            if (res.status === 401) {
                return savedUser;
            }
            if (!res.ok) return savedUser;

            const data = await res.json().catch(() => null);
            const freshUser = data?.user || data?.data;
            if (!freshUser || (!freshUser.id && !freshUser.handle)) return savedUser;

            const prevRole = getDemoRole();
            const nextRole = saveSession(freshUser, getAuthToken() || token);

            if (rerender) {
                if (document.getElementById('appHeader')) renderHeader('appHeader');
                if (document.getElementById('appSidebar')) {
                    const pathname = (window.location.pathname || '').toLowerCase();
                    const activeHref = document.querySelector('#appSidebar nav a.bg-borderDark')?.getAttribute('href') || '';
                    const activeNav = pathname.includes('publications.html') || activeHref.includes('publications') ? 'publications'
                        : activeHref.includes('search') ? 'search'
                        : activeHref.includes('tag.html') ? 'tag'
                        : activeHref.includes('profile.html') ? 'profile'
                        : activeHref.includes('my-posts.html') ? 'my-posts'
                        : activeHref.includes('my-notes.html') ? 'my-notes'
                        : 'home';
                    renderSidebar(activeNav, 'appSidebar');
                }
                if (document.getElementById('adminSidebar')) renderAdminSidebar(detectAdminNav(), 'adminSidebar');
                if (document.getElementById('appBottomNav')) {
                    const pathname = (window.location.pathname || '').toLowerCase();
                    const bottomNav = pathname.includes('publications.html') ? 'publications'
                        : pathname.includes('search.html') ? 'search'
                        : pathname.includes('tag.html') ? 'tag'
                        : pathname.includes('profile.html') ? 'profile'
                        : 'home';
                    renderBottomNav(bottomNav, 'appBottomNav');
                }
            }

            if (prevRole !== nextRole) {
                window.dispatchEvent(new CustomEvent('layout:roleSynced', {
                    detail: { role: nextRole, user: readStoredUser() }
                }));
            }
            return readStoredUser();
        } catch (err) {
            return savedUser;
        }
    }

    function getRedirectParam() {
        const raw = new URLSearchParams(window.location.search).get('redirect');
        if (!raw) return null;
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) return null;
        return raw;
    }

    function resolvePostLoginRedirect(user) {
        const redirect = getRedirectParam();
        if (redirect) return redirect;
        if (Number(user?.role_id) === 1) return 'admin/post-review.html';
        return 'index.html';
    }

    function getDemoState() {
        return sessionStorage.getItem('demo_data_state') || 'normal';
    }

    function setDemoState(newState) {
        sessionStorage.setItem('demo_data_state', newState);
        window.NotificationsUI?.invalidateCache?.();
        window.dispatchEvent(new CustomEvent('demoStateChanged', { detail: { state: newState } }));
        if (typeof window.onDemoStateChange === 'function') {
            window.onDemoStateChange(newState);
        }
    }

    function getCurrentUser() {
        if (!isLoggedIn()) return null;
        const savedUser = readStoredUser();
        return savedUser && savedUser.handle ? savedUser : null;
    }

    const currentPath = window.location.pathname;
    const isAdminPath = currentPath.includes('/admin/');
    const basePath = isAdminPath ? '../' : '';

    function checkPagePermissions() {
        const role = getDemoRole();

        const authRequiredFiles = ['my-posts.html', 'post-editor.html', 'my-notes.html'];
        const isAuthRequired = isAdminPath || authRequiredFiles.some(f => currentPath.endsWith(f));
        if (isAuthRequired && !isLoggedIn()) {
            const relativePath = currentPath.includes('/pages/')
                ? currentPath.split('/pages/')[1] + window.location.search
                : window.location.search;
            const loginPath = isAdminPath ? '../login.html' : 'login.html';
            window.location.replace(`${loginPath}?redirect=${encodeURIComponent(relativePath)}`);
            return false;
        }

        if (currentPath.endsWith('onboarding.html') && !isLoggedIn() && !sessionStorage.getItem('pending_register_email')) {
            window.location.replace('login.html?redirect=onboarding.html');
            return false;
        }

        if (isAdminPath && role !== 'admin') {
            renderAccessDenied(
                I18n.t('layout.access_admin_title'),
                I18n.t('layout.access_admin_desc', { role: role.toUpperCase() })
            );
            return false;
        }

        const bloggerOnlyFiles = ['my-posts.html', 'post-editor.html', 'my-notes.html'];
        const isBloggerPage = bloggerOnlyFiles.some(f => currentPath.endsWith(f));
        if (isBloggerPage && role !== 'blogger' && role !== 'admin') {
            renderAccessDenied(
                I18n.t('layout.access_blogger_title'),
                I18n.t('layout.access_blogger_desc', { role: role.toUpperCase() })
            );
            return false;
        }

        return true;
    }

    function renderAccessDenied(title, desc) {
        document.body.innerHTML = `
            <div class="min-h-screen bg-darkBg text-gray-200 flex flex-col items-center justify-center p-6 text-center">
                <div class="w-20 h-20 bg-red-900/30 border border-red-500/40 rounded-full flex items-center justify-center text-red-400 text-3xl mb-6 shadow-xl">
                    <i class="fa-solid fa-shield-halved"></i>
                </div>
                <h1 class="text-2xl sm:text-3xl font-bold text-white mb-3">${title}</h1>
                <p class="text-sm text-gray-400 max-w-lg mb-8 leading-relaxed">${desc}</p>
                <div class="flex flex-wrap gap-4 justify-center">
                    <a href="${basePath}index.html" class="bg-substackOrange hover:bg-substackOrangeHover text-white font-medium px-6 py-2.5 rounded-lg transition shadow">
                        <i class="fa-solid fa-house mr-2"></i> <span data-i18n="layout.access_home">Quay về Trang chủ</span>
                    </a>
                </div>
            </div>
        `;
        renderDemoBar();
        I18n.applyI18n();
    }

    function renderDemoBar() {
        const barContainer = document.getElementById('demoToolbarContainer');
        if (barContainer) barContainer.remove();
        if (!ENABLE_DEMO_BAR) return;
    }

    function toggleDemoBarCollapse(collapsed) {
        localStorage.setItem('demo_bar_collapsed', collapsed ? 'true' : 'false');
        renderDemoBar();
    }

    function showToast(message, type = 'info') {
        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'fixed top-16 right-4 z-50 flex flex-col space-y-2 pointer-events-none';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `pointer-events-auto flex items-center space-x-3 px-4 py-3 rounded-xl shadow-2xl border text-sm transition-all transform duration-300 translate-y-2 opacity-0 ${
            type === 'success' ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200' :
            type === 'error' ? 'bg-red-950/95 border-red-500/40 text-red-200' :
            type === 'warning' ? 'bg-amber-950/95 border-amber-500/40 text-amber-200' :
            'bg-sidebarBg/95 border-borderDark text-white'
        }`;

        const icon = type === 'success' ? 'fa-circle-check text-emerald-400' :
                     type === 'error' ? 'fa-triangle-exclamation text-red-400' :
                     type === 'warning' ? 'fa-circle-exclamation text-amber-400' :
                     'fa-circle-info text-substackOrange';

        const iconEl = document.createElement('i');
        iconEl.className = `fa-solid ${icon} text-base`;
        const messageEl = document.createElement('span');
        messageEl.className = 'flex-1 font-medium';
        messageEl.textContent = message;
        const closeBtn = document.createElement('button');
        closeBtn.className = 'text-gray-400 hover:text-white ml-2 text-xs';
        closeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        closeBtn.addEventListener('click', () => toast.remove());
        toast.append(iconEl, messageEl, closeBtn);

        container.appendChild(toast);
        requestAnimationFrame(() => {
            toast.classList.remove('translate-y-2', 'opacity-0');
        });

        setTimeout(() => {
            toast.classList.add('opacity-0', 'translate-y-2');
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    function showConfirmModal({ title = I18n.t('layout.confirm_title'), message = I18n.t('layout.confirm_message'), confirmText = I18n.t('layout.confirm_ok'), confirmClass = 'bg-red-600 hover:bg-red-700', onConfirm } = {}) {
        let modal = document.getElementById('globalConfirmModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'globalConfirmModal';
            modal.className = 'fixed inset-0 bg-black/75 z-50 hidden flex items-center justify-center p-4 backdrop-blur-sm';
            document.body.appendChild(modal);
        }

        modal.innerHTML = `
            <div class="bg-sidebarBg border border-borderDark rounded-2xl w-full max-w-md p-6 relative shadow-2xl space-y-4">
                <div class="flex items-center space-x-3 text-red-400">
                    <div class="w-10 h-10 rounded-full bg-red-950/50 flex items-center justify-center text-xl">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                    </div>
                    <h3 id="confirmTitleEl" class="text-lg font-bold text-white"></h3>
                </div>
                <p id="confirmMessageEl" class="text-sm text-gray-300 leading-relaxed whitespace-pre-line"></p>
                <div class="flex justify-end space-x-3 pt-2">
                    <button id="confirmCancelBtn" class="bg-cardBg hover:bg-borderDark text-gray-300 px-4 py-2 rounded-lg text-sm font-medium transition border border-borderDark">${I18n.t('common.cancel')}</button>
                    <button id="confirmOkBtn" class="${confirmClass} text-white px-5 py-2 rounded-lg text-sm font-semibold transition shadow"></button>
                </div>
            </div>
        `;

        modal.querySelector('#confirmTitleEl').textContent = title;
        modal.querySelector('#confirmMessageEl').textContent = message;
        modal.querySelector('#confirmOkBtn').textContent = confirmText;
        modal.classList.remove('hidden');

        function close() {
            modal.classList.add('hidden');
        }

        modal.querySelector('#confirmCancelBtn').onclick = close;
        modal.querySelector('#confirmOkBtn').onclick = () => {
            close();
            if (typeof onConfirm === 'function') onConfirm();
        };

        const escHandler = (e) => {
            if (e.key === 'Escape') {
                close();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);
    }

    function openAuthModal() {
        let modal = document.getElementById('globalAuthModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'globalAuthModal';
            modal.className = 'fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-sm';
            document.body.appendChild(modal);
        }

        modal.innerHTML = `
            <div class="bg-sidebarBg border border-borderDark rounded-2xl w-full max-w-md p-6 relative shadow-2xl text-center">
                <button onclick="Layout.closeAuthModal()" class="absolute top-4 right-4 text-gray-400 hover:text-white text-lg">
                    <i class="fa-solid fa-xmark"></i>
                </button>
                <div class="text-substackOrange text-3xl mb-3 inline-block bg-borderDark p-3 rounded-full">
                    <i class="fa-solid fa-book-bookmark"></i>
                </div>
                <h3 class="text-lg font-bold text-white mb-1" data-i18n="layout.auth_title">Đăng nhập vào Substack</h3>
                <p class="text-xs text-gray-400 mb-6"><span data-i18n="layout.auth_subtitle">Chưa có tài khoản?</span> <a href="${basePath}register.html" class="text-substackOrange hover:underline" data-i18n="layout.auth_register_now">Đăng ký ngay</a></p>

                <div class="space-y-4 text-left">
                    <div>
                        <label class="block text-xs text-gray-400 mb-1" data-i18n="common.email">Email</label>
                        <input type="email" id="quickLoginEmail" value="" placeholder="name@example.com" class="w-full bg-darkBg border border-borderDark rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-substackOrange">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1" data-i18n="common.password">Mật khẩu</label>
                        <input type="password" id="quickLoginPassword" value="" placeholder="••••••••" class="w-full bg-darkBg border border-borderDark rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-substackOrange">
                    </div>
                    <button onclick="Layout.executeQuickLogin()" class="w-full bg-substackOrange hover:bg-substackOrangeHover text-white font-semibold py-2.5 rounded-lg transition text-sm shadow" data-i18n="layout.auth_continue">
                        Tiếp tục đăng nhập
                    </button>
                </div>
            </div>
        `;
        if (I18n.isReady()) I18n.applyI18n(modal);
        modal.classList.remove('hidden');
    }

    function closeAuthModal() {
        const modal = document.getElementById('globalAuthModal');
        if (modal) modal.classList.add('hidden');
    }

    async function executeQuickLogin() {
        const email = (document.getElementById('quickLoginEmail')?.value || '').trim().toLowerCase();
        const password = (document.getElementById('quickLoginPassword')?.value || '').trim();

        if (!email || !password) {
            showToast('Vui lòng nhập đầy đủ Email và Mật khẩu.', 'warning');
            return;
        }

        try {
            const res = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ email, password }),
                signal: AbortSignal.timeout(4000)
            });

            const data = await res.json();

            if (!res.ok || !data.success || !data.token) {
                showToast(data.message || (window.I18n ? I18n.t('layout.quick_login_failed') : 'Email hoặc mật khẩu không chính xác.'), 'error');
                const passEl = document.getElementById('quickLoginPassword');
                if (passEl) {
                    passEl.value = '';
                    passEl.focus();
                }
                return;
            }

            saveSession(data.user, data.token, data.refreshToken);
            closeAuthModal();
            showToast(window.I18n ? I18n.t('layout.quick_login_success') : 'Đăng nhập thành công!', 'success');

            setTimeout(() => {
                const targetUrl = resolvePostLoginRedirect(data.user);
                window.location.href = targetUrl;
                if (window.location.pathname.endsWith('index.html')) {
                    window.location.reload();
                }
            }, 300);
        } catch (apiError) {
            console.error('Lỗi gọi API đăng nhập:', apiError);
            showToast(`Không kết nối được tới máy chủ (${API_ORIGIN}).`, 'error');
        }
    }

    function requireAuth(actionCallback) {
        if (!isLoggedIn()) {
            openAuthModal();
            return false;
        }
        if (typeof actionCallback === 'function') {
            actionCallback();
        }
        return true;
    }

    function formatDate(dateStr) {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}/${month}/${year}`;
    }

    function formatNumber(num) {
        if (num === null || num === undefined) return '0';
        const locale = (window.I18n ? window.I18n.getCurrentLang() : 'vi') === 'vi' ? 'vi-VN' : 'en-US';
        return Number(num).toLocaleString(locale);
    }

    function escapeHtml(value) {
        return String(value === null || value === undefined ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function renderHeader(targetId = 'appHeader') {
        const el = document.getElementById(targetId);
        if (!el) return;

        const role = getDemoRole();
        const user = getCurrentUser();
        const activeLangCode = (window.I18n ? window.I18n.getCurrentLang() : 'vi').toLowerCase();
        const langList = (window.I18n ? window.I18n.getSupportedLanguages() : [
            { id: 1, code: 'vi', name: 'Tiếng Việt', is_active: true },
            { id: 2, code: 'en', name: 'English', is_active: true }
        ]).filter(l => l.is_active);

        const currentLangObj = langList.find(l => l.code === activeLangCode) || langList[0] || { code: 'vi', name: 'Tiếng Việt' };

        el.className = "h-14 border-b border-borderDark flex items-center justify-between px-4 sticky top-0 bg-darkBg z-40 w-full";
        el.innerHTML = `
            <div class="flex items-center space-x-3">
                <button type="button" onclick="Layout.toggleMobileSidebar()" class="md:hidden text-gray-300 hover:text-white p-1 -ml-1" data-i18n-title="header.menu" title="Mở menu điều hướng">
                    <i class="fa-solid fa-bars text-lg"></i>
                </button>
                <a href="${basePath}index.html" class="text-substackOrange text-2xl font-bold flex items-center space-x-2" data-i18n-title="header.brand_home" title="Trang chủ Substack">
                    <i class="fa-solid fa-book-bookmark"></i>
                    <span class="text-white text-base tracking-tight font-extrabold hidden sm:inline">Substack</span>
                </a>

                <div class="relative inline-block text-left" id="headerLangDropdownWrap">
                    <button type="button"
                        id="headerLangBtn"
                        onclick="Layout.toggleLangDropdown(event)"
                        onkeydown="Layout.handleLangButtonKeydown(event)"
                        aria-haspopup="listbox"
                        aria-expanded="false"
                        class="bg-borderDark hover:bg-gray-700 text-xs text-white font-medium px-3 py-1.5 rounded-lg transition flex items-center space-x-2 border border-borderDark focus:outline-none focus:ring-1 focus:ring-substackOrange"
                        data-i18n-title="header.language_title" title="Chọn ngôn ngữ hiển thị">
                        <i class="fa-solid fa-globe text-substackOrange"></i>
                        <span id="langLabel" class="uppercase font-bold text-gray-200">${currentLangObj.code}</span>
                        <span class="text-gray-300 hidden sm:inline text-[11px] font-normal">(${currentLangObj.name})</span>
                        <i class="fa-solid fa-chevron-down text-[10px] text-gray-400 ml-0.5"></i>
                    </button>

                    <div id="headerLangMenu"
                        role="listbox"
                        tabindex="-1"
                        class="hidden absolute left-0 mt-1.5 w-52 bg-sidebarBg border border-borderDark rounded-xl shadow-2xl py-1.5 text-xs text-gray-200 z-50">
                        <div class="px-3 py-1.5 text-[10px] uppercase font-bold text-gray-500 border-b border-borderDark" data-i18n="header.select_language">
                            Chọn ngôn ngữ
                        </div>
                        <div class="py-1" id="headerLangItemsList">
                            ${langList.map((l) => {
                                const isSelected = l.code === activeLangCode;
                                return `
                                    <button type="button"
                                        role="option"
                                        data-lang-code="${l.code}"
                                        aria-selected="${isSelected ? 'true' : 'false'}"
                                        onclick="Layout.selectLanguage('${l.code}')"
                                        class="w-full text-left px-3 py-2 hover:bg-borderDark flex items-center justify-between transition lang-dropdown-item ${isSelected ? 'text-substackOrange font-bold bg-borderDark/60' : 'text-gray-300'}">
                                        <div class="flex items-center space-x-2.5">
                                            <span class="w-6 text-center font-bold text-[10px] uppercase px-1 py-0.5 rounded bg-darkBg border ${isSelected ? 'border-substackOrange/50 text-substackOrange' : 'border-borderDark text-gray-400'}">${l.code}</span>
                                            <span class="text-xs">${l.name} (${l.code.toUpperCase()})</span>
                                        </div>
                                        ${isSelected ? '<i class="fa-solid fa-check text-substackOrange text-xs"></i>' : ''}
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>
            </div>

            <div class="hidden md:flex items-center flex-1 max-w-xs mx-6">
                <form action="${basePath}search.html" method="GET" class="w-full relative">
                    <i class="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-gray-500 text-xs"></i>
                    <input type="text" name="q" data-i18n-placeholder="header.search_placeholder" placeholder="Tìm kiếm bài viết, thẻ..." class="w-full bg-sidebarBg border border-borderDark rounded-full pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-substackOrange transition">
                </form>
            </div>

            <div class="flex items-center space-x-3 text-gray-400">
                ${role === 'guest' || !user ? `
                    <button onclick="Layout.openAuthModal()" class="bg-substackOrange hover:bg-substackOrangeHover text-white text-xs font-semibold px-4 py-1.5 rounded-full transition shadow" data-i18n="header.login">
                        Đăng nhập
                    </button>
                ` : `
                    <div class="relative">
                        <button
                            type="button"
                            id="notifBellBtn"
                            onclick="NotificationsUI.toggleDropdown(this, event)"
                            class="relative text-gray-400 hover:text-white p-2 rounded-full hover:bg-cardBg transition"
                            data-i18n-title="header.notifications"
                            title="Thông báo"
                        >
                            <i class="fa-regular fa-bell text-base"></i>
                            <span
                                id="notifBadgeCount"
                                class="hidden absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-substackOrange text-white text-[10px] font-bold flex items-center justify-center leading-none"
                            ></span>
                        </button>
                    </div>
                    <div class="relative group" id="headerUserDropdownWrap">
                        <div class="flex items-center space-x-2 cursor-pointer py-1" onclick="event.stopPropagation(); document.getElementById('notifDropdownPopover')?.classList.add('hidden'); document.getElementById('headerUserDropdown')?.classList.toggle('hidden')">
                            ${renderAvatar({
                                src: user.avatar_url,
                                name: user.display_name,
                                handle: user.handle,
                                sizeClass: 'w-7 h-7',
                                textClass: 'text-[10px]'
                            })}
                            <span class="text-xs text-white font-medium hidden sm:inline max-w-[100px] truncate">${Layout.escapeHtml(user.display_name)}</span>
                            <i class="fa-solid fa-chevron-down text-[10px] text-gray-400"></i>
                        </div>
                        <div id="headerUserDropdown" class="hidden absolute right-0 mt-2 w-48 bg-sidebarBg border border-borderDark rounded-xl shadow-2xl py-1.5 text-xs text-gray-300 z-50">
                            <div class="px-3 py-2 border-b border-borderDark">
                                <p class="font-bold text-white truncate">${Layout.escapeHtml(user.display_name)}</p>
                                <p class="text-gray-400 text-[11px] truncate">@${Layout.escapeHtml(user.handle)} • <span class="text-substackOrange font-medium uppercase">${role}</span></p>
                            </div>
                            <a href="${basePath}profile.html?handle=${encodeURIComponent(user.handle)}" class="flex items-center space-x-2 px-3 py-2 hover:bg-borderDark text-gray-300">
                                <i class="fa-regular fa-user w-4"></i><span data-i18n="header.profile_page">Xem trang hồ sơ</span>
                            </a>
                            <a href="${basePath}publications.html" class="flex items-center space-x-2 px-3 py-2 hover:bg-borderDark text-gray-300">
                                <i class="fa-solid fa-layer-group w-4"></i><span data-i18n="nav.publications">Kênh xuất bản</span>
                            </a>
                            ${role === 'blogger' || role === 'admin' ? `
                                <a href="${basePath}my-posts.html" class="flex items-center space-x-2 px-3 py-2 hover:bg-borderDark text-gray-300">
                                    <i class="fa-regular fa-newspaper w-4"></i><span data-i18n="nav.my_posts">Bài viết của tôi</span>
                                </a>
                                <a href="${basePath}my-notes.html" class="flex items-center space-x-2 px-3 py-2 hover:bg-borderDark text-gray-300">
                                    <i class="fa-regular fa-note-sticky w-4"></i><span data-i18n="nav.my_notes">Ghi chú của tôi</span>
                                </a>
                            ` : ''}
                            ${role === 'admin' ? `
                                <a href="${basePath}admin/post-review.html" class="flex items-center space-x-2 px-3 py-2 hover:bg-borderDark text-substackOrange font-medium">
                                    <i class="fa-solid fa-gauge-high w-4"></i><span data-i18n="header.admin_page">Trang Quản trị Admin</span>
                                </a>
                            ` : ''}
                            <div class="border-t border-borderDark my-1"></div>
                            <button onclick="Layout.setDemoRole('guest')" class="w-full text-left flex items-center space-x-2 px-3 py-2 hover:bg-borderDark text-red-400">
                                <i class="fa-solid fa-arrow-right-from-bracket w-4"></i><span data-i18n="header.logout">Đăng xuất</span>
                            </button>
                        </div>
                    </div>
                `}
            </div>
        `;
        if (I18n.isReady()) I18n.applyI18n(el);
        if (role !== 'guest' && user && window.NotificationsUI?.refreshBadge) {
            window.NotificationsUI.refreshBadge();
        }
    }

    function openLangDropdown() {
        const menu = document.getElementById('headerLangMenu');
        const btn = document.getElementById('headerLangBtn');
        if (!menu || !btn) return;
        menu.classList.remove('hidden');
        btn.setAttribute('aria-expanded', 'true');

        const selectedItem = menu.querySelector('[aria-selected="true"]') || menu.querySelector('.lang-dropdown-item');
        if (selectedItem) selectedItem.focus();
    }

    function closeLangDropdown(focusButton = false) {
        const menu = document.getElementById('headerLangMenu');
        const btn = document.getElementById('headerLangBtn');
        if (!menu) return;
        menu.classList.add('hidden');
        if (btn) {
            btn.setAttribute('aria-expanded', 'false');
            if (focusButton) btn.focus();
        }
    }

    function toggleLangDropdown(e) {
        if (e) e.stopPropagation();
        const menu = document.getElementById('headerLangMenu');
        if (!menu) return;
        if (menu.classList.contains('hidden')) {
            openLangDropdown();
        } else {
            closeLangDropdown(false);
        }
    }

    function handleLangButtonKeydown(e) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLangDropdown();
        } else if (e.key === 'Escape') {
            closeLangDropdown(true);
        }
    }

    async function persistUserPreferredLanguage(code) {
        const token = getAuthToken();
        const user = getCurrentUser();
        if (!user?.id || !token) return;
        try {
            const fetcher = (window.AuthSession && typeof window.AuthSession.authFetch === 'function')
                ? window.AuthSession.authFetch
                : fetch;
            await fetcher(`${API_BASE_URL}/users/${encodeURIComponent(String(user.id))}/language`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ preferred_language: code }),
                signal: AbortSignal.timeout(2500),
            });
        } catch (_) {}
    }

    async function selectLanguage(code) {
        const previousLang = window.I18n ? window.I18n.getCurrentLang() : code;
        let changed = false;
        if (window.I18n) {
            changed = await window.I18n.setLang(code);
        }
        closeLangDropdown(true);

        if (!changed) return;

        await persistUserPreferredLanguage(code);

        if (code !== previousLang) {
            window.location.reload();
            return;
        }

        renderHeader('appHeader');
        window.NotificationsUI?.refreshBadge?.(true);
        if (window.I18n) window.I18n.applyI18n();
    }

    function renderSidebar(activeNav = 'home', targetId = 'appSidebar') {
        const el = document.getElementById(targetId);
        if (!el) return;

        const role = getDemoRole();
        const user = getCurrentUser();

        el.className = "w-64 flex-shrink-0 px-3.5 py-3 flex flex-col justify-between border-r border-borderDark bg-sidebarBg/50 overflow-y-auto fixed md:sticky top-0 md:top-14 bottom-0 md:bottom-auto left-0 z-50 md:z-auto h-screen md:h-[calc(100vh-3.5rem)] -translate-x-full md:translate-x-0 transition-transform duration-200";
        el.innerHTML = `
            <div class="space-y-2.5">
                <div class="flex items-center justify-between md:hidden pb-2 border-b border-borderDark">
                    <span class="text-[11px] font-bold uppercase tracking-wider text-gray-500">Menu</span>
                    <button type="button" onclick="Layout.toggleMobileSidebar(false)" class="text-gray-400 hover:text-white p-1" data-i18n-title="common.close" title="Đóng">
                        <i class="fa-solid fa-xmark text-base"></i>
                    </button>
                </div>
                <nav class="space-y-0.5 text-sm">
                    <a href="${basePath}index.html" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'home' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-solid fa-house w-5"></i>
                        <span data-i18n="nav.home">Trang chủ</span>
                    </a>
                    <a href="${basePath}search.html" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'search' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-solid fa-magnifying-glass w-5"></i>
                        <span data-i18n="nav.explore">Khám phá & Tìm kiếm</span>
                    </a>
                    <a href="${basePath}publications.html" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'publications' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-solid fa-layer-group w-5"></i>
                        <span data-i18n="nav.publications">Kênh xuất bản</span>
                    </a>
                    <a href="${basePath}tag.html?slug=trending" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'tag' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-solid fa-hashtag w-5"></i>
                        <span data-i18n="nav.trending_topics">Chủ đề nổi bật</span>
                    </a>
                    <a href="${role === 'guest' || !user ? '#' : basePath + 'profile.html?handle=' + encodeURIComponent(user.handle)}" onclick="${role === 'guest' || !user ? 'Layout.openAuthModal()' : ''}" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'profile' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-regular fa-user w-5"></i>
                        <span data-i18n="nav.profile">Hồ sơ cá nhân</span>
                    </a>

                    ${role === 'blogger' || role === 'admin' ? `
                        <div class="pt-2 pb-0.5 px-3 text-[10px] font-semibold text-gray-500 uppercase tracking-wider" data-i18n="nav.author_section">Tác giả</div>
                        <a href="${basePath}my-posts.html" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'my-posts' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                            <i class="fa-regular fa-newspaper w-5"></i>
                            <span data-i18n="nav.my_posts">Bài viết của tôi</span>
                        </a>
                        <a href="${basePath}my-notes.html" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium ${activeNav === 'my-notes' ? 'bg-borderDark text-white' : 'text-gray-400 hover:bg-borderDark hover:text-white'}">
                            <i class="fa-regular fa-note-sticky w-5"></i>
                            <span data-i18n="nav.my_notes">Ghi chú của tôi</span>
                        </a>
                    ` : ''}

                    ${role === 'admin' ? `
                        <div class="pt-2 pb-0.5 px-3 text-[10px] font-semibold text-substackOrange uppercase tracking-wider" data-i18n="nav.admin_section">Quản trị</div>
                        <a href="${basePath}admin/post-review.html" class="flex items-center space-x-3 px-3 py-2 rounded-lg transition font-medium text-substackOrange hover:bg-borderDark">
                            <i class="fa-solid fa-shield-halved w-5"></i>
                            <span data-i18n="nav.admin_panel">Bảng quản trị Admin</span>
                        </a>
                    ` : ''}
                </nav>

                ${(role === 'blogger' || role === 'admin') ? `
                    <div class="pt-1">
                        <a href="${basePath}post-editor.html?new=true" class="w-full bg-substackOrange hover:bg-substackOrangeHover text-white font-semibold py-2 px-4 rounded-xl transition shadow-md flex items-center justify-center space-x-2 text-sm">
                            <i class="fa-solid fa-pen"></i>
                            <span data-i18n="nav.create">Viết bài mới</span>
                        </a>
                    </div>
                ` : ''}
            </div>

            <div class="pt-2.5 border-t border-borderDark text-xs text-gray-500 space-y-1">
                <div class="flex items-center justify-between">
                    <a href="${basePath}screens.html" class="text-gray-400 hover:text-substackOrange transition font-medium" data-i18n="nav.screens_catalog">Mục lục giao diện</a>
                    <span class="bg-borderDark text-gray-300 px-2 py-0.5 rounded text-[10px] uppercase">${role}</span>
                </div>
                <p class="text-[11px] leading-snug" data-i18n="layout.sidebar_footer">Substack Clone © 2026.</p>
            </div>
        `;
        if (I18n.isReady()) I18n.applyI18n(el);
    }

    function renderAdminSidebar(activeNav = null, targetId = 'adminSidebar') {
        const el = document.getElementById(targetId);
        if (!el) return;

        const currentNav = activeNav || detectAdminNav();
        const pendingPostsCount = 0;
        const pendingReportsCount = 0;
        const categoriesCount = 0;

        el.className = "w-64 flex-shrink-0 p-4 flex flex-col justify-between border-r border-borderDark bg-sidebarBg overflow-y-auto fixed md:sticky top-0 md:top-14 bottom-0 md:bottom-auto left-0 z-50 md:z-auto h-screen md:h-[calc(100vh-3.5rem)] -translate-x-full md:translate-x-0 transition-transform duration-200";
        el.innerHTML = `
            <div class="space-y-4">
                <div class="flex items-center justify-between md:hidden pb-2 border-b border-borderDark">
                    <span class="text-[11px] font-bold uppercase tracking-wider text-gray-500">Menu</span>
                    <button type="button" onclick="Layout.toggleMobileSidebar(false)" class="text-gray-400 hover:text-white p-1" data-i18n-title="common.close" title="Đóng">
                        <i class="fa-solid fa-xmark text-base"></i>
                    </button>
                </div>
                <div class="px-3 py-2 bg-borderDark/60 rounded-xl border border-borderDark">
                    <p class="text-xs text-gray-400" data-i18n="layout.admin_space">Không gian quản trị</p>
                    <p class="text-sm font-bold text-white flex items-center space-x-2 mt-0.5">
                        <i class="fa-solid fa-user-shield text-substackOrange"></i>
                        <span data-i18n="layout.admin_panel">Admin Control Panel</span>
                    </p>
                </div>

                <nav class="space-y-1 text-sm">
                    <a href="post-review.html" class="flex items-center justify-between px-3 py-2.5 rounded-lg transition font-medium ${currentNav === 'review' ? 'bg-substackOrange text-white' : 'text-gray-300 hover:bg-borderDark hover:text-white'}">
                        <div class="flex items-center space-x-3">
                            <i class="fa-solid fa-list-check w-5"></i>
                            <span data-i18n="nav.admin_review">Duyệt bài viết</span>
                        </div>
                        ${pendingPostsCount > 0 ? `<span class="bg-amber-500 text-black font-bold text-[11px] px-2 py-0.5 rounded-full">${pendingPostsCount}</span>` : ''}
                    </a>

                    <a href="categories.html" class="flex items-center justify-between px-3 py-2.5 rounded-lg transition font-medium ${currentNav === 'categories' ? 'bg-substackOrange text-white' : 'text-gray-300 hover:bg-borderDark hover:text-white'}">
                        <div class="flex items-center space-x-3">
                            <i class="fa-solid fa-layer-group w-5"></i>
                            <span data-i18n="nav.admin_categories">Quản lý danh mục</span>
                        </div>
                        ${categoriesCount > 0 ? `<span class="bg-cardBg border border-borderDark text-gray-400 text-[10px] px-2 py-0.5 rounded-full">${categoriesCount}</span>` : ''}
                    </a>

                    <a href="reports.html" class="flex items-center justify-between px-3 py-2.5 rounded-lg transition font-medium ${currentNav === 'reports' ? 'bg-substackOrange text-white' : 'text-gray-300 hover:bg-borderDark hover:text-white'}">
                        <div class="flex items-center space-x-3">
                            <i class="fa-solid fa-flag w-5"></i>
                            <span data-i18n="nav.admin_reports">Xử lý báo cáo</span>
                        </div>
                        ${pendingReportsCount > 0 ? `<span class="bg-rose-500 text-white font-bold text-[11px] px-2 py-0.5 rounded-full">${pendingReportsCount}</span>` : ''}
                    </a>

                    <a href="users.html" class="flex items-center space-x-3 px-3 py-2.5 rounded-lg transition font-medium ${currentNav === 'users' ? 'bg-substackOrange text-white' : 'text-gray-300 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-solid fa-users-gear w-5"></i>
                        <span data-i18n="nav.admin_users">Quản lý người dùng</span>
                    </a>

                    <a href="languages.html" class="flex items-center space-x-3 px-3 py-2.5 rounded-lg transition font-medium ${currentNav === 'languages' ? 'bg-substackOrange text-white' : 'text-gray-300 hover:bg-borderDark hover:text-white'}">
                        <i class="fa-solid fa-language w-5"></i>
                        <span data-i18n="nav.admin_languages">Quản lý ngôn ngữ</span>
                    </a>
                </nav>
            </div>

            <div class="pt-4 border-t border-borderDark space-y-2">
                <a href="../index.html" class="flex items-center space-x-2 text-xs text-gray-400 hover:text-white px-3 py-2 rounded-lg hover:bg-borderDark transition">
                    <i class="fa-solid fa-arrow-left"></i>
                    <span data-i18n="nav.back_to_user">Quay lại trang người dùng</span>
                </a>
                <a href="../screens.html" class="flex items-center space-x-2 text-xs text-substackOrange hover:underline px-3 py-1 font-medium">
                    <i class="fa-solid fa-list-check"></i>
                    <span data-i18n="nav.screens_catalog">Mục lục màn hình</span>
                </a>
            </div>
        `;
        if (I18n.isReady()) I18n.applyI18n(el);
    }

    function renderBottomNav(activeNav = 'home', targetId = 'appBottomNav') {
        const el = document.getElementById(targetId);
        if (!el) return;

        const role = getDemoRole();
        const user = getCurrentUser();

        el.className = "md:hidden fixed bottom-0 left-0 right-0 bg-sidebarBg border-t border-borderDark flex items-center justify-around py-2 px-1 z-40 text-xs";
        el.innerHTML = `
            <a href="${basePath}index.html" class="flex flex-col items-center py-1 px-2 ${activeNav === 'home' ? 'text-substackOrange' : 'text-gray-400'}">
                <i class="fa-solid fa-house text-base"></i>
                <span class="text-[10px] mt-1" data-i18n="nav.home">Trang chủ</span>
            </a>
            <a href="${basePath}publications.html" class="flex flex-col items-center py-1 px-2 ${activeNav === 'publications' ? 'text-substackOrange' : 'text-gray-400'}">
                <i class="fa-solid fa-layer-group text-base"></i>
                <span class="text-[10px] mt-1" data-i18n="nav.publications_short">Kênh</span>
            </a>
            ${role === 'blogger' || role === 'admin' ? `
                <a href="${basePath}post-editor.html?new=true" class="flex flex-col items-center py-1 px-2 ${activeNav === 'create' ? 'text-substackOrange' : 'text-gray-400'}">
                    <div class="w-8 h-8 rounded-full bg-substackOrange text-white flex items-center justify-center -mt-3 shadow-lg">
                        <i class="fa-solid fa-plus text-sm"></i>
                    </div>
                    <span class="text-[10px] mt-0.5" data-i18n="nav.create">Viết bài</span>
                </a>
            ` : `
                <a href="${basePath}search.html" class="flex flex-col items-center py-1 px-2 ${activeNav === 'search' ? 'text-substackOrange' : 'text-gray-400'}">
                    <i class="fa-solid fa-magnifying-glass text-base"></i>
                    <span class="text-[10px] mt-1" data-i18n="nav.explore">Khám phá</span>
                </a>
            `}
            <a href="${basePath}tag.html?slug=trending" class="flex flex-col items-center py-1 px-2 ${activeNav === 'tag' ? 'text-substackOrange' : 'text-gray-400'}">
                <i class="fa-solid fa-hashtag text-base"></i>
                <span class="text-[10px] mt-1" data-i18n="nav.tags">Chủ đề</span>
            </a>
            <a href="${role === 'guest' || !user ? '#' : basePath + 'profile.html?handle=' + encodeURIComponent(user.handle)}" onclick="${role === 'guest' || !user ? 'Layout.openAuthModal()' : ''}" class="flex flex-col items-center py-1 px-2 ${activeNav === 'profile' ? 'text-substackOrange' : 'text-gray-400'}">
                <i class="fa-regular fa-user text-base"></i>
                <span class="text-[10px] mt-1" data-i18n="nav.profile">Hồ sơ</span>
            </a>
        `;
        if (I18n.isReady()) I18n.applyI18n(el);
    }

    function toggleMobileSidebar(forceOpen) {
        const aside = document.getElementById('appSidebar') || document.getElementById('adminSidebar');
        if (!aside) return;
        const isOpen = !aside.classList.contains('-translate-x-full');
        const open = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;

        let backdrop = document.getElementById('mobileSidebarBackdrop');
        if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = 'mobileSidebarBackdrop';
            backdrop.className = 'fixed inset-0 bg-black/60 z-40 hidden md:hidden';
            backdrop.addEventListener('click', () => toggleMobileSidebar(false));
            document.body.appendChild(backdrop);
        }

        aside.classList.toggle('-translate-x-full', !open);
        backdrop.classList.toggle('hidden', !open);
        document.body.classList.toggle('overflow-hidden', open);
    }

    document.addEventListener('DOMContentLoaded', () => {
        cleanupLegacyKeys();
        const initLayout = async () => {
            await syncSession({ rerender: true });
            if (checkPagePermissions()) {
                renderDemoBar();
            }
        };
        if (window.I18n) {
            I18n.ready(initLayout);
        } else {
            initLayout();
        }

        document.addEventListener('click', (e) => {
            const wrap = document.getElementById('headerLangDropdownWrap');
            if (wrap && !wrap.contains(e.target)) {
                closeLangDropdown(false);
            }
            const userWrap = document.getElementById('headerUserDropdownWrap');
            if (userWrap && !userWrap.contains(e.target)) {
                document.getElementById('headerUserDropdown')?.classList.add('hidden');
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeAuthModal();
                const confirmModal = document.getElementById('globalConfirmModal');
                if (confirmModal) confirmModal.classList.add('hidden');
                document.getElementById('notifDropdownPopover')?.classList.add('hidden');
                document.getElementById('notifOptionsMenu')?.classList.add('hidden');
                document.getElementById('headerUserDropdown')?.classList.add('hidden');
                document.body.classList.remove('overflow-hidden');
                closeLangDropdown(true);
            }

            const menu = document.getElementById('headerLangMenu');
            if (menu && !menu.classList.contains('hidden') && menu.contains(document.activeElement)) {
                const items = Array.from(menu.querySelectorAll('.lang-dropdown-item'));
                const currentIndex = items.indexOf(document.activeElement);

                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const nextIndex = (currentIndex + 1) % items.length;
                    items[nextIndex].focus();
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    const prevIndex = (currentIndex - 1 + items.length) % items.length;
                    items[prevIndex].focus();
                } else if (e.key === 'Tab') {
                    closeLangDropdown(false);
                }
            }
        });
    });

    return {
        getDemoRole,
        setDemoRole,
        isLoggedIn,
        saveSession,
        syncSession,
        clearSession,
        getRedirectParam,
        resolvePostLoginRedirect,
        getDemoState,
        setDemoState,
        getCurrentUser,
        renderDemoBar,
        toggleDemoBarCollapse,
        showToast,
        showConfirmModal,
        openAuthModal,
        closeAuthModal,
        executeQuickLogin,
        requireAuth,
        formatDate,
        formatNumber,
        escapeHtml,
        getInitials,
        renderAvatar,
        renderHeader,
        renderSidebar,
        renderAdminSidebar,
        renderBottomNav,
        toggleMobileSidebar,
        toggleLangDropdown,
        openLangDropdown,
        closeLangDropdown,
        handleLangButtonKeydown,
        selectLanguage,
        basePath
    };
})();

