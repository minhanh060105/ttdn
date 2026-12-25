import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

// Helper chuyển đổi an toàn các trường BigInt sang String để serialize JSON
function serializePost(post: any) {
  if (!post) return null;
  return {
    ...post,
    id: post.id?.toString(),
    author_id: post.author_id?.toString(),
    publication_id: post.publication_id?.toString(),
    reviewed_by: post.reviewed_by ? post.reviewed_by.toString() : null,
    author: post.users_posts_author_idTousers ? {
      id: post.users_posts_author_idTousers.id?.toString(),
      display_name: post.users_posts_author_idTousers.display_name,
      handle: post.users_posts_author_idTousers.handle,
      avatar_url: post.users_posts_author_idTousers.avatar_url
    } : null,
    comments_count: post.comments ? post.comments.length : 0,
    reactions_count: post.reactions ? post.reactions.length : 0,
    like_count: post.reactions ? post.reactions.filter((r: any) => r.type === 'like').length : 0,
    love_count: post.reactions ? post.reactions.filter((r: any) => r.type === 'love').length : 0
  };
}

// =========================================================================
// 1. GET: Lấy danh sách bài viết (Hỗ trợ lọc status, author_id, category_id, slug, feed=recommended)
// =========================================================================
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const authorId = searchParams.get('author_id');
    const categoryId = searchParams.get('category_id');
    const slug = searchParams.get('slug');
    const feed = searchParams.get('feed'); // 'recommended'

    const where: any = {};

    if (slug) {
      where.slug = slug;
    }

    if (status) {
      where.status = status;
    } else if (!authorId && !slug) {
      // Mặc định ở trang chủ chỉ lấy bài đã xuất bản
      where.status = 'published';
    }

    if (authorId) {
      where.author_id = BigInt(authorId);
    }

    if (categoryId && categoryId !== 'all') {
      where.category_id = Number(categoryId);
    }

    let posts = await prisma.posts.findMany({
      where,
      include: {
        users_posts_author_idTousers: {
          select: {
            id: true,
            display_name: true,
            handle: true,
            avatar_url: true
          }
        },
        categories: true,
        languages: true,
        publications: true,
        comments: {
          where: { is_deleted: false },
          include: {
            users: {
              select: {
                id: true,
                display_name: true,
                handle: true,
                avatar_url: true
              }
            }
          },
          orderBy: { created_at: 'desc' }
        }
      },
      orderBy: { created_at: 'desc' }
    });

    // Nếu trang chủ gọi đề xuất: xáo trộn ngẫu nhiên
    if (feed === 'recommended') {
      posts = posts.sort(() => Math.random() - 0.5);
    }

    const postIds = posts.map((post) => post.id);
    const reactions = postIds.length
      ? await prisma.reactions.findMany({
          where: { target_type: 'post', target_id: { in: postIds } },
        })
      : [];
    const data = posts.map((post) =>
      serializePost({
        ...post,
        reactions: reactions.filter((reaction) => reaction.target_id === post.id),
      }),
    );

    return NextResponse.json({
      success: true,
      data: data
    });
  } catch (error: any) {
    console.error('Lỗi GET /api/posts:', error);
    return NextResponse.json(
      { success: false, message: 'Lỗi server khi lấy bài viết.', error: error.message },
      { status: 500 }
    );
  }
}

// =========================================================================
// 2. POST: Blogger tạo bài viết mới -> lưu vào MySQL với status "pending"
// =========================================================================
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      title,
      slug,
      content,
      content_html,
      thumbnail_url,
      cover_image,
      author_id,
      category_id,
      language_id,
      status
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json(
        { success: false, message: 'Tiêu đề bài viết không được để trống.' },
        { status: 400 }
      );
    }

    // 1. Chuẩn hóa slug
    const cleanTitle = title.trim();
    const baseSlug = (slug || cleanTitle)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
    const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    // 2. Xử lý an toàn thumbnail tránh lỗi P2000 (varchar 500)
    let safeThumbnail: string | null = null;
    const rawThumb = thumbnail_url || cover_image;
    if (rawThumb && typeof rawThumb === 'string') {
      const trimmed = rawThumb.trim();
      if (trimmed.length <= 500) {
        safeThumbnail = trimmed;
      } else {
        safeThumbnail = null; // Bỏ qua chuỗi Base64 dài để tránh lỗi DB
      }
    }

    // 3. Chuẩn hóa ID tác giả (author_id)
    const validAuthorId = BigInt(author_id || 2);

    // 4. Đảm bảo publication_id tồn tại (bảng posts bắt buộc NOT NULL)
    let publication = await prisma.publications.findFirst({
      where: { owner_id: validAuthorId }
    });

    if (!publication) {
      publication = await prisma.publications.create({
        data: {
          owner_id: validAuthorId,
          name: 'Bản tin cá nhân',
          slug: `newsletter-${validAuthorId}-${Date.now().toString().slice(-4)}`,
          description: 'Bản tin tác giả'
        }
      });
    }

    // 5. Kiểm tra danh mục
    let targetCatId = Number(category_id || 1);
    const categoryExists = await prisma.categories.findUnique({
      where: { id: targetCatId }
    });
    if (!categoryExists) {
      const firstCat = await prisma.categories.findFirst();
      if (!firstCat) {
        return NextResponse.json(
          { success: false, message: 'Cơ sở dữ liệu chưa có danh mục nào.' },
          { status: 400 }
        );
      }
      targetCatId = firstCat.id;
    }

    // 6. Kiểm tra ngôn ngữ
    let targetLangId = Number(language_id || 1);
    const langExists = await prisma.languages.findUnique({
      where: { id: targetLangId }
    });
    if (!langExists) {
      const firstLang = await prisma.languages.findFirst();
      if (!firstLang) {
        return NextResponse.json(
          { success: false, message: 'Cơ sở dữ liệu chưa có ngôn ngữ nào.' },
          { status: 400 }
        );
      }
      targetLangId = firstLang.id;
    }

    // 7. Lưu trực tiếp bài viết vào MySQL
    const postStatus = status || 'pending'; // 'pending' để admin kiểm duyệt
    const newPost = await prisma.posts.create({
      data: {
        title: cleanTitle,
        slug: uniqueSlug,
        content: content || content_html || '',
        thumbnail_url: safeThumbnail,
        status: postStatus,
        published_at: postStatus === 'published' ? new Date() : null,
        author_id: validAuthorId,
        publication_id: publication.id,
        category_id: targetCatId,
        language_id: targetLangId
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Tạo bài viết thành công!',
      data: serializePost(newPost)
    }, { status: 201 });

  } catch (error: any) {
    console.error('Lỗi POST /api/posts:', error);
    return NextResponse.json(
      { success: false, message: 'Lỗi server khi lưu bài viết.', error: error.message },
      { status: 500 }
    );
  }
}
