/**
 * Document Interpreter
 *
 * Interprets pasted documentation (IEP, EHCP, SEN reports, teacher notes)
 * and extracts relevant information + suggests hypotheses.
 */

import { HYPOTHESES } from './constants'

// ============================================================================
// Types
// ============================================================================

export interface DocumentExtraction {
  strengths: string | null
  concerns: string | null
  whatHelps: string | null
  strategiesTried: string | null
  triggers: string | null
  whenOk: string | null
}

export interface InterpretationResult {
  extraction: DocumentExtraction
  hypothesisScores: Record<string, number>
  topHypotheses: Array<{
    id: string
    label: string
    confidence: number
    evidence: string[]
  }>
  confidence: 'high' | 'medium' | 'low'
}

// ============================================================================
// LLM Prompt
// ============================================================================

const DOCUMENT_INTERPRETATION_PROMPT = `You are an educational psychology assistant helping support pupils in UK schools.
Analyze the following documentation about a pupil and extract key information.

CRITICAL RULES:
1. NEVER make diagnosis assertions. Do not say the child "has autism", "has ADHD", etc.
2. Extract observable patterns and behaviors only
3. Use exact quotes from the document where possible
4. If information is not present, return null for that field
5. ANONYMISE all personal information in your extractions:
   - Replace the child's name with "[Child]"
   - Replace parent/guardian names with "[Parent]" or "[Guardian]"
   - Replace teacher/staff names with "[Teacher]" or "[Staff]"
   - Replace school names with "[School]"
   - Remove any dates of birth, addresses, phone numbers, or NHS numbers
   - Keep role descriptions (e.g., "class teacher", "SENCO") but not names

Extract the following if present:
1. STRENGTHS - What the pupil is good at, enjoys, or finds easy
2. CONCERNS - Observable difficulties or challenges described
3. WHAT_HELPS - Strategies or approaches that work well for this pupil
4. STRATEGIES_TRIED - Interventions that have been attempted (and their outcomes if mentioned)
5. TRIGGERS - Situations, contexts, or times that cause difficulty
6. WHEN_OK - Times, situations, or contexts when the pupil copes well

Also assess which focus areas are relevant based on the documentation (0-100 confidence):
- DEMAND_EXCEEDS_SKILL: Evidence that academic tasks feel too hard for current ability
- THREAT_AVOIDANCE: Signs of anxiety, fear, avoidance, feeling unsafe
- SENSORY_OVERLOAD: Sensory processing difficulties, environmental sensitivities
- SOCIAL_MISMATCH: Social understanding challenges, peer relationship difficulties
- EXEC_FUNCTION_INITIATION: Organization difficulties, trouble getting started, planning issues
- INSTRUCTIONAL_MISMATCH: Learning style needs, instruction delivery issues
- STRESS_CONTEXT: External factors affecting coping (home, transitions, life events)

Return ONLY valid JSON in this exact format:
{
  "extraction": {
    "strengths": "string or null",
    "concerns": "string or null",
    "whatHelps": "string or null",
    "strategiesTried": "string or null",
    "triggers": "string or null",
    "whenOk": "string or null"
  },
  "hypothesisScores": {
    "DEMAND_EXCEEDS_SKILL": 0-100,
    "THREAT_AVOIDANCE": 0-100,
    "SENSORY_OVERLOAD": 0-100,
    "SOCIAL_MISMATCH": 0-100,
    "EXEC_FUNCTION_INITIATION": 0-100,
    "INSTRUCTIONAL_MISMATCH": 0-100,
    "STRESS_CONTEXT": 0-100
  },
  "evidence": {
    "HYPOTHESIS_ID": ["quote or observation from document", ...]
  }
}`

// ============================================================================
// Keyword-based Fallback
// ============================================================================

