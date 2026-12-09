
import { google } from 'googleapis'
import { parseFilename } from './parseFilename'

export async function scanDriveForDrafts(
  accessToken: string,
  refreshToken: string
) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )

  auth.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  })

  const drive = google.drive({ version: 'v3', auth })
  const allFiles = []
  let pageToken: string | undefined

  do {
    const response = await drive.files.list({
      q: "mimeType = 'application/vnd.google-apps.document' and trashed = false",
      fields: 'nextPageToken, files(id, name, modifiedTime)',
      pageSize: 100,
      pageToken,
    })

    allFiles.push(...(response.data.files || []))

    console.log(
  'Google Drive files:',
  (response.data.files || []).map(file => file.name)
)

    pageToken = response.data.nextPageToken || undefined
  } while (pageToken)

    console.log(
  'Draft filename parsing:',
  allFiles
    .filter(file => file.name?.startsWith('\u2705'))
    .map(file => ({
      name: file.name,
      parsed: parseFilename(file.name || ''),
    }))
)

  const drafts = allFiles
    .map(file => {
      const parsed = parseFilename(file.name || '')

      if (
        !file.id ||
        !file.name ||
        !parsed.isReady ||
        !parsed.publishDate ||
        !parsed.platform
      ) {
        return null
      }

      return {
        driveFileId: file.id,
        rawTitle: file.name,
        postTitle: parsed.title,
        publishDate: parsed.publishDate,
        userCaption: parsed.userCaption,
        targetPlatform: parsed.platform,
      }
    })
    .filter((draft): draft is NonNullable<typeof draft> => draft !== null)

  return {
    drafts,
    credentials: auth.credentials,
  }
}
