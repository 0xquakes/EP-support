/**
 * LLM Layer with Safety Guardrails
 *
 * Provides AI-generated text for exports with:
 * - Diagnosis assertion blocking
 * - Strategy name validation
 * - Automatic regeneration on safety violations
 * - Fallback to deterministic text when no API key
 */

import Anthropic from '@anthropic-ai/sdk'
import { ExportCaseData } from '@/templates/types'

// ============================================================================
// Types
// ============================================================================

export interface LLMProvider {
  name: string
  generate(systemPrompt: string, userPrompt: string): Promise<string>
}

export interface DraftOutputs {
  teacherText: string
  parentText: string
  epText: string
}

export interface MissingInfoItem {
  field: string
  label: string
  importance: 'required' | 'recommended' | 'optional'
}

export interface SafetyViolation {
  type: 'diagnosis_assertion' | 'unauthorized_strategy' | 'other'
  detail: string
}

// ============================================================================
// Blocked Terms and Patterns
// ============================================================================

// Diagnosis terms that must not appear as assertions
const DIAGNOSIS_PATTERNS = [
  // Direct assertions - "has X", "is X", "diagnosed with X"
  /\b(has|have|is|are|diagnosed with|suffers from|living with)\s+(autism|autistic|ASD|ADHD|ADD|attention deficit|dyslexia|dyslexic|dyscalculia|dyspraxia|DCD|OCD|ODD|oppositional defiant|conduct disorder|anxiety disorder|depression|bipolar|schizophrenia|personality disorder|learning disability|learning difficulty|intellectual disability|developmental delay|speech and language disorder|sensory processing disorder|attachment disorder|RAD|FASD|foetal alcohol|tourette)/gi,
  // "The child's autism" style
  /\b(the|this)\s+(child|pupil|student|young person)'?s?\s+(autism|ADHD|dyslexia|OCD|ODD|anxiety|depression)/gi,
  // "Their autism/ADHD" etc
  /\b(their|his|her)\s+(autism|ADHD|ADD|dyslexia|OCD|ODD|anxiety disorder|depression|bipolar)/gi,
]

// Acceptable phrasing patterns (hypothetical, descriptive)
const ACCEPTABLE_PATTERNS = [
  /may be related to/gi,
  /could be linked to/gi,
  /consistent with/gi,
  /similar to profiles of/gi,
  /difficulties associated with/gi,
  /traits often seen in/gi,
  /presenting with/gi,
  /showing signs that may indicate/gi,
]

// ============================================================================
// Safety Checking
// ============================================================================

export function checkForDiagnosisAssertions(text: string): SafetyViolation | null {
  for (const pattern of DIAGNOSIS_PATTERNS) {
    const match = text.match(pattern)
    if (match) {
      return {
        type: 'diagnosis_assertion',
        detail: `Found diagnosis assertion: "${match[0]}"`,
      }
    }
  }
  return null
}

