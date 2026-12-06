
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
        name: 'linkedin',
        publishedAt: null,
        draft: {
          userId: user.id,
          status: 'AI_GENERATED',
        },
      },
    })

    if (!platform) {
      return NextResponse.json(
        { error: 'Unpublished LinkedIn caption not found' },
        { status: 404 }
      )
    }

    const updated = await prisma.platform.update({
      where: { id: platform.id },
      data: { approved },
    })

    return NextResponse.json({
      success: true,
      approved: updated.approved,
    })
  } catch (err) {
    console.error('Draft approval error:', err)

    return NextResponse.json(
      { error: 'Unable to update caption approval' },
      { status: 500 }
    )
  }
}
