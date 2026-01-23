/**
 * Inference engine for computing pathway suggestions and hypothesis confidence
 * from observed symptoms.
 */

import symptoms from '@/../data/symptoms.json'
import { HYPOTHESES, PATHWAYS } from './constants'

// Types
export interface SymptomCategory {
  id: string
  label: string
  symptoms: Symptom[]
}

export interface Symptom {
  id: string
  label: string
  weights: Record<string, number>
  pathwayBoost: Record<string, number>
}

export interface InferenceResult {
  suggestedPathway: string
  pathwayConfidence: number // 0-100
  pathwayScores: Record<string, number> // raw scores
  hypothesisScores: Record<string, number> // 0-100 each
  topHypotheses: Array<{
    id: string
    label: string
    confidence: number
    evidence: string[] // symptom labels that contributed
  }>
  freeTextInsights?: string[]
}

// Get all symptoms as a flat list
export function getAllSymptoms(): Symptom[] {
  return (symptoms.categories as SymptomCategory[]).flatMap(cat => cat.symptoms)
}

// Get symptoms organized by category
export function getSymptomsByCategory(): SymptomCategory[] {
  return symptoms.categories as SymptomCategory[]
}

// Get a symptom by ID
export function getSymptomById(id: string): Symptom | undefined {
  return getAllSymptoms().find(s => s.id === id)
}

/**
 * Score hypotheses based on selected symptoms
 * Returns raw scores (not normalized)
 */
function scoreHypothesesRaw(selectedSymptomIds: string[]): Record<string, number> {
  const scores: Record<string, number> = {}

  // Initialize all hypotheses to 0
  for (const h of HYPOTHESES) {
    scores[h.id] = 0
  }

  // Sum weights from selected symptoms
  for (const symptomId of selectedSymptomIds) {
    const symptom = getSymptomById(symptomId)
    if (!symptom) continue

    for (const [hypothesisId, weight] of Object.entries(symptom.weights)) {
      scores[hypothesisId] = (scores[hypothesisId] || 0) + weight
    }
  }

  return scores
}

/**
 * Normalize hypothesis scores to 0-100 scale
 * Based on theoretical maximum if all relevant symptoms were selected
 */
function normalizeHypothesisScores(
  rawScores: Record<string, number>,
  selectedCount: number
): Record<string, number> {
  const normalized: Record<string, number> = {}

  // Calculate max possible score for each hypothesis
  const allSymptoms = getAllSymptoms()
  const maxScores: Record<string, number> = {}

  for (const h of HYPOTHESES) {
    // Get top N weights for this hypothesis (where N = selectedCount)
    const weights = allSymptoms
      .map(s => s.weights[h.id] || 0)
      .sort((a, b) => b - a)
      .slice(0, Math.max(selectedCount, 5)) // at least 5 for reasonable normalization

    maxScores[h.id] = weights.reduce((sum, w) => sum + w, 0)
  }

  // Normalize
  for (const [hypothesisId, rawScore] of Object.entries(rawScores)) {
    const maxScore = maxScores[hypothesisId] || 1
    // Scale to 0-100, cap at 100
    normalized[hypothesisId] = Math.min(100, Math.round((rawScore / maxScore) * 100))
  }

  return normalized
}

/**
 * Score pathways based on selected symptoms
 */
function scorePathways(selectedSymptomIds: string[]): Record<string, number> {
  const scores: Record<string, number> = {}

  // Initialize all pathways to 0
  for (const p of PATHWAYS) {
    scores[p.id] = 0
  }

  // Sum pathway boosts from selected symptoms
  for (const symptomId of selectedSymptomIds) {
    const symptom = getSymptomById(symptomId)
    if (!symptom) continue

    for (const [pathwayId, boost] of Object.entries(symptom.pathwayBoost)) {
      scores[pathwayId] = (scores[pathwayId] || 0) + boost
    }
  }

  return scores
}

/**
 * Generate evidence summary - which symptoms support each hypothesis
 */
function generateEvidence(
  hypothesisId: string,
  selectedSymptomIds: string[]
): string[] {
  const evidence: string[] = []

  for (const symptomId of selectedSymptomIds) {
    const symptom = getSymptomById(symptomId)
    if (!symptom) continue

    const weight = symptom.weights[hypothesisId]
    if (weight && weight >= 0.4) { // Only include strong links
      evidence.push(symptom.label)
    }
  }

  return evidence
}

/**
 * Main inference function - compute pathway and hypothesis suggestions
 * from selected symptoms
 */
