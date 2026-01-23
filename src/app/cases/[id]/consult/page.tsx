'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, Textarea } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import {
  buildQuestionQueue,
  initializeWizardState,
  getNextQuestion,
  getProgress,
  getSectionForQuestion,
  getQuestionExplainer,
  updateConfidenceFromResponse,
  getTopHypotheses,
  type Question,
  type WizardState,
  type IntakeData
} from '@/lib/wizard'

interface QuestionsData {
  pathway: string
  title: string
  sections: Array<{
    id: string
    title: string
    description?: string
    questions: Question[]
    sourcePathway?: string
  }>
}

interface CaseData {
  pathway?: string // Optional now - system is hypothesis-driven
  intake?: IntakeData
  safetyTriage?: { outcome: string } | null
  consultation?: {
    id: string
    pathwaySpecific: Record<string, string | string[]>
  } | null
}

export default function ConsultPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [questionsData, setQuestionsData] = useState<QuestionsData | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [wizardState, setWizardState] = useState<WizardState | null>(null)
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null)
  const [currentResponse, setCurrentResponse] = useState<string | string[]>('')
  const [error, setError] = useState('')

  // Load data on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const caseRes = await fetch(`/api/cases/${caseId}`)
        const caseJson = await caseRes.json()
        setCaseData(caseJson)

        // Fetch all questions (hypothesis-driven, not pathway-filtered)
        const questionsRes = await fetch(`/api/questions/all`)
        const questionsJson = await questionsRes.json()
        setQuestionsData(questionsJson)

        // Build question queue (possibly reordered based on intake)
        const queue = buildQuestionQueue(questionsJson, caseJson.intake)
        setQuestions(queue)

        // Initialize wizard state
        const state = initializeWizardState(caseJson.intake)

        // Load existing responses if any
        if (caseJson.consultation?.pathwaySpecific) {
          state.answers = { ...caseJson.consultation.pathwaySpecific }
          // Mark visited questions
          for (const qId of Object.keys(state.answers)) {
            state.visitedQuestions.add(qId)
          }
        }

        setWizardState(state)

        // Find first unanswered question
        const next = getNextQuestion(state, queue, caseJson.intake)
        if (next) {
          setCurrentQuestion(next.question)
          state.currentQuestionIndex = next.index
          // Pre-fill response if exists
          if (state.answers[next.question.id]) {
            setCurrentResponse(state.answers[next.question.id])
          }
        }
      } catch (error) {
        console.error('Failed to load:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [caseId])

  // Navigate to next question
  const goToNextQuestion = useCallback(() => {
    if (!wizardState || !questions.length || !questionsData) return

    const nextIdx = wizardState.currentQuestionIndex + 1
    wizardState.currentQuestionIndex = nextIdx

    const next = getNextQuestion(
      { ...wizardState, currentQuestionIndex: nextIdx },
      questions,
      caseData?.intake
    )

    if (next) {
      setCurrentQuestion(next.question)
      wizardState.currentQuestionIndex = next.index
      setCurrentResponse(wizardState.answers[next.question.id] || '')
    } else {
      // No more questions - done!
      setCurrentQuestion(null)
    }

    setWizardState({ ...wizardState })
  }, [wizardState, questions, caseData?.intake, questionsData])

  // Navigate to previous question
  const goToPrevQuestion = useCallback(() => {
    if (!wizardState || wizardState.currentQuestionIndex === 0) return

    const prevIdx = wizardState.currentQuestionIndex - 1
    const prevQuestion = questions[prevIdx]

    if (prevQuestion) {
      setCurrentQuestion(prevQuestion)
      wizardState.currentQuestionIndex = prevIdx
      setCurrentResponse(wizardState.answers[prevQuestion.id] || '')
      setWizardState({ ...wizardState })
    }
  }, [wizardState, questions])

  // Handle response change
  const handleResponseChange = (value: string | string[]) => {
    setCurrentResponse(value)
    setError('')
  }

  // Handle multiselect toggle
  const handleMultiselectToggle = (optionId: string, checked: boolean) => {
    const current = Array.isArray(currentResponse) ? currentResponse : []
    if (checked) {
      setCurrentResponse([...current, optionId])
    } else {
      setCurrentResponse(current.filter(id => id !== optionId))
    }
    setError('')
  }

  // Save current answer and continue
  const handleNext = async () => {
    if (!currentQuestion || !wizardState || !questionsData) return

    // Validate if required
    if (currentQuestion.required) {
      const isEmpty = !currentResponse ||
        (Array.isArray(currentResponse) && currentResponse.length === 0)
      if (isEmpty) {
        setError('This question requires an answer')
        return
      }
    }

    // Save to state
    wizardState.answers[currentQuestion.id] = currentResponse
    wizardState.visitedQuestions.add(currentQuestion.id)

    // Update hypothesis confidence
    wizardState.hypothesisConfidence = updateConfidenceFromResponse(
      currentQuestion.id,
      currentResponse,
      wizardState.hypothesisConfidence,
      questionsData
    )

    setWizardState({ ...wizardState })

    // Auto-save to server periodically
    await saveProgress(wizardState.answers)

    // Move to next
    goToNextQuestion()
  }

  // Skip optional question
  const handleSkip = () => {
    if (!currentQuestion || currentQuestion.required || !wizardState) return

    wizardState.skippedQuestions.add(currentQuestion.id)
    setWizardState({ ...wizardState })
    goToNextQuestion()
  }

  // Save progress to server
  const saveProgress = async (answers: Record<string, string | string[]>) => {
    try {
      const method = caseData?.consultation ? 'PATCH' : 'POST'
      await fetch(`/api/cases/${caseId}/consultation`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathwaySpecific: answers }),
      })
    } catch (error) {
      console.error('Auto-save failed:', error)
    }
  }

  // Final save and continue to hypotheses
  const handleComplete = async () => {
    if (!wizardState) return

    setSaving(true)
    try {
      const method = caseData?.consultation ? 'PATCH' : 'POST'
      const res = await fetch(`/api/cases/${caseId}/consultation`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathwaySpecific: wizardState.answers }),
      })

      if (!res.ok) throw new Error('Failed to save consultation')

      router.push(`/cases/${caseId}/hypotheses`)
    } catch (error) {
      console.error(error)
      setError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // Loading state
  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading questions...</div>
  }

  // Check progression - need triage first
  if (!caseData?.safetyTriage) {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="incomplete"
        step="Consultation"
        requiredStep="Triage"
      />
    )
  }

  // Check if escalated
  if (caseData.safetyTriage.outcome === 'STOP_ESCALATE') {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="escalated"
        step="Consultation"
      />
    )
  }

  if (!questionsData || !wizardState) {
    return <div className="text-center py-12 text-red-500">Failed to load questions</div>
  }

  const progress = getProgress(wizardState, questions, caseData?.intake)
  const section = currentQuestion ? getSectionForQuestion(currentQuestion.id, questionsData) : null
  const topHypotheses = getTopHypotheses(wizardState, 3)

  // Completion screen
  if (!currentQuestion) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Consultation Complete</h2>
                <p className="text-gray-600">You've answered all the relevant questions.</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Summary stats */}
            <div className="grid grid-cols-3 gap-4 p-4 bg-gray-50 rounded-lg">
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-900">{progress.current}</div>
                <div className="text-sm text-gray-500">Questions Answered</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-900">{wizardState.skippedQuestions.size}</div>
                <div className="text-sm text-gray-500">Skipped</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">100%</div>
                <div className="text-sm text-gray-500">Complete</div>
              </div>
            </div>

            {/* Top hypotheses preview */}
            {topHypotheses.some(h => h.confidence > 20) && (
              <div>
                <h3 className="font-medium text-gray-900 mb-3">Emerging Patterns</h3>
                <div className="space-y-2">
                  {topHypotheses.filter(h => h.confidence > 20).map(h => (
                    <div key={h.id} className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                      <span className="text-sm text-blue-900">{h.label}</span>
                      <span className="text-sm font-medium text-blue-700">{h.confidence}%</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  These are preliminary patterns - you'll confirm them in the next step.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button onClick={handleComplete} disabled={saving}>
            {saving ? 'Saving...' : 'Continue to Hypotheses'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Progress bar */}
      <div className="bg-white border rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">
            {section?.title || 'Consultation'}
          </span>
          <span className="text-sm text-gray-500">
            {progress.current + 1} of ~{progress.total} questions
          </span>
        </div>
        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 rounded-full transition-all duration-300"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>

      {/* Current question */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            {currentQuestion.prompt}
            {currentQuestion.required && <span className="text-red-500 ml-1">*</span>}
          </h2>
          {currentQuestion.helpText && (
            <p className="text-sm text-gray-600 mt-1">{currentQuestion.helpText}</p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Why we're asking */}
          <div className="text-xs text-gray-500 flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {getQuestionExplainer(currentQuestion)}
          </div>

          {/* Response input */}
          {currentQuestion.type === 'textarea' && (
            <Textarea
              id={currentQuestion.id}
              value={currentResponse as string}
              onChange={(e) => handleResponseChange(e.target.value)}
              placeholder={currentQuestion.placeholder || 'Type your response...'}
              rows={4}
              className={error ? 'border-red-300' : ''}
            />
          )}

          {currentQuestion.type === 'radio' && currentQuestion.options && (
            <div className="space-y-2">
              {currentQuestion.options.map((option) => (
                <label
                  key={option.id}
                  className={`
                    flex items-center gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors
                    ${currentResponse === option.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'}
                  `}
                >
                  <input
                    type="radio"
                    name={currentQuestion.id}
                    value={option.id}
                    checked={currentResponse === option.id}
                    onChange={() => handleResponseChange(option.id)}
                    className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-gray-900">{option.label}</span>
                </label>
              ))}
            </div>
          )}

          {currentQuestion.type === 'multiselect' && currentQuestion.options && (
            <div className="space-y-2">
              {currentQuestion.options.map((option) => {
                const checked = Array.isArray(currentResponse) && currentResponse.includes(option.id)
                return (
                  <label
                    key={option.id}
                    className={`
                      flex items-center gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors
                      ${checked
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'}
                    `}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => handleMultiselectToggle(option.id, e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-gray-900">{option.label}</span>
                  </label>
                )
              })}
            </div>
          )}

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="secondary"
          onClick={goToPrevQuestion}
          disabled={wizardState.currentQuestionIndex === 0}
        >
          Previous
        </Button>

        <div className="flex gap-3">
          {!currentQuestion.required && (
            <Button variant="secondary" onClick={handleSkip}>
              Skip
            </Button>
          )}
          <Button onClick={handleNext}>
            {progress.remaining <= 1 ? 'Finish' : 'Next'}
          </Button>
        </div>
      </div>

      {/* Real-time hypothesis confidence (collapsible) */}
      {topHypotheses.some(h => h.confidence > 15) && (
        <details className="bg-gray-50 rounded-lg p-4">
          <summary className="text-sm font-medium text-gray-700 cursor-pointer">
            Emerging patterns (live)
          </summary>
          <div className="mt-3 space-y-2">
            {topHypotheses.filter(h => h.confidence > 15).map(h => (
              <div key={h.id} className="flex items-center gap-3">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-700 truncate">{h.label}</span>
                    <span className="text-gray-500 ml-2">{h.confidence}%</span>
                  </div>
                  <div className="h-1.5 bg-gray-200 rounded-full mt-1">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{ width: `${h.confidence}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
