
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'
import { createHmac } from 'crypto'

interface FacebookPage {
  id?: string
  name?: string
  access_token?: string
  tasks?: string[]
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const pageId = body.pageId

    if (typeof pageId !== 'string' || !/^\d+$/.test(pageId)) {
      return NextResponse.json(
        { error: 'Invalid Facebook Page ID' },
        { status: 422 }
      )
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
      limit: '100',
      access_token: user.facebookUserAccessToken,
      appsecret_proof: appsecretProof,
    })

    const response = await fetch(
      `https://graph.facebook.com/v27.0/me/accounts?${params}`,
      { cache: 'no-store' }
    )

    const result = await response.json()

    if (!response.ok || result.error) {
      console.error(
        'Facebook Page token lookup failed:',
        result.error?.message || 'Unknown Facebook API error'
      )

      return NextResponse.json(
        { error: 'Facebook could not retrieve your Page access token. Please reconnect Facebook.' },
        { status: 400 }
      )
    }

    const pages: FacebookPage[] = result.data ?? []
    const page = pages.find((item) => item.id === pageId)

    if (
      !page ||
      typeof page.name !== 'string' ||
      typeof page.access_token !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Page not found or its access token is unavailable. Please reconnect Facebook.' },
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
