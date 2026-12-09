
import Groq from 'groq-sdk'

export interface PlatformCaption {
  platform: string
  caption: string
  hashtags: string
}

const PLATFORM_RULES: Record<string, string> = {
  linkedin: 'Professional tone, caption under 700 characters, 3-5 hashtags at the bottom.',
  twitter: 'Under 280 characters total including hashtags, 1-2 hashtags inline.',
  instagram: 'Conversational, caption under 400 characters, return 20 hashtags separately.',
  facebook: 'Casual tone, under 500 characters, no hashtags or maximum 2.',
}

export async function generateCaptions(
  title: string,
  content: string,
  userCaption: string | null | undefined,
  targetPlatform: string
): Promise<PlatformCaption[]> {
  const apiKey = process.env.GROQ_API_KEY

  if (!apiKey) {
    throw new Error(
      'Caption generation is not configured. Please add GROQ_API_KEY to the environment variables.'
    )
  }

  const platform = targetPlatform.toLowerCase()
  const platformRule = PLATFORM_RULES[platform]

  if (!platformRule) {
    throw new Error(`Unsupported publishing platform: ${targetPlatform}`)
  }

  const groq = new Groq({ apiKey })

  const prompt = `
You are a social media expert.

Create exactly ONE platform-specific caption for this platform: ${platform}.

Title: ${title}
Content: ${content.slice(0, 2000)}
${userCaption ? `User's caption/instructions: ${userCaption}` : ''}

Rules for ${platform}:
${platformRule}

IMPORTANT:
- Generate content ONLY for ${platform}.
- Do not generate captions for any other platform.
- Preserve the original meaning.
- Respond ONLY with a JSON array containing exactly one object.
- The object's platform field must be exactly "${platform}".

Required format:
[
  {
    "platform": "${platform}",
    "caption": "...",
    "hashtags": "..."
  }
]
`

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7,
  })

  const responseText = response.choices[0].message.content || ''
  const clean = responseText.replace(/```json|```/g, '').trim()

  const parsed: unknown = JSON.parse(clean)

  if (
    !Array.isArray(parsed) ||
    parsed.length !== 1 ||
    !parsed.every(
      (item): item is PlatformCaption =>
        typeof item === 'object' &&
        item !== null &&
        'platform' in item &&
        item.platform === platform &&
        'caption' in item &&
        typeof item.caption === 'string' &&
        'hashtags' in item &&
        typeof item.hashtags === 'string'
    )
  ) {
    throw new Error(
      `The AI did not return exactly one valid ${platform} caption.`
    )
  }

  return parsed
}
