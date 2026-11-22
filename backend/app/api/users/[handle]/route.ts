import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  try {
    const { handle } = await params;
    const cleanHandle = decodeURIComponent(handle).trim().toLowerCase();

    // 1. Tìm user theo handle trong MySQL
    const user = await prisma.users.findUnique({
      where: { handle: cleanHandle },
      include: {
        roles: true
      }
    });

    if (!user) {
      return NextResponse.json(
        { success: false, message: `Không tìm thấy người dùng với handle @${cleanHandle}` },
        { status: 404 }
      );
    }

    // 2. Lấy các bài viết đã xuất bản của user này
    const posts = await prisma.posts.findMany({
      where: {
        author_id: user.id,
        status: 'published'
      },
      orderBy: { created_at: 'desc' }
    });

    // 3. Lấy các ghi chú của user này
    const notes = await prisma.notes.findMany({
      where: {
        author_id: user.id
      },
      orderBy: { created_at: 'desc' }
    });

    // 4. Đếm số người theo dõi và đang theo dõi
    const followersCount = await prisma.follows.count({
      where: { following_id: user.id }
    });
    const followingCount = await prisma.follows.count({
      where: { follower_id: user.id }
    });

    return NextResponse.json({
      success: true,
      data: {
        id: user.id.toString(),
        email: user.email,
        handle: user.handle,
        display_name: user.display_name,
        bio: user.bio,
        avatar_url: user.avatar_url,
        role_id: user.role_id,
        role: user.roles?.code || (user.role_id === 1 ? 'admin' : (user.role_id === 2 ? 'blogger' : 'user')),
        followers_count: followersCount,
        following_count: followingCount,
        posts: posts.map(p => ({
          ...p,
          id: p.id.toString(),
          author_id: p.author_id.toString(),
          publication_id: p.publication_id.toString(),
          reviewed_by: p.reviewed_by ? p.reviewed_by.toString() : null
        })),
        notes: notes.map(n => ({
          ...n,
          id: n.id.toString(),
          author_id: n.author_id.toString()
        }))
      }
    });

  } catch (error: any) {
    console.error('Lỗi GET /api/users/[handle]:', error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  try {
    const { handle } = await params;
    const currentHandle = decodeURIComponent(handle).trim().toLowerCase();
    const body = await request.json();
    const { display_name, handle: newHandle, bio, avatar_url } = body;

    const existingUser = await prisma.users.findUnique({
      where: { handle: currentHandle }
    });

    if (!existingUser) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy tài khoản cần cập nhật.' },
        { status: 404 }
      );
    }

    const cleanNewHandle = (newHandle || currentHandle).trim().toLowerCase();

    // Nếu đổi sang handle mới, kiểm tra trùng
    if (cleanNewHandle !== currentHandle) {
      const duplicate = await prisma.users.findUnique({
        where: { handle: cleanNewHandle }
      });
      if (duplicate) {
        return NextResponse.json(
          { success: false, message: 'Handle này đã được sử dụng.' },
          { status: 409 }
        );
      }
    }

    let safeAvatar = avatar_url?.trim() || null;
    if (safeAvatar && safeAvatar.length > 500) {
      safeAvatar = `https://i.pravatar.cc/150?u=${cleanNewHandle}`;
    }

    const updated = await prisma.users.update({
      where: { id: existingUser.id },
      data: {
        display_name: (display_name || existingUser.display_name).trim(),
        handle: cleanNewHandle,
        bio: bio !== undefined ? bio?.trim() : existingUser.bio,
        avatar_url: safeAvatar,
        updated_at: new Date()
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Cập nhật thành công!',
      user: {
        id: updated.id.toString(),
        handle: updated.handle,
        display_name: updated.display_name,
        bio: updated.bio,
        avatar_url: updated.avatar_url,
        role_id: updated.role_id
      }
    });

  } catch (error: any) {
    console.error('Lỗi PUT /api/users/[handle]:', error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}