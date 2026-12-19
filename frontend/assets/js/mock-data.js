/**
 * mock-data.js - Đã chuyển toàn bộ dữ liệu mock sang chú thích.
 * Chỉ nạp tài khoản thật từ localStorage để tương thích tạm với các trang cũ
 * trong lúc chuyển hẳn sang API NestJS (http://localhost:3000/api).
 */

window.MockData = (function () {
    // 1. ROLES (tạm giữ khung cơ bản cho các trang chưa gọi API)
    const roles = [
        { id: 1, name: 'admin', description: 'Quản trị viên' },
        { id: 2, name: 'blogger', description: 'Tác giả' },
        { id: 3, name: 'user', description: 'Độc giả' }
    ];
    /*
    const roles = [
        { id: 1, name: 'admin', description: 'Quản trị viên toàn quyền hệ thống' },
        { id: 2, name: 'blogger', description: 'Tác giả viết bài, xuất bản ghi chú' },
        { id: 3, name: 'user', description: 'Độc giả tương tác, bình luận, theo dõi' }
    ];
    */

    // 2. USERS (không dùng seed cứng; chỉ lấy user thật từ localStorage)
    const users = [];
    /*
    const users = [
        {
            id: 1,
            email: 'admin@substack.vn',
            password: 'admin123',
            handle: 'nguyenadmin',
            display_name: 'Nguyễn Văn Quản Trị Viên Hệ Thống',
            bio: 'Trưởng ban điều hành nội dung và an ninh mạng của Substack Clone. Đam mê mã nguồn mở.',
            avatar_url: 'https://i.pravatar.cc/150?u=nguyenadmin',
            role_id: 1,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-01-10T08:00:00Z'
        },
        {
            id: 2,
            email: 'lequyen.mod@substack.vn',
            handle: 'lequyen_mod',
            display_name: 'Lê Hoàng Quyên (Moderator)',
            bio: 'Chuyên viên kiểm duyệt nội dung và hỗ trợ cộng đồng tác giả.',
            avatar_url: 'https://i.pravatar.cc/150?u=lequyen_mod',
            role_id: 1,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-01-15T09:30:00Z'
        },
        {
            id: 3,
            email: 'hhoanganh0710@gmail.com',
            password: '12345678',
            handle: 'hhoanganh0710',
            display_name: 'Phạm Đình Hoàng Anh',
            bio: 'Kỹ sư phần mềm đam mê System Architecture, Microservices, Next.js và trải nghiệm người dùng hiện đại.',
            avatar_url: 'https://i.pravatar.cc/150?u=hhoanganh0710',
            role_id: 2,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-02-01T10:00:00Z'
        },
        {
            id: 4,
            email: 'tranminh.cloud@gmail.com',
            handle: 'tranminh_tech',
            display_name: 'Trần Minh - Cloud & DevOps Specialist',
            bio: 'Chia sẻ kinh nghiệm thực chiến về hạ tầng Kubernetes, CI/CD và chi phí Cloud Native.',
            avatar_url: 'https://i.pravatar.cc/150?u=tranminh_tech',
            role_id: 2,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-02-14T11:20:00Z'
        },
        {
            id: 5,
            email: 'bui.lanhuong.art@gmail.com',
            handle: 'lanhuong_art',
            display_name: 'Bùi Lan Hương - UI Designer',
            bio: 'Nhà thiết kế thị giác, đam mê Typography, Dark Theme và Minimalism.',
            avatar_url: 'https://i.pravatar.cc/150?u=lanhuong_art',
            role_id: 2,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-02-20T14:10:00Z'
        },
        {
            id: 6,
            email: 'dangmaihoa@gmail.com',
            password: 'user123',
            handle: 'maihoa_reader',
            display_name: 'Đặng Mai Hoa',
            bio: 'Độc giả yêu sách triết học phương Đông, thói quen ghi chú atomic notes.',
            avatar_url: 'https://i.pravatar.cc/150?u=maihoa_reader',
            role_id: 3,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-03-01T15:00:00Z'
        },
        {
            id: 7,
            email: 'vutuananh.hust@gmail.com',
            handle: 'tuananh_coder',
            display_name: 'Vũ Tuấn Anh',
            bio: 'Sinh viên công nghệ thông tin, đang tìm hiểu về thuật toán và distributed systems.',
            avatar_url: 'https://i.pravatar.cc/150?u=tuananh_coder',
            role_id: 3,
            is_active: true,
            ban_reason: null,
            banned_at: null,
            created_at: '2024-03-10T16:40:00Z'
        },
        {
            id: 8,
            email: 'quangcao.spammer247@gmail.com',
            password: 'spammer123',
            handle: 'quangcao_spammer',
            display_name: 'Đại Lý Tăng Like Kéo Sub Siêu Rẻ Nhất Quả Đất',
            bio: 'Chuyên cung cấp tương tác ảo, bán tài khoản giá rẻ, liên hệ Zalo 0999xxxxxx.',
            avatar_url: 'https://i.pravatar.cc/150?u=quangcao_spammer',
            role_id: 3,
            is_active: false,
            ban_reason: 'Vi phạm quy định chống Spam, phát tán bình luận quảng cáo độc hại liên tục.',
            banned_at: '2024-04-12T16:45:00Z',
            created_at: '2024-04-01T08:00:00Z'
        }
    ];
    */

    // Khôi phục tài khoản thật từ localStorage (ưu tiên auth_user từ API NestJS)
    try {
        const storedUser =
            JSON.parse(localStorage.getItem('auth_user') || 'null') ||
            JSON.parse(localStorage.getItem('registered_user') || 'null');
        if (storedUser && storedUser.handle && !users.some(u => u.handle === storedUser.handle)) {
            users.push(storedUser);
        }
    } catch (e) { /* dữ liệu hỏng thì bỏ qua */ }

    /*
    users.forEach(u => {
        const savedAvatar = localStorage.getItem('avatar_' + u.handle);
        if (savedAvatar) u.avatar_url = savedAvatar;
    });
    */

    // 3. LANGUAGES
    const languages = [
        { id: 1, code: 'vi', name: 'Tiếng Việt', is_active: true, is_default: true },
        { id: 2, code: 'en', name: 'English', is_active: true, is_default: false }
    ];
    /*
    const languages = [
        { id: 1, code: 'vi', name: 'Tiếng Việt', is_active: true, is_default: true },
        { id: 2, code: 'en', name: 'English', is_active: true, is_default: false },
        { id: 3, code: 'ja', name: '日本語 (Japanese)', is_active: false, is_default: false }
    ];
    */

    // 4. TAGS (đã tắt mock)
    const tags = [];
    /*
    const tags = [
        { id: 1, name: 'Công nghệ', slug: 'cong-nghe', description: 'Kiến trúc hệ thống, phần mềm và xu hướng số' },
        { id: 2, name: 'Trí tuệ nhân tạo', slug: 'tri-tue-nhan-tao', description: 'LLMs, Prompt Engineering, Agentic AI' },
        { id: 3, name: 'Kinh doanh & Startup', slug: 'kinh-doanh', description: 'Mô hình kinh doanh, gọi vốn và phát triển sản phẩm' },
        { id: 4, name: 'Thiết kế UI/UX', slug: 'thiet-ke-ui-ux', description: 'Trải nghiệm người dùng, Design System và Micro-interactions' },
        { id: 5, name: 'Triết học & Cuộc sống', slug: 'triet-hoc-cuoc-song', description: 'Tư duy phản biện, tâm lý học và nhân sinh quan' },
        { id: 6, name: 'Lập trình Web', slug: 'lap-trinh-web', description: 'HTML/CSS/JS, Tailwind, Next.js và hiệu năng' },
        { id: 7, name: 'DevOps & Cloud', slug: 'devops-cloud', description: 'Docker, Kubernetes, AWS, CI/CD pipelines' },
        { id: 8, name: 'Kỹ năng phát triển', slug: 'ky-nang-phat-trien', description: 'Phương pháp học tập sâu, quản trị thời gian' }
    ];
    */

    // 5.1 CATEGORIES (đã tắt mock)
    const categories = [];
    /*
    const categories = [
        { id: 1, name: 'Công nghệ & Phần mềm', slug: 'cong-nghe-phan-mem', description: 'Kiến trúc hệ thống, backend, frontend và mã nguồn mở', post_count: 6, is_active: true, created_at: '2024-01-10T08:00:00Z' },
        { id: 2, name: 'Hạ tầng Cloud & DevOps', slug: 'ha-tang-cloud-devops', description: 'Kubernetes, Docker, CI/CD và giải pháp điện toán đám mây', post_count: 4, is_active: true, created_at: '2024-01-15T09:00:00Z' },
        { id: 3, name: 'Thiết kế UI/UX & Typography', slug: 'thiet-ke-ui-ux', description: 'Trải nghiệm người dùng, Design tokens và Typography chuẩn công thái học', post_count: 3, is_active: true, created_at: '2024-02-01T10:00:00Z' },
        { id: 4, name: 'Trí tuệ nhân tạo (AI)', slug: 'tri-tue-nhan-tao', description: 'LLMs, Prompt Engineering, Agentic AI và ứng dụng thực tế', post_count: 5, is_active: true, created_at: '2024-02-15T11:00:00Z' },
        { id: 5, name: 'Đời sống & Góc nhìn Tác giả', slug: 'doi-song-goc-nhin', description: 'Tản văn, kinh nghiệm sống và triết lý làm việc', post_count: 2, is_active: true, created_at: '2024-03-01T12:00:00Z' },
        { id: 6, name: 'Kinh doanh & Khởi nghiệp', slug: 'kinh-doanh-khoi-nghiep', description: 'Mô hình kinh doanh số, tăng trưởng và tài chính cá nhân', post_count: 1, is_active: false, created_at: '2024-03-10T14:00:00Z' }
    ];
    */

    // 6. POSTS (đã tắt mock)
    const posts = [];
    /*
    const posts = [ ... toàn bộ 16 bài viết mẫu ... ];
    categories.forEach(cat => {
        cat.post_count = posts.filter(p => p.category_id === cat.id && !p.deleted_at).length;
    });
    */

    // 7. POST_TAGS (đã tắt mock)
    const post_tags = [];
    /* const post_tags = [ ... ]; */

    // 8. NOTES (đã tắt mock)
    const notes = [];
    /* const notes = [ ... ]; */

    // 9. COMMENTS (đã tắt mock)
    const comments = [];
    /* const comments = [ ... ]; */

    // 10. FOLLOWS (đã tắt mock)
    const follows = [];
    /* const follows = [ ... ]; */

    // 11. REACTIONS (đã tắt mock)
    const reactions = [];
    /* const reactions = [ ... ]; */

    // 12. REPORTS (đã tắt mock)
    const reports = [];
    /* const reports = [ ... ]; */

    // 13. TRUY VẤN DÙNG CHUNG (tạm giữ chữ ký hàm để không vỡ trang cũ)
    function getNotesByUser(userId) {
        return notes.filter(n => n.author_id === userId);
    }

    function getPublishedPostsByUser(userId) {
        return posts.filter(p => p.author_id === userId && p.status === 'published' && !p.deleted_at);
    }

    function getFollowers(userId) {
        const followerIds = follows.filter(f => f.following_id === userId).map(f => f.follower_id);
        return users.filter(u => followerIds.includes(u.id) && u.is_active !== false);
    }

    function getFollowing(userId) {
        const followingIds = follows.filter(f => f.follower_id === userId).map(f => f.following_id);
        return users.filter(u => followingIds.includes(u.id) && u.is_active !== false);
    }

    function isFollowing(followerId, followingId) {
        return follows.some(f => f.follower_id === followerId && f.following_id === followingId);
    }

    function toggleFollow(followerId, followingId) {
        const idx = follows.findIndex(f => f.follower_id === followerId && f.following_id === followingId);
        if (idx !== -1) {
            follows.splice(idx, 1);
            return false;
        }
        follows.push({ follower_id: followerId, following_id: followingId });
        return true;
    }

    function getCategoryPostCount(categoryId) {
        return posts.filter(p => p.category_id === categoryId && !p.deleted_at).length;
    }

    function getCategoryById(categoryId) {
        return categories.find(c => c.id === categoryId) || null;
    }

    function getLanguageById(languageId) {
        return languages.find(l => l.id === languageId) || null;
    }

    return {
        roles,
        users,
        languages,
        tags,
        categories,
        posts,
        post_tags,
        notes,
        comments,
        follows,
        reactions,
        reports,
        getNotesByUser,
        getPublishedPostsByUser,
        getFollowers,
        getFollowing,
        isFollowing,
        toggleFollow,
        getCategoryPostCount,
        getCategoryById,
        getLanguageById
    };
})();