export function computeInference(selectedSymptomIds: string[]): InferenceResult {
  if (selectedSymptomIds.length === 0) {
    // Return empty result
    return {
      suggestedPathway: PATHWAYS[0].id,
      pathwayConfidence: 0,
      pathwayScores: Object.fromEntries(PATHWAYS.map(p => [p.id, 0])),
      hypothesisScores: Object.fromEntries(HYPOTHESES.map(h => [h.id, 0])),
      topHypotheses: []
    }
  }

  // Score hypotheses
  const rawHypothesisScores = scoreHypothesesRaw(selectedSymptomIds)
  const hypothesisScores = normalizeHypothesisScores(
    rawHypothesisScores,
    selectedSymptomIds.length
  )

  // Score pathways
  const pathwayScores = scorePathways(selectedSymptomIds)

  // Find suggested pathway
  let suggestedPathway: string = PATHWAYS[0].id
  let maxPathwayScore = 0
  let secondHighestScore = 0

  for (const [pathwayId, score] of Object.entries(pathwayScores)) {
    if (score > maxPathwayScore) {
      secondHighestScore = maxPathwayScore
      maxPathwayScore = score
      suggestedPathway = pathwayId
    } else if (score > secondHighestScore) {
      secondHighestScore = score
    }
  }

  // Calculate pathway confidence (how much clearer is the top vs second)
  const pathwayConfidence = maxPathwayScore > 0
    ? Math.min(100, Math.round(((maxPathwayScore - secondHighestScore) / maxPathwayScore) * 100 + 30))
    : 0

  // Get top hypotheses with evidence
  const topHypotheses = HYPOTHESES
    .map(h => ({
      id: h.id,
      label: h.label,
      confidence: hypothesisScores[h.id] || 0,
      evidence: generateEvidence(h.id, selectedSymptomIds)
    }))
    .filter(h => h.confidence > 20) // Only include hypotheses with some support
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 4) // Top 4

  return {
    suggestedPathway,
    pathwayConfidence,
    pathwayScores,
    hypothesisScores,
    topHypotheses
  }
}

/**
 * Interpret free text using LLM (optional enhancement)
 * Falls back gracefully if no API key
 */
export async function interpretFreeText(
  text: string,
  currentResult: InferenceResult
): Promise<InferenceResult> {
  // Check if we have an API key
  if (!process.env.ANTHROPIC_API_KEY) {
    return currentResult
  }

  try {
    // Dynamic import to avoid issues if module not present
    const { getLLMProvider } = await import('@/server/llm')

    const provider = getLLMProvider()
    if (!provider) {
      return currentResult
    }

    const systemPrompt = `You are an educational psychologist assistant. You help identify patterns in pupil behavior descriptions.
IMPORTANT: Never diagnose. Only describe observable patterns. Be conservative with adjustments.
Return ONLY valid JSON, no other text.`

    const userPrompt = `A teacher has described a pupil's presentation:

"${text}"

Based on this description, identify any observable behaviors that match common patterns. Return a JSON object with:
{
  "insights": ["brief insight 1", "brief insight 2"],
  "suggestedBoosts": {
    "hypothesisId": adjustmentValue (-10 to +10)
  }
}

Hypothesis IDs: ${HYPOTHESES.map(h => h.id).join(', ')}

Focus only on what's directly observable. Don't diagnose. Be conservative with adjustments.`

    const response = await provider.generate(systemPrompt, userPrompt)

    // Try to parse JSON from response
    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])

      // Apply insights
      const result = { ...currentResult }
      if (parsed.insights) {
        result.freeTextInsights = parsed.insights
      }

      // Apply hypothesis boosts
      if (parsed.suggestedBoosts) {
        for (const [hypothesisId, boost] of Object.entries(parsed.suggestedBoosts)) {
          if (result.hypothesisScores[hypothesisId] !== undefined) {
            result.hypothesisScores[hypothesisId] = Math.max(0, Math.min(100,
              result.hypothesisScores[hypothesisId] + (boost as number)
            ))
          }
        }

        // Re-sort top hypotheses
        result.topHypotheses = HYPOTHESES
          .map(h => ({
            id: h.id,
            label: h.label,
            confidence: result.hypothesisScores[h.id] || 0,
            evidence: result.topHypotheses.find(t => t.id === h.id)?.evidence || []
          }))
          .filter(h => h.confidence > 20)
          .sort((a, b) => b.confidence - a.confidence)
          .slice(0, 4)
      }

      return result
    }
  } catch (error) {
    console.error('Free text interpretation failed:', error)
  }

  return currentResult
}

/**
 * Get strategy recommendations based on top hypotheses
 * Returns strategy IDs that match the hypotheses
 */
export async function getStrategyRecommendations(
  topHypotheses: Array<{ id: string; confidence: number }>
): Promise<string[]> {
  // Load strategies
  const { default: strategies } = await import('@/../data/strategies.json')

  const recommendedIds: string[] = []
  const seen = new Set<string>()

  // For each hypothesis (weighted by confidence), find matching strategies
  for (const hypothesis of topHypotheses) {
    const matchingStrategies = (strategies.strategies as Array<{ id: string; hypotheses: string[] }>)
      .filter(s => s.hypotheses.includes(hypothesis.id))
      .slice(0, 3) // Top 3 per hypothesis

    for (const strategy of matchingStrategies) {
      if (!seen.has(strategy.id)) {
        seen.add(strategy.id)
        recommendedIds.push(strategy.id)
      }
    }

    if (recommendedIds.length >= 6) break // Cap at 6 recommendations
  }

  return recommendedIds.slice(0, 6)
}
