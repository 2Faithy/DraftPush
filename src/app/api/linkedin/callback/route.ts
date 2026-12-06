
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL

  if (!appUrl) {
    return NextResponse.json(
      { error: 'Application URL is not configured' },
      { status: 500 }
    )
  }

  const { userId } = await auth()

  if (!userId) {
    return NextResponse.redirect(new URL('/sign-in', appUrl))
  }

  const returnedState = request.nextUrl.searchParams.get('state')
  const savedState = request.cookies.get('linkedin_oauth_state')?.value

  if (!returnedState || !savedState || returnedState !== savedState) {
    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('linkedin_oauth_state')
    return response
  }

  const error = request.nextUrl.searchParams.get('error')

  if (error) {
    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('linkedin_oauth_state')
    return response
  }

  const code = request.nextUrl.searchParams.get('code')

  if (!code) {
    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('linkedin_oauth_state')
    return response
  }

  try {
    const clientId = process.env.LINKEDIN_CLIENT_ID
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET
    const redirectUri = process.env.LINKEDIN_REDIRECT_URI

    if (!clientId || !clientSecret || !redirectUri) {
      throw new Error('LinkedIn OAuth is not configured')
    }

    const tokenRes = await fetch(
      'https://www.linkedin.com/oauth/v2/accessToken',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
        }),
      }
    )

    const tokens = await tokenRes.json()

    if (!tokenRes.ok || !tokens.access_token || !tokens.id_token) {
      throw new Error('LinkedIn token exchange failed')
    }

    const jwtParts = tokens.id_token.split('.')

    if (jwtParts.length !== 3) {
      throw new Error('Invalid LinkedIn identity token')
    }

    const payload = JSON.parse(
      Buffer.from(jwtParts[1], 'base64url').toString('utf8')
    )

    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new Error('LinkedIn member ID was not provided')
    }

    await prisma.user.upsert({
      where: { clerkId: userId },
      update: {
        linkedinAccessToken: tokens.access_token,
        linkedinUserId: payload.sub,
      },
      create: {
        clerkId: userId,
        email: `linkedin-${userId}@placeholder.invalid`,
        linkedinAccessToken: tokens.access_token,
        linkedinUserId: payload.sub,
      },
    })

    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('linkedin_oauth_state')

    return response
  } catch (error) {
    console.error('LinkedIn OAuth callback failed:', error)

    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('linkedin_oauth_state')

    return response
  }
}
