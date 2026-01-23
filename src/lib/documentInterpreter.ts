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

// Contextual phrases that indicate difficulties (not just single words)
// These phrases provide context to avoid false positives
const KEYWORD_MAPPINGS: Record<string, { hypothesis: string; weight: number }[]> = {
  // DEMAND_EXCEEDS_SKILL - phrases indicating skill gaps
  'struggling with': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'struggles with': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'behind in': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'below age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'below expected': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'cannot yet': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'unable to': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'finds difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'finds it difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'difficulty with': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'gaps in learning': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'gaps in knowledge': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'reading age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'spelling age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'working at': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'significantly delayed': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'delayed': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],

  // THREAT_AVOIDANCE - phrases indicating anxiety/avoidance
  'becomes anxious': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'feels anxious': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'high anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'anxiety about': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'anxious in': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'anxious when': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'worries about': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'worried about': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'worries excessively': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'avoids': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'refuses to': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 10 }],
  'scared of': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'fearful of': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'fear of': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'panic attack': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'meltdown': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'shuts down': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'flight response': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'fight or flight': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'low self-esteem': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'low confidence': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'school refusal': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'emotionally based school avoidance': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'ebsa': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  // Emotional regulation / dysregulation
  'dysregulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'dysregulated': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'emotional dysregulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'difficulty regulating': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'struggles to regulate': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'regulating emotions': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'emotional regulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'self-regulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'self regulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'co-regulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'difficulty managing emotions': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'managing big feelings': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'big emotions': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'emotional outbursts': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'explosive': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'escalates quickly': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'quick to escalate': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'difficulty calming': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'slow to calm': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'takes a long time to calm': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'zones of regulation': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  // Difficulty expressing emotions
  'difficulty expressing': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'expressing emotions': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'expressing feelings': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'communicating emotions': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'verbalising feelings': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'verbalizing feelings': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'alexithymia': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'interoception': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'interoceptive': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],

  // SENSORY_OVERLOAD - phrases indicating sensory difficulties
  'sensory difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'sensory needs': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensory processing': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'sensory sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensitive to noise': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensitive to light': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensitive to touch': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'loud noises': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'covers ears': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'hands over ears': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'overwhelmed by': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],
  'finds overwhelming': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'crowded spaces': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'busy environments': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'dining hall': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'assembly': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'clothing textures': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'certain textures': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'struggles with uniform': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'seams': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'labels': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'seeks sensory input': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'sensory seeking': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  // Physical/motor difficulties (grouped with Sensory in SEND Code of Practice)
  'motor difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'motor skills': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'fine motor': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'gross motor': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'motor coordination': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'coordination difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'poor coordination': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'movement difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'difficulty with movement': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'physical difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'physical needs': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'dyspraxia': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'developmental coordination disorder': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'dcd': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'clumsy': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'poor balance': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'balance difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'spatial awareness': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'body awareness': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'proprioception': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'proprioceptive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'vestibular': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'handwriting difficulties': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'difficulty with handwriting': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'pencil grip': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'hypermobility': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'hypermobile': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'eds': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'ehlers-danlos': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'physical disability': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'mobility': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],

  // SOCIAL_MISMATCH - phrases indicating social understanding difficulties
  'social communication': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'social interaction': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'social skills': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'social difficulties': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'difficulty with friendships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'making friends': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'maintaining friendships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'socially isolated': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'peer relationships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'conflict with peers': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'misreads social': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'misses social cues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'social cues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'takes things literally': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'literal interpretation': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'non-literal language': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'sarcasm': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'idioms': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'difficulty in groups': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'group work difficult': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'unstructured time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],
  'break time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'lunch time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],

  // EXEC_FUNCTION_INITIATION - phrases indicating executive function difficulties
  'poor organisation': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'poor organization': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'organisational difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'organizational difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty organising': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty organizing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'loses belongings': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'loses equipment': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'forgets to': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'often forgets': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'easily distracted': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'gets distracted': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty sustaining attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'maintaining attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'attention difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'poor attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'short attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty focusing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'loses focus': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty getting started': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'trouble starting': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty initiating': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'task initiation': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty planning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'poor planning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'time management': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'working memory': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'executive function': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],

  // INSTRUCTIONAL_MISMATCH - phrases indicating learning style needs
  'needs visual': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'visual learner': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual support': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'difficulty with verbal instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'following verbal': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'processing time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'processing speed': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'slow processing': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'difficulty understanding': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'following instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'multi-step instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'needs chunking': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'needs instructions broken down': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'one instruction at a time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],

  // STRESS_CONTEXT - phrases indicating external stressors
  'difficulties at home': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'home life': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'family circumstances': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'family difficulties': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'transition to': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'change of school': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'new school': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'bereavement': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'parental separation': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parents separated': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parents divorced': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'recently moved': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'moved house': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'trauma': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'adverse childhood': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'aces': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'young carer': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'looked after': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'lac': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'child in care': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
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