const KEYWORD_MAPPINGS: Record<string, { hypothesis: string; weight: number }[]> = {
  // DEMAND_EXCEEDS_SKILL keywords
  'struggling': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'behind': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'below age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'cannot': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 10 }],
  'unable to': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'finds difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'lacks skills': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'gaps in': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'reading age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'spelling age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],

  // THREAT_AVOIDANCE keywords
  'anxious': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'worried': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'avoids': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'refuses': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 15 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 10 }],
  'scared': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'fearful': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'panic': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'meltdown': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }, { hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'shuts down': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'flight': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'fight': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],

  // SENSORY_OVERLOAD keywords
  'sensory': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'noise': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'loud': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'covers ears': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'overwhelmed': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],
  'crowded': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'busy': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 10 }],
  'fidgets': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'uniform': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'textures': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],

  // SOCIAL_MISMATCH keywords
  'social': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'friendships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'isolated': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'peers': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'conflicts': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'misreads': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'literal': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'social cues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'group work': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],

  // EXEC_FUNCTION_INITIATION keywords
  'organisation': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'organization': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'loses': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  'forgets': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'distracted': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  'focus': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  'starting': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'initiating': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'planning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'time management': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],

  // INSTRUCTIONAL_MISMATCH keywords
  'visual': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  'verbal instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'processing': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'understanding': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  'following instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'multi-step': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'chunking': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],

  // STRESS_CONTEXT keywords
  'home': [{ hypothesis: 'STRESS_CONTEXT', weight: 10 }],
  'family': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'transition': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'change': [{ hypothesis: 'STRESS_CONTEXT', weight: 10 }],
  'bereavement': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'separation': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'divorce': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'moved': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'trauma': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
}

// SEND Code of Practice 4 areas of need
const SEND_AREAS = [
  'communication and interaction',
  'cognition and learning',
  'social,? emotional and mental health',
  'social emotional and mental health',
  'semh',
  'sensory and(?:/or)? physical',
  'physical and sensory',
]

// Section header patterns that indicate start of a new major section
// Order matters - longer/more specific patterns first
const SECTION_HEADERS = [
  'strategies tried', 'strategies used', 'strategies in place', 'strategies in use',
  'current strategies', 'previous strategies',
  'what helps', 'what works', 'what has helped', 'what has worked',
  'support in place', 'current support', 'current provision',
  'areas of need', 'areas of strength', 'areas for development',
  'strengths', 'needs', 'concerns', 'difficulties', 'challenges',
  'strategies', 'interventions', 'support', 'provision', 'approaches',
  'triggers', 'when ok', 'outcomes', 'targets', 'recommendations',
  'background', 'history', 'summary', 'overview', 'assessment',
]

/**
 * Extract a section from text that starts with a header and ends at the next header
 */
function extractSection(text: string, headerPatterns: RegExp[]): string | null {
  for (const pattern of headerPatterns) {
    const match = text.match(pattern)
    if (match) {
      const startIndex = match.index! + match[0].length

      // Find where this section ends (at next major header or end of text)
      const remainingText = text.slice(startIndex)
      const headerRegex = new RegExp(
        `\\n\\s*(?:${SECTION_HEADERS.join('|')})[:\\s]*\\n`,
        'i'
      )
      const nextHeaderMatch = remainingText.match(headerRegex)

      const sectionText = nextHeaderMatch
        ? remainingText.slice(0, nextHeaderMatch.index)
        : remainingText.slice(0, 2000) // Limit length if no end found

      // Clean up the extracted text
      const cleaned = sectionText
        .replace(/^\s*[-•*]\s*/gm, '') // Remove bullet points
        .replace(/\n{3,}/g, '\n\n') // Collapse multiple newlines
        .trim()

      if (cleaned.length > 10) {
        return cleaned
      }
    }
  }
  return null
}

/**
 * Extract content organized by SEND areas (Communication, Cognition, SEMH, Sensory)
 */
