import { NextRequest, NextResponse } from 'next/server'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
  const { userId } = await auth()

  if (!userId) {
    return NextResponse.redirect(new URL('/sign-in', appUrl))
  }

  const returnedState = request.nextUrl.searchParams.get('state')
  const savedState = request.cookies.get('facebook_oauth_state')?.value

  if (!returnedState || !savedState || returnedState !== savedState) {
    const response = NextResponse.redirect(new URL('/dashboard?facebook=error', appUrl))
    response.cookies.delete('facebook_oauth_state')
    return response
  }

  const code = request.nextUrl.searchParams.get('code')
  const oauthError = request.nextUrl.searchParams.get('error')

  if (!code || oauthError) {
    const response = NextResponse.redirect(new URL('/dashboard?facebook=error', appUrl))
    response.cookies.delete('facebook_oauth_state')
    return response
  }

  try {
    const appId = process.env.FACEBOOK_APP_ID
    const appSecret = process.env.FACEBOOK_APP_SECRET
    const redirectUri = process.env.FACEBOOK_REDIRECT_URI

    if (!appId || !appSecret || !redirectUri) {
      throw new Error('Facebook OAuth is not configured')
    }

    const tokenParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    })

    const tokenResponse = await fetch(
      `https://graph.facebook.com/v27.0/oauth/access_token?${tokenParams}`
    )

    const tokenData = await tokenResponse.json()

    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error('Facebook token exchange failed')
    }

    const longLivedParams = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: tokenData.access_token,
    })

    const longLivedResponse = await fetch(
      `https://graph.facebook.com/v27.0/oauth/access_token?${longLivedParams}`
    )

    const longLivedData = await longLivedResponse.json()

    if (!longLivedResponse.ok || !longLivedData.access_token) {
      throw new Error('Facebook long-lived token exchange failed')
    }

    const client = await clerkClient()
    const clerkUser = await client.users.getUser(userId)

    const email =
      clerkUser.primaryEmailAddress?.emailAddress ||
      clerkUser.emailAddresses[0]?.emailAddress

    if (!email) {
      throw new Error('No email address found for this account')
    }

    await prisma.user.upsert({
      where: { clerkId: userId },
      update: {
        email,
        facebookUserAccessToken: longLivedData.access_token,
      },
      create: {
        clerkId: userId,
        email,
        facebookUserAccessToken: longLivedData.access_token,
      },
    })

    const response = NextResponse.redirect(
      new URL('/dashboard?facebook=connected', appUrl)
    )

    response.cookies.delete('facebook_oauth_state')
    return response
  } catch (error) {
    console.error('Facebook OAuth callback failed:', error)

    const response = NextResponse.redirect(
      new URL('/dashboard?facebook=error', appUrl)
    )

    response.cookies.delete('facebook_oauth_state')
    return response
  }
}