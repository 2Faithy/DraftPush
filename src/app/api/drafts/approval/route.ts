
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'

export async function PATCH(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { platformId, approved } = body

    if (
      typeof platformId !== 'string' ||
      !platformId.trim() ||
      typeof approved !== 'boolean'
    ) {
      return NextResponse.json(
        { error: 'A valid platform ID and approval status are required' },
        { status: 400 }
      )
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const platform = await prisma.platform.findFirst({
      where: {
        id: platformId,
        name: { in: ['linkedin', 'facebook'] },
        publishedAt: null,
        draft: {
          userId: user.id,
          status: { in: ['AI_GENERATED', 'PUBLISHED'] },
        },
      },
      include: { draft: true },
    })

    if (!platform) {
      return NextResponse.json(
        { error: 'Unpublished platform caption not found' },
        { status: 404 }
      )
    }

    await prisma.$transaction(async (tx) => {
      await tx.platform.update({
        where: { id: platform.id },
        data: { approved },
      })

      if (approved && platform.draft.status === 'PUBLISHED') {
        await tx.draft.update({
          where: { id: platform.draftId },
          data: { status: 'AI_GENERATED' },
        })
      }
    })

    return NextResponse.json({
      success: true,
      approved,
    })
  } catch (err) {
    console.error('Draft approval error:', err)

    return NextResponse.json(
      { error: 'Unable to update caption approval' },
      { status: 500 }
    )
  }
}
