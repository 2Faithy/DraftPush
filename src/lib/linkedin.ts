
import { google } from 'googleapis'

const LINKEDIN_VERSION = '202611'
const MAX_IMAGE_SIZE = 10 * 1024 * 1024

export interface GoogleDocImage {
  bytes: Buffer
  contentType: string
}

function linkedinHeaders(accessToken: string) {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'Linkedin-Version': LINKEDIN_VERSION,
    'X-Restli-Protocol-Version': '2.0.0',
  }
}

export async function getFirstGoogleDocImage(
  driveFileId: string,
  accessToken: string,
  refreshToken: string
): Promise<GoogleDocImage | null> {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )

  auth.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  })

  const docs = google.docs({ version: 'v1', auth })
  const response = await docs.documents.get({
    documentId: driveFileId,
  })

  const inlineObjects = Object.values(response.data.inlineObjects || {})
  const positionedObjects = Object.values(response.data.positionedObjects || {})

  const imageUris = [
    ...inlineObjects.map(
      item => item.inlineObjectProperties?.embeddedObject?.imageProperties?.contentUri
    ),
    ...positionedObjects.map(
      item => item.positionedObjectProperties?.embeddedObject?.imageProperties?.contentUri
    ),
  ]

  const imageUri = imageUris.find(
    (uri): uri is string => typeof uri === 'string' && uri.length > 0
  )

  if (!imageUri) return null

  const parsedUrl = new URL(imageUri)

  if (
    parsedUrl.protocol !== 'https:' ||
    !parsedUrl.hostname.endsWith('googleusercontent.com')
  ) {
    throw new Error('Google Docs returned an unexpected image URL')
  }

  const imageResponse = await fetch(imageUri)

  if (!imageResponse.ok) {
    throw new Error('Unable to download the Google Docs image')
  }

  const contentType = (
    imageResponse.headers.get('content-type') || ''
  ).split(';')[0].trim().toLowerCase()

  if (!['image/jpeg', 'image/png', 'image/gif'].includes(contentType)) {
    throw new Error('Unsupported image format. Use JPG, PNG or GIF.')
  }

  const bytes = Buffer.from(await imageResponse.arrayBuffer())

  if (bytes.length === 0 || bytes.length > MAX_IMAGE_SIZE) {
    throw new Error('Image must be smaller than 10 MB')
  }

  return { bytes, contentType }
}

export async function uploadImageToLinkedIn(
  accessToken: string,
  linkedinUserId: string,
  image: GoogleDocImage
): Promise<string> {
  const initializeResponse = await fetch(
    'https://api.linkedin.com/rest/images?action=initializeUpload',
    {
      method: 'POST',
      headers: linkedinHeaders(accessToken),
      body: JSON.stringify({
        initializeUploadRequest: {
          owner: `urn:li:person:${linkedinUserId}`,
        },
      }),
    }
  )

  if (!initializeResponse.ok) {
    throw new Error(
      `LinkedIn image registration failed: ${initializeResponse.status}`
    )
  }

  const initialized = await initializeResponse.json()
  const uploadUrl = initialized.value?.uploadUrl
  const imageUrn = initialized.value?.image

  if (
    typeof uploadUrl !== 'string' ||
    typeof imageUrn !== 'string'
  ) {
    throw new Error('LinkedIn did not return valid image upload details')
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': image.contentType,
    },
    body: new Uint8Array(image.bytes),
  })

  if (!uploadResponse.ok) {
    throw new Error(
      `LinkedIn image upload failed: ${uploadResponse.status}`
    )
  }

  return imageUrn
}

export async function createLinkedInPost(
  accessToken: string,
  linkedinUserId: string,
  text: string,
  imageUrn?: string
): Promise<boolean> {
  const body: Record<string, unknown> = {
    author: `urn:li:person:${linkedinUserId}`,
    commentary: text,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  }

  if (imageUrn) {
    body.content = {
      media: {
        id: imageUrn,
        altText: 'Image accompanying this post',
      },
    }
  }

  const response = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: linkedinHeaders(accessToken),
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    console.error('LinkedIn post failed:', response.status)
  }

  return response.status === 201
}