export function checkForUnauthorizedStrategies(
  text: string,
  allowedStrategies: string[]
): SafetyViolation | null {
  // Common strategy-like terms to check for
  const strategyPatterns = [
    /\b(implement|use|apply|try)\s+(?:the\s+)?["']?([A-Z][a-zA-Z\s]+(?:Strategy|Approach|Method|Technique|Intervention))["']?/gi,
  ]

  for (const pattern of strategyPatterns) {
    let match
    while ((match = pattern.exec(text)) !== null) {
      const mentionedStrategy = match[2]?.trim()
      if (mentionedStrategy) {
        const isAllowed = allowedStrategies.some(
          allowed => allowed.toLowerCase() === mentionedStrategy.toLowerCase() ||
                     mentionedStrategy.toLowerCase().includes(allowed.toLowerCase())
        )
        if (!isAllowed) {
          return {
            type: 'unauthorized_strategy',
            detail: `Found unauthorized strategy reference: "${mentionedStrategy}"`,
          }
        }
      }
    }
  }
  return null
}

export function validateOutput(
  text: string,
  allowedStrategies: string[]
): SafetyViolation | null {
  // Check for diagnosis assertions
  const diagnosisViolation = checkForDiagnosisAssertions(text)
  if (diagnosisViolation) return diagnosisViolation

  // Check for unauthorized strategies
  const strategyViolation = checkForUnauthorizedStrategies(text, allowedStrategies)
  if (strategyViolation) return strategyViolation

  return null
}

// ============================================================================
// System Prompts
// ============================================================================

const BASE_SYSTEM_PROMPT = `You are an educational psychology assistant helping UK school staff support pupils with additional needs. Your role is to draft clear, professional text for school documents.

CRITICAL SAFETY RULES - YOU MUST FOLLOW THESE:
1. NEVER make diagnosis assertions. Never say a child "has autism", "has ADHD", "is autistic", "is dyslexic", etc.
2. ONLY use hypothetical, descriptive language like:
   - "difficulties may be related to..."
   - "presenting with traits consistent with..."
   - "showing patterns often associated with..."
3. ONLY reference strategies that have been explicitly provided to you
4. Use UK educational terminology (pupil not student, SENCO, Key Stage, etc.)
5. Write in a supportive, strengths-based tone
6. Avoid jargon - write so parents and classroom staff can understand

OUTPUT FORMAT: Write in clear paragraphs. Do not use markdown headers or bullet points unless specifically asked.`

const REINFORCED_SYSTEM_PROMPT = `${BASE_SYSTEM_PROMPT}

REINFORCED WARNING: A previous attempt contained a safety violation. You MUST be extra careful:
- ABSOLUTELY NO diagnosis statements like "has autism" or "is ADHD"
- Use ONLY hypothetical language: "may", "could", "appears to", "consistent with"
- Reference ONLY the exact strategies provided - do not suggest new ones
- If unsure, err on the side of caution

This is critical - violations could cause harm to the child and legal issues for the school.`

// ============================================================================
// Anthropic Provider
// ============================================================================

class AnthropicProvider implements LLMProvider {
  name = 'anthropic'
  private client: Anthropic

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey })
  }

  async generate(systemPrompt: string, userPrompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    })

    const textBlock = response.content.find(block => block.type === 'text')
    return textBlock?.text || ''
  }
}

// ============================================================================
// Provider Management
// ============================================================================

let currentProvider: LLMProvider | null = null

export function initLLMProvider(): LLMProvider | null {
  const apiKey = process.env.ANTHROPIC_API_KEY

  if (!apiKey) {
    console.warn('LLM: No ANTHROPIC_API_KEY found, using deterministic fallback')
    return null
  }

  currentProvider = new AnthropicProvider(apiKey)
  return currentProvider
}

export function getLLMProvider(): LLMProvider | null {
  if (currentProvider === null) {
    return initLLMProvider()
  }
  return currentProvider
}

export function isLLMAvailable(): boolean {
  return getLLMProvider() !== null
}

// ============================================================================
// Safe Generation with Retry
// ============================================================================

async function safeGenerate(
  provider: LLMProvider,
  systemPrompt: string,
  userPrompt: string,
  allowedStrategies: string[],
  maxAttempts: number = 2
): Promise<string> {
  let currentSystemPrompt = systemPrompt

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const output = await provider.generate(currentSystemPrompt, userPrompt)

    const violation = validateOutput(output, allowedStrategies)

    if (!violation) {
      return output
    }

    console.warn(`LLM safety violation (attempt ${attempt}/${maxAttempts}):`, violation)

    if (attempt < maxAttempts) {
      // Use reinforced prompt for retry
      currentSystemPrompt = REINFORCED_SYSTEM_PROMPT
    } else {
      // Max attempts reached, return a sanitized version or throw
      throw new Error(`LLM output failed safety checks after ${maxAttempts} attempts: ${violation.detail}`)
    }
  }

  throw new Error('Unexpected: safeGenerate loop completed without return')
}

