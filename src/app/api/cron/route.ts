import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { scanDriveForDrafts } from '@/lib/scanDrive'
import { generateCaptions } from '@/lib/generateCaptions'
import { google } from 'googleapis'
import {
  getFirstGoogleDocImage,
  uploadImageToLinkedIn,
  createLinkedInPost,
} from '@/lib/linkedin'
import { publishFacebookPagePost } from '@/lib/facebook'

async function getDocContent(
  driveFileId: string,
  accessToken: string,
  refreshToken: string
): Promise<string> {
  const authClient = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )
  authClient.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  })

  const docs = google.docs({ version: 'v1', auth: authClient })
  const doc = await docs.documents.get({ documentId: driveFileId })

  const content = doc.data.body?.content || []
  let text = ''
  for (const block of content) {
    for (const elem of block.paragraph?.elements || []) {
      text += elem.textRun?.content || ''
    }
  }
  return text.trim()
}

export async function GET(request: NextRequest) {
  const authorization = request.headers.get('authorization')
  const expectedSecret = process.env.CRON_SECRET

  if (!expectedSecret || authorization !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  let totalScanned = 0
  let totalGenerated = 0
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

      // Step 2: Generate captions for DETECTED drafts
      const detectedDrafts = await prisma.draft.findMany({
        where: { userId: user.id, status: 'DETECTED' },
        include: { platforms: true },
      })

      for (const draft of detectedDrafts) {
        try {
          const content = await getDocContent(
            draft.driveFileId,
            user.googleAccessToken!,
            user.googleRefreshToken!
          )

          if (!draft.targetPlatform) {
  console.warn(`Skipping draft ${draft.id}: no target platform`)
  continue
}

const captions = await generateCaptions(
  draft.postTitle,
  content,
  draft.userCaption,
  draft.targetPlatform
)

          await prisma.platform.deleteMany({ where: { draftId: draft.id } })
          for (const cap of captions) {
            await prisma.platform.create({
              data: {
                draftId: draft.id,
                name: cap.platform,
                caption: cap.caption,
                hashtags: cap.hashtags || "",
              },
            })
          }

          await prisma.draft.update({
            where: { id: draft.id },
            data: {
              status: 'AI_GENERATED',
              aiGenerated: !draft.userCaption,
            },
          })
          totalGenerated++
        } catch (err) {
          console.error(`Failed to generate captions for draft ${draft.id}:`, err)
        }
      }

      // Step 3: Publish due drafts to approved platforms
      const dueDrafts = await prisma.draft.findMany({
        where: {
          userId: user.id,
          status: 'AI_GENERATED',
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
              status: 'AI_GENERATED',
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

            const text = [
              draft.postTitle,
              platform.caption,
              platform.hashtags,
            ]
              .filter(Boolean)
              .join('\n\n')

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
                      ? 'AI_GENERATED'
                      : 'PUBLISHED',
                  },
                })
              })

              totalPublished++
            } else {
              await prisma.draft.updateMany({
                where: { id: draft.id, status: 'SCHEDULED' },
                data: { status: 'AI_GENERATED' },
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
                data: { status: 'AI_GENERATED' },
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
    generated: totalGenerated,
    published: totalPublished,
    failed: totalFailed,
  })
}
