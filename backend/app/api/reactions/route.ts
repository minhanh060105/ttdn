import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { user_id, target_type, target_id, type } = body;

    const userId = BigInt(user_id || 2);
    const targetId = BigInt(target_id);
    const reactionType = type || 'like';

    // Kiểm tra đã phản hồi chưa
    const existing = await prisma.reactions.findFirst({
      where: {
        user_id: userId,
        target_type: target_type || 'post',
        target_id: targetId
      }
    });

    if (existing) {
      if (existing.type === reactionType) {
        // Bấm lại lần nữa -> Hủy cảm xúc (Toggle)
        await prisma.reactions.delete({ where: { id: existing.id } });
        return NextResponse.json({ success: true, action: 'removed' });
      } else {
        // Đổi loại cảm xúc
        await prisma.reactions.update({
          where: { id: existing.id },
          data: { type: reactionType }
        });
        return NextResponse.json({ success: true, action: 'updated', type: reactionType });
      }
    }

    const newReaction = await prisma.reactions.create({
      data: {
        user_id: userId,
        target_type: target_type || 'post',
        target_id: targetId,
        type: reactionType
      }
    });

    return NextResponse.json({
      success: true,
      action: 'created',
      data: { id: newReaction.id.toString(), type: newReaction.type }
    }, { status: 201 });

  } catch (error: any) {
    console.error('Lỗi POST /api/reactions:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}