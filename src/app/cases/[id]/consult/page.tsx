'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, Textarea } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import { HYPOTHESES } from '@/lib/constants'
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

type ConsultMode = 'choose' | 'paste' | 'paste-results' | 'questions'

interface DocumentExtraction {
  strengths: string | null
  concerns: string | null
  whatHelps: string | null
  strategiesTried: string | null
  triggers: string | null
  whenOk: string | null
}

interface InterpretationResult {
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
    importedFrom?: 'paste' | 'questions' | null
  } | null
}

export default function ConsultPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  // Mode state - choose between paste or questions
  const [mode, setMode] = useState<ConsultMode>('choose')

  // Paste mode state
  const [pasteText, setPasteText] = useState('')
  const [interpreting, setInterpreting] = useState(false)
  const [interpretResult, setInterpretResult] = useState<InterpretationResult | null>(null)
  const [editingExtraction, setEditingExtraction] = useState(false)
  const [editedExtraction, setEditedExtraction] = useState<DocumentExtraction | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [questionsData, setQuestionsData] = useState<QuestionsData | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [wizardState, setWizardState] = useState<WizardState | null>(null)
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null)
  const [currentResponse, setCurrentResponse] = useState<string | string[]>('')
  const [error, setError] = useState('')

  // Handle document interpretation
  const handleInterpret = async () => {
    if (!pasteText.trim() || pasteText.trim().length < 50) {
      setError('Please paste more text (at least 50 characters)')
      return
    }

    setInterpreting(true)
    setError('')

    try {
      const res = await fetch(`/api/cases/${caseId}/interpret`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pasteText }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to interpret document')
      }

      const result = await res.json()
      setInterpretResult(result)
      setEditedExtraction(result.extraction)
      setMode('paste-results')
    } catch (err) {
      console.error('Interpretation failed:', err)
      setError(err instanceof Error ? err.message : 'Failed to interpret document')
    } finally {
      setInterpreting(false)
    }
  }

  // Save paste results and continue to hypotheses
  const handlePasteContinue = async () => {
    if (!interpretResult || !editedExtraction) return

    setSaving(true)
    try {
      // Build pathwaySpecific from extraction
      const pathwaySpecific: Record<string, string | string[]> = {}
      if (editedExtraction.strengths) pathwaySpecific.strengths = editedExtraction.strengths
      if (editedExtraction.concerns) pathwaySpecific.presentingConcern = editedExtraction.concerns
      if (editedExtraction.whatHelps) pathwaySpecific.whatHelps = editedExtraction.whatHelps
      if (editedExtraction.strategiesTried) pathwaySpecific.whatTriedAlready = editedExtraction.strategiesTried
      if (editedExtraction.triggers) pathwaySpecific.contextTriggers = editedExtraction.triggers
      if (editedExtraction.whenOk) pathwaySpecific.whenOk = editedExtraction.whenOk

      const method = caseData?.consultation ? 'PATCH' : 'POST'
      const res = await fetch(`/api/cases/${caseId}/consultation`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pathwaySpecific,
          importedFrom: 'paste',
          // Note: Raw text is NOT sent to server (GDPR compliance)
          // Only the extracted/anonymised summaries are stored
        }),
      })

      if (!res.ok) throw new Error('Failed to save consultation')

      router.push(`/cases/${caseId}/hypotheses`)
    } catch (err) {
      console.error(err)
      setError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // Switch to questions mode with extracted data pre-filled
  const handleAnswerMoreQuestions = () => {
    if (interpretResult && editedExtraction && wizardState) {
      // Pre-fill wizard answers from extraction
      if (editedExtraction.strengths) wizardState.answers.strengths = editedExtraction.strengths
      if (editedExtraction.concerns) wizardState.answers.presentingConcern = editedExtraction.concerns
      if (editedExtraction.whatHelps) wizardState.answers.whatHelps = editedExtraction.whatHelps
      if (editedExtraction.strategiesTried) wizardState.answers.whatTriedAlready = editedExtraction.strategiesTried

      // Update hypothesis confidence from interpretation
      for (const [hypId, score] of Object.entries(interpretResult.hypothesisScores)) {
        wizardState.hypothesisConfidence[hypId] = Math.max(
          wizardState.hypothesisConfidence[hypId] || 0,
          score * 0.5 // Weight interpretation at 50%
        )
      }

      setWizardState({ ...wizardState })
    }
    setMode('questions')
  }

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
          // If already has consultation data, go straight to questions
          setMode('questions')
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

  // Choice screen - paste or answer questions
  if (mode === 'choose') {
    return (
      <div className="space-y-6">
        <div className="text-center mb-8">
          <h2 className="text-xl font-semibold text-gray-900">How would you like to provide information?</h2>
          <p className="text-gray-600 mt-2">Choose the option that works best for you</p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Paste Documentation Option */}
          <Card
            className="cursor-pointer hover:border-blue-300 hover:shadow-md transition-all"
            onClick={() => setMode('paste')}
          >
            <CardContent className="p-8 text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Paste Existing Documentation</h3>
              <p className="text-sm text-gray-600 mb-4">
                Have an IEP, EHCP, SEN report, or meeting notes? Paste them and we&apos;ll extract the key information.
              </p>
              <span className="inline-flex items-center text-sm text-blue-600 font-medium">
                Quick &amp; Easy
                <svg className="w-4 h-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </span>
            </CardContent>
          </Card>

          {/* Answer Questions Option */}
          <Card
            className="cursor-pointer hover:border-blue-300 hover:shadow-md transition-all"
            onClick={() => setMode('questions')}
          >
            <CardContent className="p-8 text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Answer Questions</h3>
              <p className="text-sm text-gray-600 mb-4">
                Work through guided questions step by step. We&apos;ll skip questions that aren&apos;t relevant.
              </p>
              <span className="inline-flex items-center text-sm text-green-600 font-medium">
                More Thorough
                <svg className="w-4 h-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </span>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // Paste mode - text input
  if (mode === 'paste') {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4 mb-4">
          <Button variant="secondary" onClick={() => setMode('choose')}>
            Back
          </Button>
          <h2 className="text-xl font-semibold text-gray-900">Paste Your Documentation</h2>
        </div>

        {/* PII Warning */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex gap-3">
            <svg className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <h4 className="text-sm font-medium text-amber-800">Data Protection Notice</h4>
              <p className="text-sm text-amber-700 mt-1">
                The text you paste will be processed to extract relevant information but <strong>will not be stored</strong>.
                Only the extracted summaries are saved. For best practice, consider removing or replacing any names,
                addresses, dates of birth, or other identifying details before pasting.
              </p>
            </div>
          </div>
        </div>

        <Card>
          <CardContent className="p-6 space-y-4">
            <p className="text-gray-600">
              Paste text from any existing documentation - IEP, EHCP, SEN Support Plan, meeting notes,
              teacher observations, or previous reports. We&apos;ll extract the key information.
            </p>

            <Textarea
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value)
                setError('')
              }}
              placeholder="Paste your documentation here...

For example:
- IEP or SEN Support Plan text
- EHCP sections
- Meeting notes
- Teacher observations
- Previous assessment summaries"
              rows={12}
              className={error ? 'border-red-300' : ''}
            />

            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">
                {pasteText.length} characters {pasteText.length < 50 && '(minimum 50)'}
              </span>
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button
            onClick={handleInterpret}
            disabled={interpreting || pasteText.trim().length < 50}
          >
            {interpreting ? 'Analysing...' : 'Analyse Documentation'}
          </Button>
        </div>
      </div>
    )
  }

  // Paste results mode - show what was extracted
  if (mode === 'paste-results' && interpretResult && editedExtraction) {
    const confidenceColors = {
      high: 'bg-green-100 text-green-800',
      medium: 'bg-yellow-100 text-yellow-800',
      low: 'bg-red-100 text-red-800',
    }

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4 mb-4">
          <Button variant="secondary" onClick={() => setMode('paste')}>
            Back
          </Button>
          <div>
            <h2 className="text-xl font-semibold text-gray-900">What We Found</h2>
            <span className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-medium ${confidenceColors[interpretResult.confidence]}`}>
              {interpretResult.confidence === 'high' ? 'High confidence' :
               interpretResult.confidence === 'medium' ? 'Medium confidence' : 'Low confidence - consider answering questions'}
            </span>
          </div>
        </div>

        {/* Extracted Information */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900">Extracted Information</h3>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditingExtraction(!editingExtraction)}
              >
                {editingExtraction ? 'Done Editing' : 'Edit'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              { key: 'strengths', label: 'Strengths' },
              { key: 'concerns', label: 'Concerns / Difficulties' },
              { key: 'whatHelps', label: 'What Helps' },
              { key: 'strategiesTried', label: 'Strategies Already Tried' },
              { key: 'triggers', label: 'Triggers / Difficult Times' },
              { key: 'whenOk', label: 'When Things Go Well' },
            ].map(({ key, label }) => (
              <div key={key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                {editingExtraction ? (
                  <Textarea
                    value={editedExtraction[key as keyof DocumentExtraction] || ''}
                    onChange={(e) => setEditedExtraction({
                      ...editedExtraction,
                      [key]: e.target.value || null
                    })}
                    rows={2}
                    placeholder={`No ${label.toLowerCase()} found - add manually if known`}
                  />
                ) : (
                  <div className={`p-3 rounded-lg ${
                    editedExtraction[key as keyof DocumentExtraction]
                      ? 'bg-gray-50 text-gray-900'
                      : 'bg-gray-100 text-gray-400 italic'
                  }`}>
                    {editedExtraction[key as keyof DocumentExtraction] || 'Not found in document'}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Suggested Focus Areas */}
        {interpretResult.topHypotheses.length > 0 && (
          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">Suggested Focus Areas</h3>
            </CardHeader>
            <CardContent className="space-y-3">
              {interpretResult.topHypotheses.map((h) => (
                <div key={h.id} className="p-3 bg-blue-50 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-blue-900">{h.label}</span>
                    <span className="text-sm text-blue-700">{h.confidence}% relevance</span>
                  </div>
                  <div className="h-2 bg-blue-200 rounded-full">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${h.confidence}%` }}
                    />
                  </div>
                  {h.evidence.length > 0 && (
                    <p className="text-xs text-blue-600 mt-2">
                      Evidence: {h.evidence.slice(0, 3).join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {error && (
          <p className="text-sm text-red-600 text-center">{error}</p>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-end">
          <Button variant="secondary" onClick={handleAnswerMoreQuestions}>
            Answer More Questions
          </Button>
          <Button onClick={handlePasteContinue} disabled={saving}>
            {saving ? 'Saving...' : 'Continue to Focus Areas'}
          </Button>
        </div>
      </div>
    )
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
