'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, CardFooter, Textarea } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import { HYPOTHESES } from '@/lib/constants'
import { computeInference, type InferenceResult } from '@/lib/inference'

interface SelectedHypothesis {
  hypothesisId: string
  rationale: string
  confidence?: number
  evidence?: string[]
}

interface IntakeData {
  symptoms?: string[]
  inference?: InferenceResult
}

interface CaseData {
  intake?: IntakeData
  safetyTriage?: { outcome: string } | null
  consultation?: { id: string; pathwaySpecific?: Record<string, unknown> } | null
  hypotheses?: { hypothesisId: string; rationale: string }[]
}

export default function HypothesesPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [selected, setSelected] = useState<SelectedHypothesis[]>([])
  const [rankedHypotheses, setRankedHypotheses] = useState<Array<{
    id: string
    label: string
    confidence: number
    evidence: string[]
    recommended: boolean
  }>>([])
  const [error, setError] = useState('')
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    const loadData = async () => {
      try {
        const res = await fetch(`/api/cases/${caseId}`)
        const data = await res.json()
        setCaseData(data)

        // Compute or load inference
        let inference: InferenceResult | null = null

        if (data.intake?.inference) {
          inference = data.intake.inference
        } else if (data.intake?.symptoms?.length) {
          // Recompute inference from symptoms
          inference = computeInference(data.intake.symptoms)
        }

        // Build ranked hypotheses list
        const ranked = HYPOTHESES.map(h => {
          const score = inference?.hypothesisScores?.[h.id] || 0
          const topH = inference?.topHypotheses?.find(t => t.id === h.id)
          return {
            id: h.id,
            label: h.label,
            confidence: score,
            evidence: topH?.evidence || [],
            recommended: score >= 30
          }
        }).sort((a, b) => b.confidence - a.confidence)

        setRankedHypotheses(ranked)

        // Load existing selections or pre-select top 2
        if (data.hypotheses && data.hypotheses.length > 0) {
          setSelected(data.hypotheses.map((h: { hypothesisId: string; rationale: string }) => {
            const ranked_h = ranked.find(r => r.id === h.hypothesisId)
            return {
              hypothesisId: h.hypothesisId,
              rationale: h.rationale,
              confidence: ranked_h?.confidence,
              evidence: ranked_h?.evidence
            }
          }))
        } else {
          // Pre-select top 2 recommended hypotheses
          const preSelected = ranked
            .filter(h => h.recommended)
            .slice(0, 2)
            .map(h => ({
              hypothesisId: h.id,
              rationale: generateRationale(h.evidence),
              confidence: h.confidence,
              evidence: h.evidence
            }))

          if (preSelected.length > 0) {
            setSelected(preSelected)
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

  // Generate rationale from evidence
  const generateRationale = (evidence: string[]): string => {
    if (evidence.length === 0) return ''
    if (evidence.length === 1) return `This seems relevant because: ${evidence[0].toLowerCase()}.`
    return `This seems relevant because: ${evidence.slice(0, -1).map(e => e.toLowerCase()).join(', ')}, and ${evidence[evidence.length - 1].toLowerCase()}.`
  }

  const toggleHypothesis = (hypothesisId: string) => {
    setError('')
    const hypothesis = rankedHypotheses.find(h => h.id === hypothesisId)

    setSelected(prev => {
      const exists = prev.find(h => h.hypothesisId === hypothesisId)
      if (exists) {
        return prev.filter(h => h.hypothesisId !== hypothesisId)
      } else {
        if (prev.length >= 2) {
          setError('We recommend focusing on 2 areas at most. Remove one to add another.')
          return prev
        }
        return [...prev, {
          hypothesisId,
          rationale: hypothesis ? generateRationale(hypothesis.evidence) : '',
          confidence: hypothesis?.confidence,
          evidence: hypothesis?.evidence
        }]
      }
    })
  }

  const updateRationale = (hypothesisId: string, rationale: string) => {
    setSelected(prev => prev.map(h =>
      h.hypothesisId === hypothesisId ? { ...h, rationale } : h
    ))
  }

  const handleSave = async () => {
    if (selected.length === 0) {
      setError('Please select at least one focus area')
      return
    }

    if (selected.some(h => !h.rationale.trim())) {
      setError('Please add a brief note about why each area seems relevant')
      return
    }

    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/hypotheses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hypotheses: selected.map(h => ({
            hypothesisId: h.hypothesisId,
            rationale: h.rationale
          }))
        }),
      })

      if (!res.ok) throw new Error('Failed to save hypotheses')

      router.push(`/cases/${caseId}/plan`)
    } catch (err) {
      console.error(err)
      setError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Analyzing patterns...</div>
  }

  // Check progression - need consultation first
  if (!caseData?.consultation) {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="incomplete"
        step="Hypotheses"
        requiredStep="Consultation"
      />
    )
  }

  // Check if escalated
  if (caseData?.safetyTriage?.outcome === 'STOP_ESCALATE') {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="escalated"
        step="Hypotheses"
      />
    )
  }

  const recommendedHypotheses = rankedHypotheses.filter(h => h.recommended)
  const otherHypotheses = rankedHypotheses.filter(h => !h.recommended)
  const hasRecommendations = recommendedHypotheses.length > 0

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Understanding What Might Help</h2>
        <p className="text-gray-600 mt-1">
          {hasRecommendations
            ? 'Based on what you\'ve shared, these seem like the most relevant areas to focus on. You can adjust if needed.'
            : 'Select up to 2 areas that best describe what this pupil might need support with.'}
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Recommended areas */}
      {hasRecommendations && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h3 className="font-semibold">Suggested Focus Areas</h3>
            </div>
            <p className="text-sm text-gray-500">
              These areas have the strongest connection to what you&apos;ve described.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {recommendedHypotheses.map((hypothesis) => {
              const isSelected = selected.some(h => h.hypothesisId === hypothesis.id)
              return (
                <div
                  key={hypothesis.id}
                  className={`p-4 rounded-lg border-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-green-500 bg-green-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => toggleHypothesis(hypothesis.id)}
                >
                  <div className="flex items-start gap-3">
                    <div className={`
                      mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0
                      ${isSelected ? 'bg-green-600 border-green-600' : 'border-gray-300'}
                    `}>
                      {isSelected && (
                        <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium text-gray-900">{hypothesis.label}</span>
                        <span className={`
                          px-2 py-0.5 rounded text-xs font-medium flex-shrink-0
                          ${hypothesis.confidence >= 60 ? 'bg-green-100 text-green-800' :
                            hypothesis.confidence >= 40 ? 'bg-yellow-100 text-yellow-800' :
                            'bg-gray-100 text-gray-700'}
                        `}>
                          Relevance: {hypothesis.confidence}%
                        </span>
                      </div>
                      {/* Confidence bar */}
                      <div className="h-1.5 bg-gray-200 rounded-full mt-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            hypothesis.confidence >= 60 ? 'bg-green-500' :
                            hypothesis.confidence >= 40 ? 'bg-yellow-500' : 'bg-gray-400'
                          }`}
                          style={{ width: `${hypothesis.confidence}%` }}
                        />
                      </div>
                      {/* Evidence */}
                      {hypothesis.evidence.length > 0 && (
                        <p className="text-xs text-gray-500 mt-2">
                          Based on: {hypothesis.evidence.slice(0, 3).join(', ')}
                          {hypothesis.evidence.length > 3 && ` +${hypothesis.evidence.length - 3} more`}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Other areas (collapsed by default if there are recommendations) */}
      {otherHypotheses.length > 0 && (
        <Card>
          <CardHeader>
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              className="w-full flex items-center justify-between"
            >
              <div>
                <h3 className="font-semibold text-left">Other Areas to Consider</h3>
                <p className="text-sm text-gray-500 text-left">
                  {hasRecommendations
                    ? 'These may also be relevant—have a look if the suggestions above don\'t feel quite right.'
                    : 'Select the areas that best match what you\'ve observed.'}
                </p>
              </div>
              {hasRecommendations && (
                <svg
                  className={`w-5 h-5 text-gray-500 transition-transform ${showAll ? 'rotate-180' : ''}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              )}
            </button>
          </CardHeader>
          {(!hasRecommendations || showAll) && (
            <CardContent className="space-y-3">
              {otherHypotheses.map((hypothesis) => {
                const isSelected = selected.some(h => h.hypothesisId === hypothesis.id)
                return (
                  <div
                    key={hypothesis.id}
                    className={`p-4 rounded-lg border-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                    onClick={() => toggleHypothesis(hypothesis.id)}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`
                        mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0
                        ${isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300'}
                      `}>
                        {isSelected && (
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-medium text-gray-900">{hypothesis.label}</span>
                          {hypothesis.confidence > 0 && (
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
                              Relevance: {hypothesis.confidence}%
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </CardContent>
          )}
        </Card>
      )}

      {/* Rationale section */}
      {selected.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Why These Areas?</h3>
            <p className="text-sm text-gray-500">
              Add a note about why each area seems relevant. This helps when sharing the plan with others.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {selected.map((sel) => {
              const hypothesis = HYPOTHESES.find(h => h.id === sel.hypothesisId)
              return (
                <div key={sel.hypothesisId}>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                      {hypothesis?.label || sel.hypothesisId}
                    </label>
                    {sel.confidence !== undefined && (
                      <span className="text-xs text-gray-500">{sel.confidence}% confidence</span>
                    )}
                  </div>
                  <Textarea
                    id={`rationale-${sel.hypothesisId}`}
                    placeholder="What evidence from the consultation supports this hypothesis?"
                    value={sel.rationale}
                    onChange={(e) => updateRationale(sel.hypothesisId, e.target.value)}
                    required
                    rows={3}
                  />
                  {sel.rationale && sel.evidence && sel.evidence.length > 0 && sel.rationale === generateRationale(sel.evidence) && (
                    <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Auto-generated from evidence. Feel free to edit.
                    </p>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Footer */}
      <Card>
        <CardFooter>
          <div className="w-full">
            <div className="flex justify-center mb-3">
              <span className="text-sm text-gray-500">
                {selected.length}/2 hypotheses selected
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button variant="secondary" onClick={() => router.push(`/cases/${caseId}/consult`)} className="flex-1">
                Back
              </Button>
              <Button onClick={handleSave} disabled={saving || selected.length === 0} className="flex-1">
                {saving ? 'Saving...' : 'Confirm & Continue to Plan'}
              </Button>
            </div>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
