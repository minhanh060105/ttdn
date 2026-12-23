(function (global) {
    const VIEW_KEYS = [
        'views_count',
        'view_count',
        'views',
        'viewsCount',
        'viewCount',
        'total_views'
    ];

    function resolveApiOrigin() {
        if (global.API_ORIGIN) return String(global.API_ORIGIN).replace(/\/+$/, '');
        if (typeof global.resolveApiOrigin === 'function') {
            return String(global.resolveApiOrigin()).replace(/\/+$/, '');
        }
        const host = global.location?.hostname || '';
        return ['localhost', '127.0.0.1'].includes(host)
            ? 'http://localhost:3000'
            : 'https://api.mikhangduong.id.vn';
    }

    function getPostViews(post) {
        if (!post || typeof post !== 'object') return 0;

        for (const k of VIEW_KEYS) {
            if (post[k] !== undefined && post[k] !== null && post[k] !== '') {
                const n = Number(post[k]);
                if (!Number.isNaN(n)) return Math.max(0, n);
            }
        }

        const nested = post.stats?.views_count ?? post.stats?.view_count ?? post.stats?.views;
        if (nested !== undefined && nested !== null) {
            const n = Number(nested);
            if (!Number.isNaN(n)) return Math.max(0, n);
        }

        return 0;
    }

    function applyServerViewCount(post, serverViews) {
        if (!post || serverViews === undefined || serverViews === null) return 0;
        const n = Number(serverViews);
        if (Number.isNaN(n)) return getPostViews(post);
        const safe = Math.max(0, n);
        post.views_count = safe;
        post.view_count = safe;
        return safe;
    }

    async function trackPostViewOnce(options) {
        const {
            apiBase = resolveApiOrigin(),
            post,
            onUpdated
        } = options || {};

        if (!post || post.id === undefined || post.id === null) return getPostViews(post);

        const dedupeKey = `viewed_post_${post.id}`;
        if (global.sessionStorage && sessionStorage.getItem(dedupeKey)) {
            return getPostViews(post);
        }

        const base = String(apiBase || resolveApiOrigin()).replace(/\/+$/, '');
        const url = `${base}/posts/${encodeURIComponent(post.id)}/view`;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                cache: 'no-store'
            });
            if (!res.ok) return getPostViews(post);

            const data = await res.json().catch(() => ({}));
            const nextViews =
                data?.views_count ??
                data?.view_count ??
                data?.data?.views_count ??
                data?.data?.view_count ??
                (getPostViews(post) + 1);

            const finalViews = applyServerViewCount(post, nextViews);
            if (global.sessionStorage) sessionStorage.setItem(dedupeKey, '1');
            if (typeof onUpdated === 'function') onUpdated(finalViews);
            return finalViews;
        } catch (_) {
            return getPostViews(post);
        }
    }

    global.ViewsHelper = {
        getPostViews,
        applyServerViewCount,
        trackPostViewOnce
    };
})(window);
