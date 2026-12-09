import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { scanDriveForDrafts } from '@/lib/scanDrive'
import {
  getFirstGoogleDocImage,
  uploadImageToLinkedIn,
  createLinkedInPost,
} from '@/lib/linkedin'
import { publishFacebookPagePost } from '@/lib/facebook'

export async function GET(request: NextRequest) {
  const authorization = request.headers.get('authorization')
  const expectedSecret = process.env.CRON_SECRET

  if (!expectedSecret || authorization !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  let totalScanned = 0
  let totalPublished = 0
  let totalFailed = 0

  // Get all users with Drive connected
  const users = await prisma.user.findMany({
    where: {
      googleAccessToken: { not: null },
      googleRefreshToken: { not: null },
    },
  })

  for (const user of users) {
    try {
      // Step 1: Scan Drive for new drafts
      const scanResult = await scanDriveForDrafts(
        user.googleAccessToken!,
        user.googleRefreshToken!
      )

      const { drafts, credentials } = scanResult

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

        user.googleAccessToken = credentials.access_token
      }

      if (credentials.refresh_token) {
        user.googleRefreshToken = credentials.refresh_token
      }

      for (const draft of drafts) {
        if (!draft) continue
        const existing = await prisma.draft.findFirst({
          where: { driveFileId: draft.driveFileId, userId: user.id },
        })
        if (!existing) {
          await prisma.draft.create({
            data: {
              userId: user.id,
              driveFileId: draft.driveFileId,
              rawTitle: draft.rawTitle,
              postTitle: draft.postTitle,
              publishDate: draft.publishDate || new Date(),
              userCaption: draft.userCaption,
targetPlatform: draft.targetPlatform,
status: 'DETECTED',
            },
          })
          totalScanned++
        }
      }

      // Step 3: Publish due drafts to approved platforms
      const dueDrafts = await prisma.draft.findMany({
        where: {
          userId: user.id,
          status: 'APPROVED',
          publishDate: { lte: now },
          platforms: {
            some: {
              approved: true,
              publishedAt: null,
              name: { in: ['linkedin', 'facebook'] },
            },
          },
        },
        include: { platforms: true },
      })

      for (const draft of dueDrafts) {
        const eligiblePlatforms = draft.platforms.filter(
          p => p.approved && !p.publishedAt &&
            ['linkedin', 'facebook'].includes(p.name)
        )

        for (const platform of eligiblePlatforms) {
          const isLinkedIn = platform.name === 'linkedin'
          const isFacebook = platform.name === 'facebook'

          if (
            (isLinkedIn && (!user.linkedinAccessToken || !user.linkedinUserId)) ||
            (isFacebook && (!user.facebookPageAccessToken || !user.facebookPageId))
          ) {
            continue
          }

          const claim = await prisma.draft.updateMany({
            where: {
              id: draft.id,
              userId: user.id,
              status: 'APPROVED',
              platforms: {
                some: {
                  id: platform.id,
                  approved: true,
                  publishedAt: null,
                },
              },
            },
            data: { status: 'SCHEDULED' },
          })

          if (claim.count !== 1) continue

          try {
            const image = await getFirstGoogleDocImage(
              draft.driveFileId,
              user.googleAccessToken!,
              user.googleRefreshToken!
            )

            const text = platform.caption

            let success = false

            if (isLinkedIn) {
              const imageUrn = image
                ? await uploadImageToLinkedIn(
                    user.linkedinAccessToken!,
                    user.linkedinUserId!,
                    image
                  )
                : undefined

              success = await createLinkedInPost(
                user.linkedinAccessToken!,
                user.linkedinUserId!,
                text,
                imageUrn
              )
            }

            if (isFacebook) {
              success = await publishFacebookPagePost({
                pageId: user.facebookPageId!,
                accessToken: user.facebookPageAccessToken!,
                message: text,
                image,
              })
            }

            if (success) {
              await prisma.$transaction(async (tx) => {
                await tx.platform.update({
                  where: { id: platform.id },
                  data: { publishedAt: new Date() },
                })

                const remainingApprovedPosts = await tx.platform.count({
  where: {
    draftId: draft.id,
    name: { in: ['linkedin', 'facebook'] },
    approved: true,
    publishedAt: null,
  },
})

                await tx.draft.update({
                  where: { id: draft.id },
                  data: {
                    status: remainingApprovedPosts > 0
                      ? 'APPROVED'
                      : 'PUBLISHED',
                  },
                })
              })

              totalPublished++
            } else {
              await prisma.draft.updateMany({
                where: { id: draft.id, status: 'SCHEDULED' },
                data: { status: 'APPROVED' },
              })

              totalFailed++
            }
          } catch (err) {
            console.error(
              `Failed to publish ${platform.name} for draft ${draft.id}:`,
              err
            )

            try {
              await prisma.draft.updateMany({
                where: { id: draft.id, status: 'SCHEDULED' },
                data: { status: 'APPROVED' },
              })
            } catch {
              console.error(
                `Could not release publishing claim for draft ${draft.id}`
              )
            }

            totalFailed++
          }
        }
      }
    } catch (err) {
      console.error(`Failed to process user ${user.id}:`, err)
    }
  }

  return NextResponse.json({
    success: true,
    scanned: totalScanned,
    published: totalPublished,
    failed: totalFailed,
  })
}