// ============================================================================
// Draft Outputs
// ============================================================================

function buildTeacherPrompt(caseData: ExportCaseData): string {
  const strategies = caseData.plan?.actions.map(a => `- ${a.strategyName}: ${a.howTo.join('; ')}`).join('\n') || 'None selected'
  const hypotheses = caseData.hypotheses.map(h => `- ${h.hypothesisLabel}: ${h.rationale}`).join('\n') || 'None'

  return `Write a brief, practical summary for classroom teachers supporting ${caseData.pupilInitials} (${caseData.yearGroup}).

PUPIL CONTEXT:
- School: ${caseData.school.name}
- Pathway: ${caseData.pathwayLabel}
- Key Adults: ${caseData.keyAdults || 'Not specified'}
- Strengths: ${caseData.consultation?.strengths || 'Not recorded'}
- What helps: ${caseData.consultation?.whatHelps || 'Not recorded'}
- Early signs of difficulty: ${caseData.consultation?.earlySigns || 'Not recorded'}
- Two-week goal: ${caseData.consultation?.twoWeekGoal || 'Not set'}

WORKING HYPOTHESES (not diagnoses):
${hypotheses}

SELECTED STRATEGIES TO IMPLEMENT:
${strategies}

Write 2-3 paragraphs that:
1. Briefly explain what the teacher might notice and why (without diagnosing)
2. Summarise the key strategies they should use
3. Mention what success might look like

Keep it under 200 words, practical, and positive.`
}

function buildParentPrompt(caseData: ExportCaseData): string {
  const strategies = caseData.plan?.actions.map(a => a.strategyName).join(', ') || 'support strategies'

  return `Write a warm, reassuring letter section for parents/carers of ${caseData.pupilInitials}.

CONTEXT:
- School: ${caseData.school.name}
- Year Group: ${caseData.yearGroup}
- Area of focus: ${caseData.pathwayLabel}
- Child's strengths: ${caseData.consultation?.strengths || 'Many strengths observed'}
- What we're trying: ${strategies}
- Two-week goal: ${caseData.consultation?.twoWeekGoal || 'To see improvement'}

Write 2-3 paragraphs that:
1. Acknowledge the partnership with parents
2. Explain simply what school is doing to help (use the strategy names provided)
3. Suggest 1-2 things parents can do at home to support
4. End with a positive, hopeful note

Use warm, accessible language. Avoid jargon. Under 180 words.`
}

function buildEPPrompt(caseData: ExportCaseData): string {
  const hypotheses = caseData.hypotheses.map(h => `- ${h.hypothesisLabel}: ${h.rationale}`).join('\n') || 'None documented'
  const strategies = caseData.plan?.actions.map(a => `- ${a.strategyName} (${a.frequency}, ${a.dose})`).join('\n') || 'None'
  const measures = caseData.plan?.measures.map(m => `- ${m.measureName} (${m.frequencyLabel})`).join('\n') || 'None'

  return `Write a professional summary for an EP referral evidence pack regarding ${caseData.pupilInitials}.

CASE DETAILS:
- School: ${caseData.school.name}
- Year: ${caseData.yearGroup}
- Pathway: ${caseData.pathwayLabel}
- Presenting concern: ${caseData.consultation?.presentingConcern || 'See consultation notes'}
- Context/triggers: ${caseData.consultation?.contextTriggers?.join(', ') || 'Not documented'}
- What's been tried: ${caseData.consultation?.whatTriedAlready || 'See plan'}

WORKING HYPOTHESES:
${hypotheses}

INTERVENTION PLAN:
${strategies}

PROGRESS MONITORING:
${measures}
Total entries recorded: ${caseData.measureSummary?.totalEntries || 0}
Overall fidelity: ${caseData.measureSummary?.overallFidelity != null ? `${caseData.measureSummary.overallFidelity.toFixed(0)}%` : 'Not yet measured'}

Write a professional 2-3 paragraph summary that:
1. Describes the presenting difficulties and school's understanding (hypotheses, not diagnoses)
2. Outlines interventions tried and fidelity of implementation
3. Summarises progress and current status

Use professional educational psychology language. Under 250 words.`
}

