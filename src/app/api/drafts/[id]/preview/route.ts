import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getGoogleDocContent } from '@/lib/googleDocs'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (!user.googleAccessToken || !user.googleRefreshToken) {
      return NextResponse.json(
        { error: 'Reconnect Google Drive to preview this document.' },
        { status: 400 }
      )
    }

    const draft = await prisma.draft.findFirst({
      where: { id, userId: user.id },
    })

    if (!draft) {
      return NextResponse.json({ error: 'Draft not found' }, { status: 404 })
    }

    const content = await getGoogleDocContent(
      draft.driveFileId,
      user.googleAccessToken,
      user.googleRefreshToken
    )

    if (!content) {
      return NextResponse.json(
        { error: 'This Google Doc has no readable text.' },
        { status: 400 }
      )
    }

    return NextResponse.json({ content })
  } catch (error) {
    console.error('Document preview error:', error)

    return NextResponse.json(
      { error: 'Unable to load the Google Doc preview.' },
      { status: 500 }
    )
  }
}
