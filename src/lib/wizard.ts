/**
 * Wizard state machine for guided consultation flow
 *
 * Handles one-question-at-a-time navigation with:
 * - Smart question skipping based on intake and answers
 * - Real-time hypothesis confidence updating
 * - Progress tracking
 */

import { HYPOTHESES } from './constants'

// Types
export interface Question {
  id: string
  prompt: string
  type: 'textarea' | 'radio' | 'multiselect'
  required: boolean
  helpText?: string
  placeholder?: string
  options?: { id: string; label: string }[]
  conditional?: { field: string; value: string | string[] }
  hypothesisRelevance?: string[] // Which hypotheses this question helps distinguish
  skipIfIntake?: string[] // Skip if any of these symptoms were selected in intake
}

export interface Section {
  id: string
  title: string
  description?: string
  questions: Question[]
}

export interface PathwayData {
  pathway: string
  title: string
  sections: Section[]
}

export interface IntakeData {
  symptoms?: string[]
  freeText?: string
  inference?: {
    suggestedPathway: string
    pathwayConfidence: number
    topHypotheses: Array<{ id: string; confidence: number }>
  }
}

export interface WizardState {
  currentQuestionIndex: number
  answers: Record<string, string | string[]>
  skippedQuestions: Set<string>
  hypothesisConfidence: Record<string, number>
  visitedQuestions: Set<string>
}

/**
 * Build a flat list of all questions from pathway data,
 * ordered optimally based on intake inference
 */
export function buildQuestionQueue(
  pathwayData: PathwayData,
  intake?: IntakeData
): Question[] {
  // Flatten all questions
  const allQuestions: Question[] = pathwayData.sections.flatMap(s => s.questions)

  // If we have intake with strong hypothesis signals, prioritize relevant questions
  if (intake?.inference?.topHypotheses?.length) {
    const topHypothesisIds = new Set(
      intake.inference.topHypotheses.slice(0, 3).map(h => h.id)
    )

    // Sort: priority questions first (those relevant to top hypotheses)
    return allQuestions.sort((a, b) => {
      const aRelevant = a.hypothesisRelevance?.some(h => topHypothesisIds.has(h)) ? 1 : 0
      const bRelevant = b.hypothesisRelevance?.some(h => topHypothesisIds.has(h)) ? 1 : 0

      // Required questions first within each group
      if (aRelevant !== bRelevant) return bRelevant - aRelevant
      if (a.required !== b.required) return a.required ? -1 : 1
      return 0
    })
  }

  return allQuestions
}

/**
 * Determine if a question should be skipped based on context
 */
export function shouldSkipQuestion(
  question: Question,
  answers: Record<string, string | string[]>,
  intake?: IntakeData,
  hypothesisConfidence?: Record<string, number>
): boolean {
  // 1. Check conditional visibility (depends on previous answer)
  if (question.conditional) {
    const condValue = answers[question.conditional.field]
    if (Array.isArray(question.conditional.value)) {
      // Skip if answer not in allowed values
      if (!question.conditional.value.includes(condValue as string)) {
        return true
      }
    } else if (condValue !== question.conditional.value) {
      return true
    }
  }

  // 2. Skip if intake already covered this (symptom was selected)
  if (question.skipIfIntake && intake?.symptoms) {
    const hasMatchingSymptom = question.skipIfIntake.some(
      symptomId => intake.symptoms!.includes(symptomId)
    )
    if (hasMatchingSymptom) return true
  }

  // 3. Skip if this question only helps distinguish hypotheses that are already clear
  if (question.hypothesisRelevance && hypothesisConfidence) {
    const relevantHypotheses = question.hypothesisRelevance
    const allClear = relevantHypotheses.every(hId => {
      const conf = hypothesisConfidence[hId] || 0
      // If confidence is very high (>80) or very low (<10), we don't need more info
      return conf > 80 || conf < 10
    })
    // Only skip optional questions this way
    if (allClear && !question.required) return true
  }

  return false
}

/**
 * Update hypothesis confidence based on a question response
 */
