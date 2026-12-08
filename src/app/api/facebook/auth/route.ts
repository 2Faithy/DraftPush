import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { randomUUID } from 'crypto'

export async function GET(request: NextRequest) {
  const { userId } = await auth()

  if (!userId) {
    return NextResponse.redirect(new URL('/sign-in', request.nextUrl.origin))
  }

  const appId = process.env.FACEBOOK_APP_ID
  const redirectUri = process.env.FACEBOOK_REDIRECT_URI
  const configId = process.env.FACEBOOK_CONFIG_ID

  if (!appId || !redirectUri || !configId) {
    return NextResponse.json(
      { error: 'Facebook OAuth is not configured' },
      { status: 500 }
    )
  }

  const state = randomUUID()

  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    config_id: configId,
    override_default_response_type: 'true',
    state,
  })

  const response = NextResponse.redirect(
    `https://www.facebook.com/v27.0/dialog/oauth?${params}`
  )

  response.cookies.set('facebook_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  })

  return response
}
