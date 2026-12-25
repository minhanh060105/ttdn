import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ success: false, message: 'Thiếu ID publication hợp lệ.' }, { status: 400 });
    }

    const publication = await prisma.publications.findUnique({
      where: { id: BigInt(id) },
      include: {
        posts: {
          where: { status: 'published' },
          orderBy: { created_at: 'desc' },
        },
      },
    });

    if (!publication) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy ấn phẩm.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      publication: {
        ...publication,
        id: publication.id.toString(),
        owner_id: publication.owner_id.toString(),
        posts: publication.posts.map((post) => ({ ...post, id: post.id.toString(), author_id: post.author_id.toString(), publication_id: post.publication_id.toString() })),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi truy vấn ấn phẩm.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