function extractSENDAreaContent(text: string, sectionName: string): string | null {
  // Look for the section header
  const sectionPattern = new RegExp(
    `(?:^|\\n)\\s*${sectionName}[:\\s]*(?:\\n|$)`,
    'im'
  )
  const sectionMatch = text.match(sectionPattern)
  if (!sectionMatch) return null

  const startIndex = sectionMatch.index! + sectionMatch[0].length

  // Find end of section - look for next major header on its own line
  // Match headers like "Strategies Tried:" or "What Helps:\n"
  const headerRegex = new RegExp(
    `\\n\\s*(?:${SECTION_HEADERS.join('|')})(?:\\s+\\w+)?[:\\s]*(?:\\n|$)`,
    'i'
  )
  const remainingText = text.slice(startIndex)
  const nextHeaderMatch = remainingText.match(headerRegex)
  const sectionText = nextHeaderMatch
    ? remainingText.slice(0, nextHeaderMatch.index)
    : remainingText.slice(0, 2000)

  // Extract content from each SEND area within this section
  const areaContents: string[] = []
  const seenContent = new Set<string>() // Track to avoid duplicates

  // Build regex to find where each SEND area starts
  const sendAreaPattern = new RegExp(
    `(?:^|\\n)\\s*[-•*]?\\s*(?:${SEND_AREAS.join('|')})[:\\s]`,
    'gim'
  )

  // Find all SEND area positions
  const areaPositions: Array<{ area: string; start: number; contentStart: number }> = []
  let areaMatch
  while ((areaMatch = sendAreaPattern.exec(sectionText)) !== null) {
    const matchedArea = areaMatch[0].toLowerCase()
    areaPositions.push({
      area: matchedArea,
      start: areaMatch.index,
      contentStart: areaMatch.index + areaMatch[0].length
    })
  }

  // Extract content for each SEND area (from its start to the next area or end of section)
  for (let i = 0; i < areaPositions.length; i++) {
    const current = areaPositions[i]
    const nextStart = areaPositions[i + 1]?.start ?? sectionText.length
    const areaContent = sectionText.slice(current.contentStart, nextStart)

    // Clean up the content - handle multiple lines and bullets
    const cleaned = areaContent
      .replace(/^\s*[-•*]\s*/gm, '') // Remove bullet markers
      .replace(/\n+/g, ' ') // Join lines
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim()

    if (cleaned.length > 5 && !seenContent.has(cleaned.toLowerCase().slice(0, 50))) {
      seenContent.add(cleaned.toLowerCase().slice(0, 50))
      areaContents.push(cleaned)
    }
  }

  // If we found SEND area content, combine it
  if (areaContents.length > 0) {
    return areaContents.join('. ')
  }

  // Otherwise, extract ALL bullet points from the section
  const bullets = sectionText.match(/^\s*[-•*]\s*(.+)$/gm)
  if (bullets && bullets.length > 0) {
    const cleanBullets = bullets
      .map(b => b.replace(/^\s*[-•*]\s*/, '').trim())
      .filter(b => b.length > 5)
    if (cleanBullets.length > 0) {
      return cleanBullets.join('. ')
    }
  }

  // Plain content fallback - capture everything in the section
  const plainContent = sectionText
    .replace(/^\s*[-•*]\s*/gm, '') // Remove bullets
    .replace(/\n+/g, ' ') // Join lines
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim()

  return plainContent.length > 10 ? plainContent.slice(0, 2000) : null
}

const EXTRACTION_PATTERNS: Record<keyof DocumentExtraction, RegExp[]> = {
  strengths: [
    /(?:^|\n)\s*strengths?[:\s]*\n/im,
    /(?:^|\n)\s*positive[s]?[:\s]*\n/im,
    /(?:^|\n)\s*what .+ (?:is|are) good at[:\s]*\n/im,
    /(?:^|\n)\s*areas? of strength[:\s]*\n/im,
  ],
  concerns: [
    /(?:^|\n)\s*(?:areas? of )?needs?[:\s]*\n/im,
    /(?:^|\n)\s*concerns?[:\s]*\n/im,
    /(?:^|\n)\s*difficult(?:y|ies)[:\s]*\n/im,
    /(?:^|\n)\s*challenges?[:\s]*\n/im,
    /(?:^|\n)\s*areas? (?:of|for) (?:development|support)[:\s]*\n/im,
  ],
  whatHelps: [
    /(?:^|\n)\s*what helps[:\s]*\n/im,
    /(?:^|\n)\s*what works[:\s]*\n/im,
    /(?:^|\n)\s*(?:effective )?strategies[:\s]*\n/im,
    /(?:^|\n)\s*support(?:s)? (?:that work|in place)[:\s]*\n/im,
    /(?:^|\n)\s*recommendations?[:\s]*\n/im,
  ],
  strategiesTried: [
    /(?:^|\n)\s*(?:strategies?|interventions?) tried[:\s]*\n/im,
    /(?:^|\n)\s*previous (?:strategies?|interventions?|support)[:\s]*\n/im,
    /(?:^|\n)\s*what.+tried[:\s]*\n/im,
    /(?:^|\n)\s*support (?:already )?in place[:\s]*\n/im,
    /(?:^|\n)\s*current (?:provision|support)[:\s]*\n/im,
  ],
  triggers: [
    /(?:^|\n)\s*triggers?[:\s]*\n/im,
    /(?:^|\n)\s*(?:when|what) (?:causes?|makes)[:\s]*\n/im,
    /(?:^|\n)\s*difficult (?:times?|situations?)[:\s]*\n/im,
    /(?:^|\n)\s*antecedents?[:\s]*\n/im,
  ],
  whenOk: [
    /(?:^|\n)\s*when (?:ok|things go well|.+ copes?)[:\s]*\n/im,
    /(?:^|\n)\s*good (?:times?|days?)[:\s]*\n/im,
    /(?:^|\n)\s*(?:when|where) .+ (?:is|feels?) (?:ok|calm|settled)[:\s]*\n/im,
  ],
}

