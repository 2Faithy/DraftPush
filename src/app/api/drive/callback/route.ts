
import { google } from 'googleapis'
import { NextRequest, NextResponse } from 'next/server'
import { auth, clerkClient } from '@clerk/nextjs/server'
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
  const savedState = request.cookies.get('google_oauth_state')?.value

  if (!returnedState || !savedState || returnedState !== savedState) {
    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('google_oauth_state')
    return response
  }

  const code = request.nextUrl.searchParams.get('code')

  if (!code) {
    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('google_oauth_state')
    return response
  }

  try {
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    )

    const { tokens } = await oauth2Client.getToken(code)

    const client = await clerkClient()
    const clerkUser = await client.users.getUser(userId)

    const email =
      clerkUser.primaryEmailAddress?.emailAddress ||
      clerkUser.emailAddresses[0]?.emailAddress

    if (!email) {
      throw new Error('No email address found for this account')
    }

    const existingUser = await prisma.user.findUnique({
      where: { clerkId: userId },
    })

    if (existingUser) {
      await prisma.user.update({
        where: { clerkId: userId },
        data: {
          email,
          googleAccessToken: tokens.access_token,
          ...(tokens.refresh_token
            ? { googleRefreshToken: tokens.refresh_token }
            : {}),
        },
      })
    } else {
      if (!tokens.refresh_token) {
        throw new Error('Google did not provide a refresh token. Reconnect with consent.')
      }

      await prisma.user.create({
        data: {
          clerkId: userId,
          email,
          googleAccessToken: tokens.access_token,
          googleRefreshToken: tokens.refresh_token,
        },
      })
    }

    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('google_oauth_state')

    return response
  } catch (error) {
    console.error('Google OAuth callback failed:', error)

    const response = NextResponse.redirect(new URL('/dashboard', appUrl))
    response.cookies.delete('google_oauth_state')

    return response
  }
}
