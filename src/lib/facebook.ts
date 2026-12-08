
import { createHmac } from 'crypto'
import type { GoogleDocImage } from './linkedin'

const GRAPH_API = 'https://graph.facebook.com/v27.0'

function getAppSecretProof(accessToken: string): string {
  const appSecret = process.env.FACEBOOK_APP_SECRET

  if (!appSecret) {
    throw new Error('Facebook app secret is not configured')
  }

  return createHmac('sha256', appSecret)
    .update(accessToken)
    .digest('hex')
}

export async function publishFacebookPagePost({
  pageId,
  accessToken,
  message,
  image,
}: {
  pageId: string
  accessToken: string
  message: string
  image?: GoogleDocImage | null
}): Promise<boolean> {
  try {
    const proof = getAppSecretProof(accessToken)

    if (image) {
      const formData = new FormData()

      const buffer = image.bytes.buffer.slice(
        image.bytes.byteOffset,
        image.bytes.byteOffset + image.bytes.byteLength
      ) as ArrayBuffer

      formData.append(
        'source',
        new Blob([buffer], { type: image.contentType }),
        'draft-image'
      )

      formData.append('caption', message)
      formData.append('access_token', accessToken)
      formData.append('appsecret_proof', proof)

      const response = await fetch(
        `${GRAPH_API}/${pageId}/photos`,
        {
          method: 'POST',
          body: formData,
        }
      )

      const result = await response.json()

      return response.ok && !!(result.id || result.post_id)
    }

    const body = new URLSearchParams({
      message,
      access_token: accessToken,
      appsecret_proof: proof,
    })

    const response = await fetch(
      `${GRAPH_API}/${pageId}/feed`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      }
    )

    const result = await response.json()

    return response.ok && !!result.id
  } catch (error) {
    console.error('Facebook publishing failed:', error)
    return false
  }
}
