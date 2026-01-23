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
  // DEMAND_EXCEEDS_SKILL - phrases indicating skill gaps and learning difficulties
  'struggling with': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'struggles with': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'behind in': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'below age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'below expected': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'below average': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'below peers': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'cannot yet': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'unable to': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'finds difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'finds it difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'finds it hard': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'difficulty with': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'gaps in learning': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'gaps in knowledge': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'gaps in understanding': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'reading age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'spelling age': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'working at': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'working below': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'working towards': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'not yet meeting': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'significantly delayed': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'delayed development': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'developmental delay': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  // Literacy difficulties
  'literacy difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'reading difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'difficulty reading': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'reading comprehension': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'decoding difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'phonics': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'phonological awareness': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'writing difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'difficulty with writing': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'written work': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'spelling difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'poor spelling': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  // Numeracy difficulties
  'numeracy difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'maths difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'math difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'number sense': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'mathematical concepts': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'times tables': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  // Specific Learning Difficulties
  'specific learning difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'spld': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'dyslexia': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'dyslexic': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'dyscalculia': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'dysgraphia': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }, { hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  // Cognitive and learning
  'learning difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'learning needs': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'learning disability': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'cognitive difficulties': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'cognitive ability': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'low cognitive': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'global delay': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'moderate learning': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'mld': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'severe learning': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'sld': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'profound and multiple': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  'pmld': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 35 }],
  // Task demands
  'finds the work too hard': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'work is too difficult': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 30 }],
  'tasks too challenging': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 25 }],
  'needs differentiated': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'needs adapted': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'needs modified': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'scaffolding': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'pre-teaching': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'catch-up': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'intervention group': [{ hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],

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
  // Additional anxiety phrases
  'generalised anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'generalized anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'separation anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'social anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'performance anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'test anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'exam anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'heightened anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'severe anxiety': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'anxiety disorder': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  // Physical symptoms of anxiety
  'somatic symptoms': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'stomach aches': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'tummy aches': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'headaches': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'feeling sick': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'physical complaints': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'medical room': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'hyperventilat': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'heart racing': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'sweating': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'trembling': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'freezes': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'freeze response': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'fawn response': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  // Selective mutism
  'selective mutism': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'selectively mute': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'does not speak': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'will not speak': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'refuses to speak': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'only speaks to': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'verbal in some settings': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  // Avoidance behaviours
  'task avoidance': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'avoidance behaviour': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'avoidance behavior': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'avoids certain': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'hides under': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'runs away': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'runs out': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'leaves the room': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'leaves the classroom': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'absconding': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'absconds': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  // Mood and wellbeing
  'low mood': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'depressed': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'depression': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'withdrawn': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'tearful': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'cries easily': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'often cries': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'emotional wellbeing': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'mental health': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'camhs': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'self-harm': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'self harm': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  'suicidal': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 35 }],
  // Perfectionism and fear of failure
  'perfectionist': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'perfectionism': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'fear of failure': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'fear of getting it wrong': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'afraid of making mistakes': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 30 }],
  'won\'t try': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 15 }],
  'gives up easily': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'negative self-talk': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
  'says they can\'t': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 20 }, { hypothesis: 'DEMAND_EXCEEDS_SKILL', weight: 20 }],
  'says they\'re stupid': [{ hypothesis: 'THREAT_AVOIDANCE', weight: 25 }],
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
  'sensory processing disorder': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'spd': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensory sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensory sensitivity': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensory sensitivities': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'hypersensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'hypersensitivity': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'hyposensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensory overload': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'sensory overwhelm': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'sensory diet': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'sensory breaks': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'sensory room': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'sensory circuit': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  // Auditory/noise sensitivity
  'sensitive to noise': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'noise sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'auditory sensitivity': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'auditory processing': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'loud noises': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'sudden noises': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'unexpected sounds': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'covers ears': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'hands over ears': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'ear defenders': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'noise-cancelling': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'background noise': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'distracted by sounds': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  // Visual sensitivity
  'sensitive to light': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'light sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'visual sensitivity': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'bright lights': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'fluorescent lights': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'visual clutter': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'visual overload': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'squints': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'coloured overlays': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'irlen': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'scotopic sensitivity': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'visual stress': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  // Tactile sensitivity
  'sensitive to touch': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'touch sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'tactile sensitivity': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'tactile defensiv': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'doesn\'t like being touched': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'avoids touch': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'light touch': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'deep pressure': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'weighted blanket': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'fidget': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'fidgeting': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'fidget toy': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  // Clothing/texture
  'clothing textures': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'certain textures': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'texture sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'struggles with uniform': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'clothing difficult': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'seams': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'labels': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'tight clothing': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'loose clothing': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'socks': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'shoes': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  // Smell/taste
  'sensitive to smells': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'smell sensitive': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 30 }],
  'olfactory': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'certain foods': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'food textures': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'picky eater': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'restricted diet': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'arfid': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'avoidant restrictive food': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 35 }],
  'oral sensory': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'chewing': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'chew toy': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'mouths objects': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  // Environment
  'overwhelmed by': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],
  'finds overwhelming': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'crowded spaces': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'crowded environment': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'busy environments': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'busy classroom': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'dining hall': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'canteen': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'assembly': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'playground': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'corridor': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'needs quiet space': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'quiet area': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'calm space': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  // Sensory seeking
  'seeks sensory input': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'sensory seeking': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'sensory seeker': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'seeks movement': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'movement breaks': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'needs to move': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'difficulty sitting still': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }, { hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'wobble cushion': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'standing desk': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'bouncing': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'rocking': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'spinning': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 20 }],
  'stimming': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
  'self-stimulatory': [{ hypothesis: 'SENSORY_OVERLOAD', weight: 25 }],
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
  'social communication difficult': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'social interaction': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'social interaction difficult': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'social skills': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'social skills difficult': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'social understanding': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'social difficulties': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'social needs': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  // Friendships and relationships
  'difficulty with friendships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'difficulty making friends': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'making friends': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'keeping friends': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'maintaining friendships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'no friends': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'few friends': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'limited friendships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'prefers adults': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'relates better to adults': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'prefers younger children': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'prefers older children': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'socially isolated': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'isolation': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'lonely': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'on the periphery': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'plays alone': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'solitary play': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  // Peer relationships
  'peer relationships': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'peer difficulties': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'conflict with peers': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'falls out with': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'arguments with peers': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'bullying': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'being bullied': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'target of bullying': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  'victim of bullying': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 20 }],
  // Social cues and understanding
  'misreads social': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'misreading social': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'misses social cues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'social cues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'non-verbal cues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'body language': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'facial expressions': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'reading faces': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'tone of voice': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  // Theory of mind and perspective
  'theory of mind': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'perspective taking': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'others\' perspectives': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'other people\'s feelings': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'empathy difficult': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'difficulty with empathy': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'understanding others': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'recognising emotions': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'recognizing emotions': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'mind-blindness': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  // Literal understanding and language
  'takes things literally': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'literal interpretation': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'literal understanding': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'very literal': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'non-literal language': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'figurative language': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'sarcasm': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'idioms': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'metaphors': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'jokes': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'doesn\'t understand jokes': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'inference': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'implied meaning': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  // Communication difficulties
  'communication difficulties': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'speech and language': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'slcn': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'speech language communication': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'pragmatic language': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'pragmatics': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'social pragmatic': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 35 }],
  'conversation skills': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'turn-taking': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'taking turns': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'interrupts': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'talks over': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'monologues': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'one-sided conversation': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'topic maintenance': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'changes topic': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'special interest': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  // Group and social situations
  'difficulty in groups': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'group work difficult': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'struggles in groups': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'partner work': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'collaborative work': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'unstructured time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],
  'break time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'lunch time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'playtime': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'free time': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  // Social rules
  'social rules': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'unwritten rules': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'hidden curriculum': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 30 }],
  'appropriate behaviour': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'appropriate behavior': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'social boundaries': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'personal space': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'social stories': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 20 }],
  'comic strip conversations': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],
  'social scripts': [{ hypothesis: 'SOCIAL_MISMATCH', weight: 25 }],

  // EXEC_FUNCTION_INITIATION - phrases indicating executive function difficulties
  'executive function': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'executive functioning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'executive skills': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  // Organisation
  'poor organisation': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'poor organization': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'organisational difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'organizational difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'organisational skills': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'organizational skills': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty organising': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty organizing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'disorganised': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'disorganized': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'messy work': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'untidy': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  'loses belongings': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'loses equipment': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'loses things': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'misplaces': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'can\'t find': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  // Memory and forgetting
  'forgets to': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'often forgets': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'forgetful': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'poor memory': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'memory difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'working memory': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'short-term memory': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'forgets instructions': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }, { hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  'forgets what to do': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'remembering': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  // Attention and focus
  'easily distracted': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'gets distracted': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'distracted by': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'distractible': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty sustaining attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'sustaining attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'maintaining attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'attention difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'attention needs': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'poor attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'poor concentration': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'short attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'limited attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty focusing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty concentrating': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'loses focus': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'loses concentration': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'off-task': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'on task': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  'daydreams': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'daydreaming': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'in their own world': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'zones out': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'adhd': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'add': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'attention deficit': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  // Task initiation and completion
  'difficulty getting started': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'trouble starting': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'struggles to start': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'difficulty initiating': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 35 }],
  'task initiation': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'slow to start': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'reluctant to start': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'needs prompting to start': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty completing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'doesn\'t finish': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'incomplete work': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'unfinished work': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'task completion': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'follow through': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'doesn\'t follow through': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  // Planning and sequencing
  'difficulty planning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'poor planning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'planning skills': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty sequencing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'sequencing difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'step by step': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 15 }],
  'breaking down tasks': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'prioritising': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'prioritizing': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'time management': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'poor time management': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'sense of time': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'time awareness': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'time blind': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'rushes': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'rushes through': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  // Impulsivity
  'impulsive': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'impulsivity': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'acts without thinking': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'doesn\'t think before': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'blurts out': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'shouts out': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'calls out': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }],
  'difficulty waiting': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'can\'t wait': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty taking turns': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }, { hypothesis: 'SOCIAL_MISMATCH', weight: 15 }],
  'inhibition': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'poor impulse control': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'self-control': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  // Cognitive flexibility
  'cognitive flexibility': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'flexible thinking': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty with change': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }, { hypothesis: 'THREAT_AVOIDANCE', weight: 15 }],
  'rigid thinking': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'rigidity': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'inflexible': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'difficulty transitioning': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'transition difficulties': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'shifting attention': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'task switching': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  // Hyperactivity
  'hyperactive': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'hyperactivity': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 30 }],
  'constantly moving': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'always on the go': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'fidgety': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 20 }, { hypothesis: 'SENSORY_OVERLOAD', weight: 15 }],
  'restless': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'can\'t sit still': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],
  'out of seat': [{ hypothesis: 'EXEC_FUNCTION_INITIATION', weight: 25 }],

  // INSTRUCTIONAL_MISMATCH - phrases indicating learning style and instruction needs
  // Visual learning needs
  'needs visual': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'visual learner': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual learning': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual support': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual supports': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual timetable': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual schedule': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual cues': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual prompts': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'visual aids': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'pictures help': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'symbols': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  'widget symbols': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'makaton': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  // Verbal instruction difficulties
  'difficulty with verbal instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'verbal instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'following verbal': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'oral instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'spoken instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'difficulty listening': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'listening skills': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'receptive language': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'understanding language': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'language comprehension': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  // Processing
  'processing time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'processing speed': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'slow processing': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'processing difficulties': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'processing delay': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'needs time to process': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'extra time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'wait time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'thinking time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'slow to respond': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'delayed response': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  // Auditory processing
  'auditory processing disorder': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 35 }],
  'apd': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 35 }],
  'central auditory': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 35 }],
  'capd': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 35 }],
  'auditory discrimination': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'auditory memory': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'mishears': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'hears incorrectly': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'difficulty hearing': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'hearing impairment': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'hearing loss': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'deaf': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'hearing aids': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'radio aid': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'fm system': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  // Following instructions
  'difficulty understanding': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'following instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'difficulty following instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'doesn\'t follow instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'struggles to follow': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'multi-step instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'multiple instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'complex instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'long instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'only follows first': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'needs chunking': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'chunked instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'needs instructions broken down': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 30 }],
  'broken down into steps': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'one instruction at a time': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'individual instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'simplified instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'simplified language': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'clear instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  'explicit instructions': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  // Checking and repetition
  'needs checking': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'needs repetition': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'asks to repeat': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'asks what to do': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'seeks clarification': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'checks frequently': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'over-reliant on adult': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'adult support': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  '1:1 support': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'one to one support': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  // Demonstration and modelling
  'needs demonstration': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'needs modelling': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'needs modeling': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 25 }],
  'learns by watching': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'hands-on': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 15 }],
  'kinesthetic': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'concrete examples': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'concrete resources': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],
  'manipulatives': [{ hypothesis: 'INSTRUCTIONAL_MISMATCH', weight: 20 }],

  // STRESS_CONTEXT - phrases indicating external stressors
  // Family circumstances
  'difficulties at home': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'problems at home': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'home life': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'home situation': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'family circumstances': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'family situation': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'family difficulties': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'family problems': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'family breakdown': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'family conflict': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'domestic': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'domestic violence': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'domestic abuse': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'parental mental health': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parent\'s mental health': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parent in prison': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parental imprisonment': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parental substance': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parent drug': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parent alcohol': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  // Separation and divorce
  'parental separation': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parents separated': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parents separating': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'parents divorced': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'divorce': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'separated parents': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'split household': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'between two homes': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'custody': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'contact arrangements': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  // Bereavement and loss
  'bereavement': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'bereaved': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'death of': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'died': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'lost a': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'loss of': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'grieving': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'grief': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  // Transitions and change
  'transition to': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'transition period': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'significant change': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'major change': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'change of school': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'new school': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'changed schools': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'moved schools': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'recently moved': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'moved house': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'moved area': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'relocated': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'relocation': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'new baby': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'new sibling': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  // Trauma and adversity
  'trauma': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'traumatic': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'traumatised': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'traumatized': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'ptsd': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'adverse childhood': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'aces': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'adverse experiences': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'developmental trauma': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'early trauma': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'neglect': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'abuse': [{ hypothesis: 'STRESS_CONTEXT', weight: 35 }],
  'safeguarding': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'child protection': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'cp plan': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'cin': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'child in need': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  // Care status
  'young carer': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'young carers': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'caring responsibilities': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'looks after': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'looked after child': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'looked after': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'lac': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'child in care': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'children in care': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'cla': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'care experienced': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'foster': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'foster care': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'foster carer': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'kinship care': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'adopted': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'adoption': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'previously looked after': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'plac': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  // Medical and health
  'medical condition': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'health condition': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'chronic illness': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'long-term illness': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'frequent hospital': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'hospital appointments': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'medical appointments': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'medication': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'pain': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'chronic pain': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'fatigue': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'chronic fatigue': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'family member ill': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'parent ill': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'sibling ill': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  // Attendance and engagement
  'poor attendance': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'low attendance': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'attendance issues': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'persistent absence': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'pa': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'frequent absences': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'misses school': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'missed school': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  'time out of school': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'time out of education': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'eotas': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'elective home education': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'ehe': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'exclusion': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'excluded': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'fixed term exclusion': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'suspension': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'suspended': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'at risk of exclusion': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'managed move': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'alternative provision': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'pru': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'pupil referral unit': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  // Financial and housing
  'financial difficulties': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'financial hardship': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'poverty': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'free school meals': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'fsm': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'pupil premium': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'housing issues': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'temporary accommodation': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'homeless': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'overcrowded': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
  // Refugee and asylum
  'refugee': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'asylum seeker': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'asylum seeking': [{ hypothesis: 'STRESS_CONTEXT', weight: 30 }],
  'new to country': [{ hypothesis: 'STRESS_CONTEXT', weight: 25 }],
  'eal': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'english as additional language': [{ hypothesis: 'STRESS_CONTEXT', weight: 15 }],
  'new to english': [{ hypothesis: 'STRESS_CONTEXT', weight: 20 }],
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
