import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { scanDriveForDrafts } from '@/lib/scanDrive'

export async function GET() {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (!user?.googleAccessToken || !user.googleRefreshToken) {
      return NextResponse.json(
        { error: 'Drive not connected' },
        { status: 400 }
      )
    }

    const result = await scanDriveForDrafts(
      user.googleAccessToken,
      user.googleRefreshToken
    )

    const { drafts, credentials } = result

    if (credentials.access_token) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          googleAccessToken: credentials.access_token,
          ...(credentials.refresh_token
            ? { googleRefreshToken: credentials.refresh_token }
            : {}),
        },
      })
    }

    let saved = 0
    let updated = 0
    let skipped = 0

    for (const draft of drafts) {
      const existing = await prisma.draft.findFirst({
        where: {
          driveFileId: draft.driveFileId,
          userId: user.id,
        },
        select: {
          id: true,
          status: true,
          platforms: {
            select: { publishedAt: true },
          },
        },
      })

      if (existing) {
        const canSyncApproved =
          existing.status === 'APPROVED' &&
          existing.platforms.length > 0 &&
          existing.platforms.every((platform) => !platform.publishedAt)

        if (existing.status === 'DETECTED' || canSyncApproved) {
          await prisma.draft.update({
            where: { id: existing.id },
            data: {
              rawTitle: draft.rawTitle,
              postTitle: draft.postTitle,
              publishDate: draft.publishDate,
              userCaption: draft.userCaption,
              targetPlatform: draft.targetPlatform,
            },
          })

          updated++
        } else {
          skipped++
        }

        continue
      }

      await prisma.draft.create({
        data: {
          userId: user.id,
          driveFileId: draft.driveFileId,
          rawTitle: draft.rawTitle,
          postTitle: draft.postTitle,
          publishDate: draft.publishDate,
          userCaption: draft.userCaption,
          targetPlatform: draft.targetPlatform,
          status: 'DETECTED',
        },
      })

      saved++
    }

    return NextResponse.json({
      found: drafts.length,
      saved,
      updated,
      skipped,
    })
  } catch (error) {
    console.error('Google Drive scan failed:', error)

    return NextResponse.json(
      { error: 'Unable to scan Google Drive. Please try again.' },
      { status: 500 }
    )
  }
}
