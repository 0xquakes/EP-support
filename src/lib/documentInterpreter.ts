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

const EXTRACTION_PATTERNS: Record<keyof DocumentExtraction, RegExp[]> = {
  strengths: [
    /strengths?[:\s]+([^.]+)/gi,
    /good at[:\s]+([^.]+)/gi,
    /enjoys?[:\s]+([^.]+)/gi,
    /positive[s]?[:\s]+([^.]+)/gi,
    /likes?[:\s]+([^.]+)/gi,
  ],
  concerns: [
    /concern[s]?[:\s]+([^.]+)/gi,
    /difficult(?:y|ies)[:\s]+([^.]+)/gi,
    /challenge[s]?[:\s]+([^.]+)/gi,
    /struggle[s]?[:\s]+([^.]+)/gi,
    /issue[s]?[:\s]+([^.]+)/gi,
    /need[s]?[:\s]+([^.]+)/gi,
  ],
  whatHelps: [
    /what helps[:\s]+([^.]+)/gi,
    /benefits from[:\s]+([^.]+)/gi,
    /responds well to[:\s]+([^.]+)/gi,
    /works well when[:\s]+([^.]+)/gi,
    /helpful[:\s]+([^.]+)/gi,
  ],
  strategiesTried: [
    /strateg(?:y|ies)[:\s]+([^.]+)/gi,
    /intervention[s]?[:\s]+([^.]+)/gi,
    /tried[:\s]+([^.]+)/gi,
    /implemented[:\s]+([^.]+)/gi,
    /support in place[:\s]+([^.]+)/gi,
  ],
  triggers: [
    /trigger[s]?[:\s]+([^.]+)/gi,
    /causes[:\s]+([^.]+)/gi,
    /when[:\s]+([^.]+)/gi,
    /difficult times[:\s]+([^.]+)/gi,
  ],
  whenOk: [
    /when ok[:\s]+([^.]+)/gi,
    /copes well[:\s]+([^.]+)/gi,
    /better when[:\s]+([^.]+)/gi,
    /good days[:\s]+([^.]+)/gi,
  ],
}

function extractWithKeywords(text: string): InterpretationResult {
  const lowerText = text.toLowerCase()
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

  // Score based on keywords
  for (const [keyword, mappings] of Object.entries(KEYWORD_MAPPINGS)) {
    if (lowerText.includes(keyword)) {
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

  // Extract text fields using patterns
  const extraction: DocumentExtraction = {
    strengths: null,
    concerns: null,
    whatHelps: null,
    strategiesTried: null,
    triggers: null,
    whenOk: null,
  }

  for (const [field, patterns] of Object.entries(EXTRACTION_PATTERNS)) {
    for (const pattern of patterns) {
      const matches = text.match(pattern)
      if (matches && matches[1]) {
        extraction[field as keyof DocumentExtraction] = matches[1].trim()
        break
      }
    }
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
