
export interface ParsedDraft {
  isReady: boolean
  title: string
  platform: string | null
  publishDate: Date | null
  userCaption: string | null
}

const SUPPORTED_PLATFORMS = ['linkedin', 'facebook', 'twitter', 'instagram']

export function parseFilename(filename: string): ParsedDraft {
  const name = filename.replace(/\.[^/.]+$/, '').trim()

  if (!name.startsWith('✅')) {
    return {
      isReady: false,
      title: '',
      platform: null,
      publishDate: null,
      userCaption: null,
    }
  }

  const parts = name
    .slice(1)
    .trim()
    .split(/\s+[—–-]\s+/)
    .map(part => part.trim())

  const title = parts[0] || ''
  const possiblePlatform = parts[1]?.toLowerCase()
  const hasPlatform =
  typeof possiblePlatform === 'string' &&
  SUPPORTED_PLATFORMS.includes(possiblePlatform)

  const platform = hasPlatform ? possiblePlatform : null
  const dateStr = hasPlatform ? parts[2] : parts[1]
  const userCaption = hasPlatform ? parts[3] || null : parts[2] || null

  let publishDate: Date | null = null

  if (dateStr) {
    const timeMatch = dateStr.match(
      /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i
    )

    const dateOnly = dateStr
      .replace(/\s*\d{1,2}(?::\d{2})?\s*(am|pm)/i, '')
      .trim()

    let hours = 9
    let minutes = 0

    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10)
      minutes = parseInt(timeMatch[2] || '0', 10)

      const meridiem = timeMatch[3].toLowerCase()

      if (hours < 1 || hours > 12 || minutes > 59) {
        return {
          isReady: false,
          title,
          platform,
          publishDate: null,
          userCaption,
        }
      }

      if (meridiem === 'pm' && hours !== 12) hours += 12
      if (meridiem === 'am' && hours === 12) hours = 0
    }

    const year = new Date().getFullYear()

    const lagosDateStr =
      `${dateOnly} ${year} ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00 GMT+0100`

    const parsed = new Date(lagosDateStr)

    if (!Number.isNaN(parsed.getTime())) {
      publishDate = parsed
    }
  }

  return {
    isReady: Boolean(title && platform && publishDate),
    title,
    platform,
    publishDate,
    userCaption,
  }
}
