import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'
import { createHmac } from 'crypto'

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const pageId = body.pageId

    if (typeof pageId !== 'string' || !/^\d+$/.test(pageId)) {
      return NextResponse.json({ error: 'Invalid Facebook Page ID' }, { status: 422 })
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { facebookUserAccessToken: true },
    })

    if (!user?.facebookUserAccessToken) {
      return NextResponse.json(
        { error: 'Facebook is not connected' },
        { status: 400 }
      )
    }

    const appSecret = process.env.FACEBOOK_APP_SECRET

    if (!appSecret) {
      return NextResponse.json(
        { error: 'Facebook app is not configured' },
        { status: 500 }
      )
    }

    const appsecretProof = createHmac('sha256', appSecret)
      .update(user.facebookUserAccessToken)
      .digest('hex')

    const params = new URLSearchParams({
      fields: 'id,name,access_token,tasks',
      access_token: user.facebookUserAccessToken,
      appsecret_proof: appsecretProof,
    })

    const response = await fetch(
      `https://graph.facebook.com/v27.0/${pageId}?${params}`,
      { cache: 'no-store' }
    )

    const page = await response.json()

    if (
      !response.ok ||
      page.id !== pageId ||
      typeof page.name !== 'string' ||
      typeof page.access_token !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Unable to access this Facebook Page. Please reconnect Facebook.' },
        { status: 400 }
      )
    }

    const tasks = Array.isArray(page.tasks) ? page.tasks : []

    if (!tasks.includes('CREATE_CONTENT') && !tasks.includes('MANAGE')) {
      return NextResponse.json(
        { error: 'You do not have permission to publish to this Page.' },
        { status: 403 }
      )
    }

    await prisma.user.update({
      where: { clerkId: userId },
      data: {
        facebookPageId: page.id,
        facebookPageName: page.name,
        facebookPageAccessToken: page.access_token,
      },
    })

    return NextResponse.json({
      success: true,
      page: {
        id: page.id,
        name: page.name,
      },
    })
  } catch (error) {
    console.error('Facebook Page selection failed:', error)

    return NextResponse.json(
      { error: 'Unable to select Facebook Page. Please try again.' },
      { status: 500 }
    )
  }
}