export async function draftOutputs(
  caseData: ExportCaseData,
  selectedStrategies: string[]
): Promise<DraftOutputs> {
  const provider = getLLMProvider()

  if (!provider) {
    // Fallback to deterministic text
    return generateDeterministicOutputs(caseData)
  }

  try {
    // Generate all three outputs with safety checking
    const [teacherText, parentText, epText] = await Promise.all([
      safeGenerate(
        provider,
        BASE_SYSTEM_PROMPT,
        buildTeacherPrompt(caseData),
        selectedStrategies
      ),
      safeGenerate(
        provider,
        BASE_SYSTEM_PROMPT,
        buildParentPrompt(caseData),
        selectedStrategies
      ),
      safeGenerate(
        provider,
        BASE_SYSTEM_PROMPT,
        buildEPPrompt(caseData),
        selectedStrategies
      ),
    ])

    return { teacherText, parentText, epText }
  } catch (error) {
    console.error('LLM generation failed, using fallback:', error)
    return generateDeterministicOutputs(caseData)
  }
}

// ============================================================================
// Missing Info Checklist
// ============================================================================

function buildMissingInfoPrompt(caseData: ExportCaseData): string {
  return `Analyse this case data and identify what information is missing or incomplete for a thorough EP referral.

CASE DATA:
${JSON.stringify(caseData, null, 2)}

Return a JSON array of missing items. Each item should have:
- "field": the data field name (e.g., "consultation.strengths")
- "label": human-readable description (e.g., "Pupil's identified strengths")
- "importance": "required" | "recommended" | "optional"

Focus on educationally relevant information. Return ONLY valid JSON, no other text.`
}

export async function missingInfoChecklist(
  caseData: ExportCaseData
): Promise<MissingInfoItem[]> {
  const provider = getLLMProvider()

  if (!provider) {
    // Fallback to deterministic check
    return generateDeterministicChecklist(caseData)
  }

  try {
    const output = await provider.generate(
      'You are a data quality assistant. Analyse case data and return ONLY a JSON array of missing fields. No other text.',
      buildMissingInfoPrompt(caseData)
    )

    // Parse JSON from response
    const jsonMatch = output.match(/\[[\s\S]*\]/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as MissingInfoItem[]
    }

    // If parsing fails, use deterministic fallback
    return generateDeterministicChecklist(caseData)
  } catch (error) {
    console.error('Missing info checklist generation failed:', error)
    return generateDeterministicChecklist(caseData)
  }
}

// ============================================================================
// Deterministic Fallbacks
// ============================================================================

function generateDeterministicOutputs(caseData: ExportCaseData): DraftOutputs {
  const strategies = caseData.plan?.actions.map(a => a.strategyName).join(', ') || 'the planned strategies'
  const hypotheses = caseData.hypotheses.map(h => h.hypothesisLabel).join(', ') || 'the identified areas'

  const teacherText = `${caseData.pupilInitials} is a ${caseData.yearGroup} pupil who benefits from consistent, structured support. Based on consultation, ${caseData.pupilInitials} may be experiencing difficulties related to ${hypotheses}.

The key strategies to implement are: ${strategies}. These should be delivered as specified in the plan, with regular tracking of progress.

${caseData.consultation?.strengths ? `Remember that ${caseData.pupilInitials}'s strengths include: ${caseData.consultation.strengths}. Build on these in your interactions.` : 'Build on the pupil\'s identified strengths in your interactions.'}`

  const parentText = `Thank you for working with us to support ${caseData.pupilInitials}. Following our discussions, we have put together a plan to help at school.

We will be using ${strategies} to support ${caseData.pupilInitials} with their learning. These approaches have been chosen because they work well for pupils showing similar patterns.

