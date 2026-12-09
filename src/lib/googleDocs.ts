import { google } from 'googleapis'

export async function getGoogleDocContent(
  driveFileId: string,
  accessToken: string,
  refreshToken: string
): Promise<string> {
  const authClient = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )

  authClient.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  })

  const docs = google.docs({ version: 'v1', auth: authClient })
  const doc = await docs.documents.get({ documentId: driveFileId })

  const content = doc.data.body?.content || []

  let text = ''

  for (const block of content) {
    for (const element of block.paragraph?.elements || []) {
      text += element.textRun?.content || ''
    }
  }

  return text.trim()
}