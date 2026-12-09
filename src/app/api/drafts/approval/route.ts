import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'
import { getGoogleDocContent } from '@/lib/googleDocs'

export async function PATCH(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { draftId } = await request.json()

    if (typeof draftId !== 'string' || !draftId.trim()) {
      return NextResponse.json(
        { error: 'A valid draft ID is required.' },
        { status: 400 }
      )
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (!user.googleAccessToken || !user.googleRefreshToken) {
      return NextResponse.json(
        { error: 'Reconnect Google Drive before approving this post.' },
        { status: 400 }
      )
    }

    const draft = await prisma.draft.findFirst({
      where: {
        id: draftId,
        userId: user.id,
        status: 'DETECTED',
      },
    })

    if (!draft) {
      return NextResponse.json(
        { error: 'Draft not found or already processed.' },
        { status: 404 }
      )
    }

    const platform = draft.targetPlatform?.toLowerCase()

    if (!platform || !['linkedin', 'facebook'].includes(platform)) {
      return NextResponse.json(
        { error: 'This draft has no valid publishing platform. Rescan Google Drive.' },
        { status: 400 }
      )
    }

    if (
      (platform === 'linkedin' && !user.linkedinAccessToken) ||
      (platform === 'facebook' &&
        (!user.facebookPageAccessToken || !user.facebookPageId))
    ) {
      return NextResponse.json(
        { error: `Connect your ${platform} account before approving this post.` },
        { status: 400 }
      )
    }

    const content = await getGoogleDocContent(
      draft.driveFileId,
      user.googleAccessToken,
      user.googleRefreshToken
    )

    if (!content) {
      return NextResponse.json(
        { error: 'The Google Doc has no readable text.' },
        { status: 400 }
      )
    }

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.draft.updateMany({
        where: {
          id: draft.id,
          userId: user.id,
          status: 'DETECTED',
        },
        data: { status: 'APPROVED' },
      })

      if (claimed.count !== 1) {
        throw new Error('This draft has already been approved or processed.')
      }

      await tx.platform.create({
        data: {
          draftId: draft.id,
          name: platform,
          caption: content,
          hashtags: '',
          approved: true,
        },
      })
    })

    return NextResponse.json({
      success: true,
      message: 'Post approved and scheduled.',
    })
  } catch (error) {
    console.error('Post approval error:', error)

    return NextResponse.json(
      {
        error: error instanceof Error
          ? error.message
          : 'Unable to approve this post.',
      },
      { status: 500 }
    )
  }
}
