import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { post_id, user_id, content } = body;

    if (!content || !content.trim()) {
      return NextResponse.json({ success: false, message: 'Nội dung bình luận không được trống.' }, { status: 400 });
    }

    const newComment = await prisma.comments.create({
      data: {
        post_id: BigInt(post_id),
        user_id: BigInt(user_id || 2),
        content: content.trim()
      },
      include: {
        users: { select: { id: true, display_name: true, handle: true, avatar_url: true } }
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        id: newComment.id.toString(),
        post_id: newComment.post_id.toString(),
        user_id: newComment.user_id.toString(),
        content: newComment.content,
        created_at: newComment.created_at,
        user: newComment.users ? {
          ...newComment.users,
          id: newComment.users.id.toString()
        } : null
      }
    }, { status: 201 });
  } catch (error: any) {
    console.error('Lỗi POST /api/comments:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}