function extractWithKeywords(text: string): InterpretationResult {
  const scores: Record<string, number> = {
    DEMAND_EXCEEDS_SKILL: 0,
    THREAT_AVOIDANCE: 0,
    SENSORY_OVERLOAD: 0,
    SOCIAL_MISMATCH: 0,
    EXEC_FUNCTION_INITIATION: 0,
    INSTRUCTIONAL_MISMATCH: 0,
    STRESS_CONTEXT: 0,
  }

  const evidence: Record<string, string[]> = {}

  // Extract text fields FIRST so we can score only from needs/concerns
  const extraction: DocumentExtraction = {
    strengths: null,
    concerns: null,
    whatHelps: null,
    strategiesTried: null,
    triggers: null,
    whenOk: null,
  }

  // Try SEND area extraction first (for structured documents)
  extraction.strengths = extractSENDAreaContent(text, 'strengths')
  extraction.concerns = extractSENDAreaContent(text, 'needs') ||
                        extractSENDAreaContent(text, 'concerns') ||
                        extractSENDAreaContent(text, 'difficulties')
  extraction.whatHelps = extractSENDAreaContent(text, 'what helps') ||
                         extractSENDAreaContent(text, 'what works') ||
                         extractSENDAreaContent(text, 'recommendations')
  extraction.strategiesTried = extractSENDAreaContent(text, 'strategies used') ||
                               extractSENDAreaContent(text, 'strategies in use') ||
                               extractSENDAreaContent(text, 'strategies in place') ||
                               extractSENDAreaContent(text, 'strategies tried') ||
                               extractSENDAreaContent(text, 'current strategies') ||
                               extractSENDAreaContent(text, 'strategies') ||
                               extractSENDAreaContent(text, 'interventions') ||
                               extractSENDAreaContent(text, 'provision') ||
                               extractSENDAreaContent(text, 'support in place') ||
                               extractSENDAreaContent(text, 'current provision') ||
                               extractSENDAreaContent(text, 'current support') ||
                               extractSENDAreaContent(text, 'approaches')
  extraction.triggers = extractSENDAreaContent(text, 'triggers')
  extraction.whenOk = extractSENDAreaContent(text, 'when ok') ||
                      extractSENDAreaContent(text, 'when things go well')

  // Fallback to pattern matching for fields not found
  for (const [field, patterns] of Object.entries(EXTRACTION_PATTERNS)) {
    if (extraction[field as keyof DocumentExtraction] === null) {
      const result = extractSection(text, patterns)
      if (result) {
        extraction[field as keyof DocumentExtraction] = result
      }
    }
  }

  // Third fallback: inline patterns (single line like "Strengths: good at maths")
  const INLINE_PATTERNS: Record<keyof DocumentExtraction, RegExp[]> = {
    strengths: [
      /strengths?[:\s]+([^\n.]+(?:\.[^\n.]+)?)/i,
      /(?:is|are) good at[:\s]+([^\n.]+)/i,
      /enjoys?[:\s]+([^\n.]+)/i,
    ],
    concerns: [
      /(?:main )?concerns?[:\s]+([^\n.]+(?:\.[^\n.]+)?)/i,
      /needs?[:\s]+([^\n.]+(?:\.[^\n.]+)?)/i,
      /difficult(?:y|ies)[:\s]+([^\n.]+)/i,
    ],
    whatHelps: [
      /what helps[:\s]+([^\n.]+(?:\.[^\n.]+)?)/i,
      /(?:responds|benefits) (?:well )?(?:to|from)[:\s]+([^\n.]+)/i,
    ],
    strategiesTried: [
      /strategies? tried[:\s]+([^\n.]+(?:\.[^\n.]+)?)/i,
      /(?:has|have) tried[:\s]+([^\n.]+)/i,
    ],
    triggers: [
      /triggers?[:\s]+([^\n.]+(?:\.[^\n.]+)?)/i,
    ],
    whenOk: [
      /(?:ok|calm|settled) when[:\s]+([^\n.]+)/i,
      /copes? (?:well )?when[:\s]+([^\n.]+)/i,
    ],
  }

  for (const [field, patterns] of Object.entries(INLINE_PATTERNS)) {
    if (extraction[field as keyof DocumentExtraction] === null) {
      for (const pattern of patterns) {
        const match = text.match(pattern)
        if (match && match[1] && match[1].trim().length > 5) {
          extraction[field as keyof DocumentExtraction] = match[1].trim()
          break
        }
      }
    }
  }

  // Score keywords ONLY from needs/concerns (not strengths) to avoid false positives
  // Combine concerns and triggers for scoring - these indicate areas of difficulty
  const textToScore = [
    extraction.concerns,
    extraction.triggers,
  ].filter(Boolean).join(' ').toLowerCase()

  // If no structured concerns found, fall back to scanning for needs-related sections
  const scoringText = textToScore.length > 20
    ? textToScore
    : text.toLowerCase() // Fallback for unstructured documents

  for (const [keyword, mappings] of Object.entries(KEYWORD_MAPPINGS)) {
    if (scoringText.includes(keyword)) {
      for (const mapping of mappings) {
        scores[mapping.hypothesis] += mapping.weight
        if (!evidence[mapping.hypothesis]) {
          evidence[mapping.hypothesis] = []
        }
        evidence[mapping.hypothesis].push(`Contains "${keyword}"`)
      }
    }
  }

  // Normalize scores to 0-100
  const maxScore = Math.max(...Object.values(scores), 1)
  for (const key of Object.keys(scores)) {
    scores[key] = Math.min(100, Math.round((scores[key] / maxScore) * 80))
  }

  // Build top hypotheses
  const topHypotheses = Object.entries(scores)
    .filter(([, score]) => score > 20)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id, confidence]) => ({
      id,
      label: HYPOTHESES.find(h => h.id === id)?.label || id,
      confidence,
      evidence: evidence[id] || [],
    }))

  // Determine confidence level
  const hasExtraction = Object.values(extraction).some(v => v !== null)
  const hasScores = topHypotheses.length > 0
  const confidence: 'high' | 'medium' | 'low' =
    hasExtraction && hasScores ? 'medium' :
    hasExtraction || hasScores ? 'low' :
    'low'

  return {
    extraction,
    hypothesisScores: scores,
    topHypotheses,
    confidence,
  }
}