export function updateConfidenceFromResponse(
  questionId: string,
  response: string | string[],
  currentConfidence: Record<string, number>,
  pathwayData: PathwayData
): Record<string, number> {
  // Find the question
  let question: Question | undefined
  for (const section of pathwayData.sections) {
    question = section.questions.find(q => q.id === questionId)
    if (question) break
  }

  if (!question?.hypothesisRelevance) return currentConfidence

  const updated = { ...currentConfidence }

  // Apply small adjustments based on response patterns
  // This is a simplified heuristic - could be enhanced with more sophisticated logic

  // For multiselect: more selections often indicates more complex presentation
  if (question.type === 'multiselect' && Array.isArray(response)) {
    const count = response.length
    for (const hId of question.hypothesisRelevance) {
      // More selections = slight increase in confidence for related hypotheses
      const boost = Math.min(5, count * 2)
      updated[hId] = Math.min(100, (updated[hId] || 0) + boost)
    }
  }

  // For specific question patterns, apply targeted adjustments
  // Example: severity questions
  if (questionId.includes('severity') && typeof response === 'string') {
    const severityBoosts: Record<string, number> = {
      'very_high': 10,
      'high': 5,
      'medium': 0,
      'low': -5
    }
    const boost = severityBoosts[response] || 0
    for (const hId of question.hypothesisRelevance) {
      updated[hId] = Math.max(0, Math.min(100, (updated[hId] || 0) + boost))
    }
  }

  // Example: frequency questions
  if (questionId.includes('frequency') && typeof response === 'string') {
    const frequencyBoosts: Record<string, number> = {
      'daily_multiple': 10,
      'daily': 7,
      'several_weekly': 3,
      'weekly': 0,
      'occasional': -3
    }
    const boost = frequencyBoosts[response] || 0
    for (const hId of question.hypothesisRelevance) {
      updated[hId] = Math.max(0, Math.min(100, (updated[hId] || 0) + boost))
    }
  }

  return updated
}

/**
 * Get the next question to show, skipping as needed
 */
export function getNextQuestion(
  state: WizardState,
  questions: Question[],
  intake?: IntakeData
): { question: Question; index: number } | null {
  let idx = state.currentQuestionIndex

  while (idx < questions.length) {
    const question = questions[idx]

    // Check if we should skip this question
    if (shouldSkipQuestion(question, state.answers, intake, state.hypothesisConfidence)) {
      state.skippedQuestions.add(question.id)
      idx++
      continue
    }

    return { question, index: idx }
  }

  return null // No more questions
}

/**
 * Get progress information
 */
export function getProgress(
  state: WizardState,
  questions: Question[],
  intake?: IntakeData
): { current: number; total: number; percent: number; remaining: number } {
  // Count non-skipped questions
  let total = 0
  let answered = 0

  for (const question of questions) {
    if (!shouldSkipQuestion(question, state.answers, intake, state.hypothesisConfidence)) {
      total++
      if (state.answers[question.id] !== undefined) {
        answered++
      }
    }
  }

  return {
    current: answered,
    total,
    percent: total > 0 ? Math.round((answered / total) * 100) : 0,
    remaining: total - answered
  }
}

/**
 * Get the section for a given question
 */
export function getSectionForQuestion(
  questionId: string,
  pathwayData: PathwayData
): Section | null {
  for (const section of pathwayData.sections) {
    if (section.questions.some(q => q.id === questionId)) {
      return section
    }
  }
  return null
}

/**
 * Get explainer text for why we're asking a question
 */
export function getQuestionExplainer(question: Question): string {
  if (question.hypothesisRelevance?.length) {
    const relevantLabels = question.hypothesisRelevance
      .map(hId => HYPOTHESES.find(h => h.id === hId)?.label)
      .filter(Boolean)
      .slice(0, 2)

    if (relevantLabels.length > 0) {
      return `This helps us understand if ${relevantLabels.join(' or ').toLowerCase()} might be a factor.`
    }
  }

  return 'This information helps build a complete picture of what\'s happening.'
}

/**
 * Initialize wizard state from intake data
 */
export function initializeWizardState(intake?: IntakeData): WizardState {
  const hypothesisConfidence: Record<string, number> = {}

  // Initialize from intake inference if available
  if (intake?.inference?.topHypotheses) {
    for (const h of intake.inference.topHypotheses) {
      hypothesisConfidence[h.id] = h.confidence
    }
  }

  // Fill in any missing hypotheses with 0
  for (const h of HYPOTHESES) {
    if (hypothesisConfidence[h.id] === undefined) {
      hypothesisConfidence[h.id] = 0
    }
  }

  return {
    currentQuestionIndex: 0,
    answers: {},
    skippedQuestions: new Set(),
    hypothesisConfidence,
    visitedQuestions: new Set()
  }
}

/**
 * Get top hypotheses from current state
 */
export function getTopHypotheses(
  state: WizardState,
  count: number = 3
): Array<{ id: string; label: string; confidence: number }> {
  return HYPOTHESES
    .map(h => ({
      id: h.id,
      label: h.label,
      confidence: state.hypothesisConfidence[h.id] || 0
    }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, count)
}
