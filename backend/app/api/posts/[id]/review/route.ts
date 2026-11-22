import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Unwrap params (Next.js 15+)
    const { id } = await params;
    if (!id) {
      return NextResponse.json(
        { success: false, message: 'Thiếu Post ID.' },
        { status: 400 }
      );
    }
    const postId = BigInt(id);

    const body = await request.json();
    const { action, reject_reason, reviewer_id } = body;
    // action: 'approve' | 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json(
        { success: false, message: 'Hành động không hợp lệ. Chỉ chấp nhận approve hoặc reject.' },
        { status: 400 }
      );
    }

    const reviewerId = BigInt(reviewer_id || 1);

    // 2. Thiết lập dữ liệu cập nhật theo hành động của Admin
    const updateData: any = {
      reviewed_by: reviewerId,
      reviewed_at: new Date()
    };

    if (action === 'approve') {
      updateData.status = 'published';
      updateData.published_at = new Date();
      updateData.reject_reason = null;
    } else {
      updateData.status = 'rejected';
      updateData.reject_reason = reject_reason?.trim() || 'Nội dung chưa đáp ứng tiêu chuẩn cộng đồng.';
    }

    // 3. Cập nhật trạng thái trực tiếp trong MySQL
    const updatedPost = await prisma.posts.update({
      where: { id: postId },
      data: updateData
    });

    return NextResponse.json({
      success: true,
      message: action === 'approve' ? 'Đã phê duyệt bài viết thành công!' : 'Đã từ chối bài viết kèm lý do.',
      data: {
        id: updatedPost.id.toString(),
        status: updatedPost.status,
        reject_reason: updatedPost.reject_reason,
        reviewed_by: updatedPost.reviewed_by?.toString(),
        reviewed_at: updatedPost.reviewed_at
      }
    });

  } catch (error: any) {
    console.error('Lỗi khi duyệt bài:', error);
    return NextResponse.json(
      { success: false, message: 'Lỗi server khi cập nhật trạng thái bài viết.', error: error.message },
      { status: 500 }
    );
  }
}