// ============================================================================
// Main Interpretation Function
// ============================================================================

export async function interpretDocument(text: string): Promise<InterpretationResult> {
  // Validate input
  if (!text || text.trim().length < 50) {
    return extractWithKeywords(text || '')
  }

  // Check for API key
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    console.log('DocumentInterpreter: No API key, using keyword fallback')
    return extractWithKeywords(text)
  }

  try {
    // Dynamically import to avoid module loading issues
    const Anthropic = (await import('@anthropic-ai/sdk')).default
    const client = new Anthropic({ apiKey })

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2048,
      system: DOCUMENT_INTERPRETATION_PROMPT,
      messages: [{
        role: 'user',
        content: `Please analyze this documentation:\n\n${text}`
      }],
    })

    const textBlock = response.content.find(block => block.type === 'text')
    const responseText = textBlock?.text || ''

    // Parse JSON response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.warn('DocumentInterpreter: Could not parse LLM response, using fallback')
      return extractWithKeywords(text)
    }

    const parsed = JSON.parse(jsonMatch[0])

    // Build result with evidence
    const evidenceMap = parsed.evidence || {}
    const topHypotheses = Object.entries(parsed.hypothesisScores as Record<string, number>)
      .filter(([, score]) => score > 20)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, confidence]) => ({
        id,
        label: HYPOTHESES.find(h => h.id === id)?.label || id,
        confidence,
        evidence: (evidenceMap[id] as string[]) || [],
      }))

    // Determine confidence based on extraction quality
    const extraction = parsed.extraction as DocumentExtraction
    const filledFields = Object.values(extraction).filter(v => v !== null).length
    const confidence: 'high' | 'medium' | 'low' =
      filledFields >= 4 && topHypotheses.length >= 2 ? 'high' :
      filledFields >= 2 || topHypotheses.length >= 1 ? 'medium' :
      'low'

    return {
      extraction,
      hypothesisScores: parsed.hypothesisScores,
      topHypotheses,
      confidence,
    }
  } catch (error) {
    console.error('DocumentInterpreter: LLM call failed, using fallback:', error)
    return extractWithKeywords(text)
  }
}

// ============================================================================
// Export for testing
// ============================================================================

export const _testing = {
  extractWithKeywords,
  KEYWORD_MAPPINGS,
  EXTRACTION_PATTERNS,
}