${caseData.consultation?.twoWeekGoal ? `Our initial goal is: ${caseData.consultation.twoWeekGoal}.` : 'We will review progress in the coming weeks.'} Please do let us know if you notice any changes at home, and we will keep you updated on how things are going at school.`

  const epText = `This referral concerns ${caseData.pupilInitials}, a ${caseData.yearGroup} pupil at ${caseData.school.name}. The school has identified difficulties in the area of ${caseData.pathwayLabel}.

Working hypotheses suggest the difficulties may be related to: ${hypotheses}. ${caseData.consultation?.whatTriedAlready ? `Previous interventions have included: ${caseData.consultation.whatTriedAlready}.` : ''}

The current intervention plan includes: ${strategies}. ${caseData.measureSummary?.totalEntries ? `Progress monitoring has recorded ${caseData.measureSummary.totalEntries} data points${caseData.measureSummary.overallFidelity !== null ? ` with ${caseData.measureSummary.overallFidelity.toFixed(0)}% fidelity` : ''}.` : 'Progress monitoring is in place.'}`

  return { teacherText, parentText, epText }
}

function generateDeterministicChecklist(caseData: ExportCaseData): MissingInfoItem[] {
  const missing: MissingInfoItem[] = []

  // Required fields
  if (!caseData.consultation?.presentingConcern) {
    missing.push({
      field: 'consultation.presentingConcern',
      label: 'Presenting concern description',
      importance: 'required',
    })
  }

  if (!caseData.consultation?.strengths) {
    missing.push({
      field: 'consultation.strengths',
      label: "Pupil's identified strengths",
      importance: 'required',
    })
  }

  if (!caseData.hypotheses.length) {
    missing.push({
      field: 'hypotheses',
      label: 'Working hypotheses with rationale',
      importance: 'required',
    })
  }

  if (!caseData.plan?.actions.length) {
    missing.push({
      field: 'plan.actions',
      label: 'Intervention strategies',
      importance: 'required',
    })
  }

  // Recommended fields
  if (!caseData.consultation?.twoWeekGoal) {
    missing.push({
      field: 'consultation.twoWeekGoal',
      label: 'Two-week goal',
      importance: 'recommended',
    })
  }

  if (!caseData.consultation?.contextTriggers?.length) {
    missing.push({
      field: 'consultation.contextTriggers',
      label: 'Context and triggers',
      importance: 'recommended',
    })
  }

  if (!caseData.consultation?.earlySigns) {
    missing.push({
      field: 'consultation.earlySigns',
      label: 'Early signs of difficulty',
      importance: 'recommended',
    })
  }

  if (!caseData.consultation?.whatHelps) {
    missing.push({
      field: 'consultation.whatHelps',
      label: 'What helps the pupil',
      importance: 'recommended',
    })
  }

  if (!caseData.plan?.measures.length) {
    missing.push({
      field: 'plan.measures',
      label: 'Progress measures',
      importance: 'recommended',
    })
  }

  // Optional fields
  if (!caseData.keyAdults) {
    missing.push({
      field: 'keyAdults',
      label: 'Key adults involved',
      importance: 'optional',
    })
  }

  if (!caseData.consultation?.whatTriedAlready) {
    missing.push({
      field: 'consultation.whatTriedAlready',
      label: 'What has been tried already',
      importance: 'optional',
    })
  }

  if (!caseData.plan?.reviewDate) {
    missing.push({
      field: 'plan.reviewDate',
      label: 'Review date',
      importance: 'optional',
    })
  }

  return missing
}

// ============================================================================
// Exports for testing
// ============================================================================

export const _testing = {
  DIAGNOSIS_PATTERNS,
  ACCEPTABLE_PATTERNS,
  BASE_SYSTEM_PROMPT,
  REINFORCED_SYSTEM_PROMPT,
  buildTeacherPrompt,
  buildParentPrompt,
  buildEPPrompt,
  generateDeterministicOutputs,
  generateDeterministicChecklist,
}
