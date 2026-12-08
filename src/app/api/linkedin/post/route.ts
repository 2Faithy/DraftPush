import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'
import {
  getFirstGoogleDocImage,
  uploadImageToLinkedIn,
  createLinkedInPost,
} from '@/lib/linkedin'

export async function POST(request: NextRequest) {
  let claimedDraftId: string | null = null

  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const platformId = body?.platformId

    if (typeof platformId !== 'string' || !platformId.trim()) {
      return NextResponse.json(
        { error: 'A valid platform ID is required' },
        { status: 400 }
      )
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (!user?.linkedinAccessToken || !user.linkedinUserId) {
      return NextResponse.json(
        { error: 'LinkedIn not connected' },
        { status: 400 }
      )
    }

    const platform = await prisma.platform.findFirst({
      where: {
        id: platformId,
        name: 'linkedin',
        approved: true,
        publishedAt: null,
        draft: {
          userId: user.id,
          status: 'AI_GENERATED',
        },
      },
      include: { draft: true },
    })

    if (!platform) {
      return NextResponse.json(
        { error: 'Approved, unpublished LinkedIn caption not found' },
        { status: 404 }
      )
    }

    const claim = await prisma.draft.updateMany({
      where: {
        id: platform.draftId,
        userId: user.id,
        status: 'AI_GENERATED',
        platforms: {
          some: {
            id: platform.id,
            name: 'linkedin',
            approved: true,
            publishedAt: null,
          },
        },
      },
      data: { status: 'SCHEDULED' },
    })

    if (claim.count !== 1) {
      return NextResponse.json(
        { error: 'This draft is already being published or is no longer approved' },
        { status: 409 }
      )
    }

    claimedDraftId = platform.draftId

    const text = [
      platform.draft.postTitle,
      platform.caption,
      platform.hashtags,
    ]
      .filter(Boolean)
      .join('\n\n')

    const image = await getFirstGoogleDocImage(
      platform.draft.driveFileId,
      user.googleAccessToken!,
      user.googleRefreshToken!
    )

    const imageUrn = image
      ? await uploadImageToLinkedIn(
          user.linkedinAccessToken,
          user.linkedinUserId,
          image
        )
      : undefined

    const success = await createLinkedInPost(
      user.linkedinAccessToken,
      user.linkedinUserId,
      text,
      imageUrn
    )

    if (!success) {
      await prisma.draft.updateMany({
        where: { id: claimedDraftId, status: 'SCHEDULED' },
        data: { status: 'AI_GENERATED' },
      })

      claimedDraftId = null

      return NextResponse.json(
        { error: 'LinkedIn post failed' },
        { status: 400 }
      )
    }

    await prisma.$transaction(async (tx) => {
      await tx.platform.update({
        where: { id: platform.id },
        data: { publishedAt: new Date() },
      })

      const remainingApprovedPosts = await tx.platform.count({
        where: {
          draftId: platform.draftId,
          name: { in: ['linkedin', 'facebook'] },
          approved: true,
          publishedAt: null,
        },
      })

      await tx.draft.update({
        where: { id: platform.draftId },
        data: {
          status: remainingApprovedPosts > 0
            ? 'AI_GENERATED'
            : 'PUBLISHED',
        },
      })
    })

    claimedDraftId = null

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('LinkedIn publishing error:', err)

    if (claimedDraftId) {
      try {
        await prisma.draft.updateMany({
          where: { id: claimedDraftId, status: 'SCHEDULED' },
          data: { status: 'AI_GENERATED' },
        })
      } catch (resetError) {
        console.error('Could not release publishing claim')
      }
    }

    return NextResponse.json(
      { error: 'An unexpected error occurred while publishing' },
      { status: 500 }
    )
  }
}
