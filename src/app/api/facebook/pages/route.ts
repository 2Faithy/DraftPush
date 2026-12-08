import { createHmac } from 'crypto'
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'

interface FacebookPage {
  id?: unknown
  name?: unknown
  tasks?: unknown
}

interface FacebookPagesResponse {
  data?: FacebookPage[]
  paging?: {
    next?: string
  }
  error?: unknown
}

export async function GET() {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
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

    const pages: {
      id: string
      name: string
      tasks: string[]
    }[] = []

    const params = new URLSearchParams({
      fields: 'id,name,tasks',
      limit: '100',
      access_token: user.facebookUserAccessToken,
      appsecret_proof: appsecretProof,
    })

    let nextUrl: string | null =
      `https://graph.facebook.com/v27.0/me/accounts?${params.toString()}`

    let pageRequests = 0

while (nextUrl && pageRequests < 10) {
  pageRequests++
      const response: Response = await fetch(nextUrl, {
        cache: 'no-store',
      })

      const result: FacebookPagesResponse =
        await response.json() as FacebookPagesResponse

      if (!response.ok || result.error) {
        throw new Error('Unable to retrieve Facebook Pages')
      }

      for (const page of result.data ?? []) {
        if (
          typeof page.id === 'string' &&
          typeof page.name === 'string'
        ) {
          pages.push({
            id: page.id,
            name: page.name,
            tasks: Array.isArray(page.tasks)
              ? page.tasks.filter(
                  (task): task is string => typeof task === 'string'
                )
              : [],
          })
        }
      }

      const pagingUrl: string | undefined = result.paging?.next

      if (pagingUrl) {
        const parsed = new URL(pagingUrl)

        if (
          parsed.hostname !== 'graph.facebook.com' ||
          parsed.protocol !== 'https:'
        ) {
          throw new Error('Unexpected Facebook pagination URL')
        }

        nextUrl = pagingUrl
      } else {
        nextUrl = null
      }
    }

    return NextResponse.json({ pages })
  } catch (error) {
    console.error('Facebook Pages lookup failed:', error)

    return NextResponse.json(
      { error: 'Unable to load Facebook Pages. Please reconnect Facebook.' },
      { status: 500 }
    )
  }
}
