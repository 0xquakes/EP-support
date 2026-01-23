'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, Input, Select } from '@/components/ui'
import { PATHWAYS, YEAR_GROUPS } from '@/lib/constants'

interface Symptom {
  id: string
  label: string
}

interface SymptomCategory {
  id: string
  label: string
  symptoms: Symptom[]
}

interface InferenceResult {
  suggestedPathway: string
  pathwayConfidence: number
  pathwayScores: Record<string, number>
  hypothesisScores: Record<string, number>
  topHypotheses: Array<{
    id: string
    label: string
    confidence: number
    evidence: string[]
  }>
  recommendedStrategies: string[]
  freeTextInsights?: string[]
}

export default function IntakePage() {
  const router = useRouter()
  const [step, setStep] = useState<'basics' | 'symptoms' | 'results'>('basics')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Basic info
  const [pupilInitials, setPupilInitials] = useState('')
  const [yearGroup, setYearGroup] = useState('')
  const [schoolName, setSchoolName] = useState('')

  // Symptoms
  const [categories, setCategories] = useState<SymptomCategory[]>([])
  const [selectedSymptoms, setSelectedSymptoms] = useState<Set<string>>(new Set())
  const [freeText, setFreeText] = useState('')
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())

  // Results
  const [inference, setInference] = useState<InferenceResult | null>(null)
  const [selectedPathway, setSelectedPathway] = useState('')

  // Load symptoms on mount
  useEffect(() => {
    fetch('/api/intake/analyze')
      .then(res => res.json())
      .then(data => {
        setCategories(data.categories || [])
        // Expand first 2 categories by default
        if (data.categories?.length > 0) {
          setExpandedCategories(new Set(data.categories.slice(0, 2).map((c: SymptomCategory) => c.id)))
        }
      })
      .catch(err => console.error('Failed to load symptoms:', err))
  }, [])

  const toggleSymptom = (symptomId: string) => {
    setSelectedSymptoms(prev => {
      const next = new Set(prev)
      if (next.has(symptomId)) {
        next.delete(symptomId)
      } else {
        next.add(symptomId)
      }
      return next
    })
  }

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev)
      if (next.has(categoryId)) {
        next.delete(categoryId)
      } else {
        next.add(categoryId)
      }
      return next
    })
  }

  const handleBasicsSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!pupilInitials || !yearGroup || !schoolName) {
      setError('Please fill in all fields')
      return
    }
    setError('')
    setStep('symptoms')
  }

  const handleAnalyze = async () => {
    if (selectedSymptoms.size === 0) {
      setError('Please select at least one behavior')
      return
    }

    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/intake/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms: Array.from(selectedSymptoms),
          freeText: freeText.trim() || undefined
        })
      })

      if (!res.ok) {
        throw new Error('Analysis failed')
      }

      const result = await res.json()
      setInference(result)
      setSelectedPathway(result.suggestedPathway)
      setStep('results')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateCase = async () => {
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pupilInitials,
          yearGroup,
          pathway: selectedPathway,
          schoolName,
          intake: {
            symptoms: Array.from(selectedSymptoms),
            freeText: freeText.trim() || undefined,
            inference
          }
        })
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || 'Failed to create case')
      }

      const newCase = await res.json()
      router.push(`/cases/${newCase.id}/triage`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const getPathwayLabel = (id: string) => {
    return PATHWAYS.find(p => p.id === id)?.label || id
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Progress indicator */}
      <div className="mb-8">
        <div className="flex items-center justify-between max-w-md mx-auto">
          {['Basics', 'Behaviors', 'Review'].map((label, idx) => {
            const stepMap = ['basics', 'symptoms', 'results'] as const
            const isActive = step === stepMap[idx]
            const isPast = stepMap.indexOf(step) > idx
            return (
              <div key={label} className="flex items-center">
                <div className={`
                  w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium
                  ${isActive ? 'bg-blue-600 text-white' : isPast ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-600'}
                `}>
                  {isPast ? '✓' : idx + 1}
                </div>
                <span className={`ml-2 text-sm ${isActive ? 'font-medium text-gray-900' : 'text-gray-500'}`}>
                  {label}
                </span>
                {idx < 2 && <div className="w-12 h-0.5 bg-gray-200 ml-2" />}
              </div>
            )
          })}
        </div>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Step 1: Basic Info */}
      {step === 'basics' && (
        <Card>
          <CardHeader>
            <h1 className="text-xl font-bold text-gray-900">Start New Consultation</h1>
            <p className="text-gray-600 text-sm mt-1">
              Let's begin by collecting some basic information
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBasicsSubmit} className="space-y-6">
              <Input
                id="pupilInitials"
                name="pupilInitials"
                label="Pupil Initials"
                placeholder="e.g., JB"
                value={pupilInitials}
                onChange={e => setPupilInitials(e.target.value)}
                required
                maxLength={5}
                helpText="Use initials only - no full names for data protection"
              />

              <Select
                id="yearGroup"
                name="yearGroup"
                label="Year Group"
                value={yearGroup}
                onChange={e => setYearGroup(e.target.value)}
                required
                options={[
                  { value: '', label: 'Select year group...' },
                  ...YEAR_GROUPS.map(y => ({ value: y, label: y }))
                ]}
              />

              <Input
                id="schoolName"
                name="schoolName"
                label="School Name"
                placeholder="Enter school name"
                value={schoolName}
                onChange={e => setSchoolName(e.target.value)}
                required
              />

              <div className="flex justify-end pt-4">
                <Button type="submit">
                  Next: Describe Behaviors
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Symptom Selection */}
      {step === 'symptoms' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h1 className="text-xl font-bold text-gray-900">What are you seeing?</h1>
              <p className="text-gray-600 text-sm mt-1">
                Select all behaviors you've observed. The more specific you are, the better we can help.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {categories.map(category => (
                <div key={category.id} className="border rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.id)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">{category.label}</span>
                      <span className="text-sm text-gray-500">
                        ({category.symptoms.filter(s => selectedSymptoms.has(s.id)).length} selected)
                      </span>
                    </div>
                    <svg
                      className={`w-5 h-5 text-gray-500 transition-transform ${expandedCategories.has(category.id) ? 'rotate-180' : ''}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {expandedCategories.has(category.id) && (
                    <div className="p-4 grid gap-2">
                      {category.symptoms.map(symptom => (
                        <label
                          key={symptom.id}
                          className={`
                            flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors
                            ${selectedSymptoms.has(symptom.id)
                              ? 'bg-blue-50 border border-blue-200'
                              : 'bg-white border border-gray-200 hover:bg-gray-50'}
                          `}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSymptoms.has(symptom.id)}
                            onChange={() => toggleSymptom(symptom.id)}
                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-700">{symptom.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold text-gray-900">Anything else?</h2>
              <p className="text-gray-600 text-sm">
                Optional: Describe any other behaviors or context in your own words
              </p>
            </CardHeader>
            <CardContent>
              <textarea
                value={freeText}
                onChange={e => setFreeText(e.target.value)}
                placeholder="e.g., 'This often happens after lunch, especially on days when there's a change to the timetable...'"
                className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
            </CardContent>
          </Card>

          <div className="flex items-center justify-between">
            <Button variant="secondary" onClick={() => setStep('basics')}>
              Back
            </Button>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-500">
                {selectedSymptoms.size} behavior{selectedSymptoms.size !== 1 ? 's' : ''} selected
              </span>
              <Button onClick={handleAnalyze} disabled={loading || selectedSymptoms.size === 0}>
                {loading ? 'Analyzing...' : 'Analyze & Continue'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Results & Confirmation */}
      {step === 'results' && inference && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h1 className="text-xl font-bold text-gray-900">Analysis Complete</h1>
              <p className="text-gray-600 text-sm mt-1">
                Based on the behaviors you described, here's what we found
              </p>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Suggested Pathway */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium text-blue-900">Suggested Pathway</h3>
                    <p className="text-blue-700 text-lg font-semibold mt-1">
                      {getPathwayLabel(inference.suggestedPathway)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm text-blue-600">Confidence</span>
                    <div className="text-2xl font-bold text-blue-700">
                      {inference.pathwayConfidence}%
                    </div>
                  </div>
                </div>

                {/* Allow override */}
                <div className="mt-4 pt-4 border-t border-blue-200">
                  <label className="block text-sm font-medium text-blue-800 mb-2">
                    Confirm or change pathway:
                  </label>
                  <select
                    value={selectedPathway}
                    onChange={e => setSelectedPathway(e.target.value)}
                    className="w-full px-3 py-2 border border-blue-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-blue-500"
                  >
                    {PATHWAYS.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.label} {p.id === inference.suggestedPathway ? '(Recommended)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Top Hypotheses */}
              {inference.topHypotheses.length > 0 && (
                <div>
                  <h3 className="font-medium text-gray-900 mb-3">Likely Contributing Factors</h3>
                  <div className="space-y-3">
                    {inference.topHypotheses.map(hypothesis => (
                      <div key={hypothesis.id} className="border rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium text-gray-800">{hypothesis.label}</span>
                          <span className={`
                            px-2 py-1 rounded text-sm font-medium
                            ${hypothesis.confidence >= 60 ? 'bg-green-100 text-green-800' :
                              hypothesis.confidence >= 40 ? 'bg-yellow-100 text-yellow-800' :
                              'bg-gray-100 text-gray-700'}
                          `}>
                            {hypothesis.confidence}%
                          </span>
                        </div>
                        {/* Progress bar */}
                        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              hypothesis.confidence >= 60 ? 'bg-green-500' :
                              hypothesis.confidence >= 40 ? 'bg-yellow-500' : 'bg-gray-400'
                            }`}
                            style={{ width: `${hypothesis.confidence}%` }}
                          />
                        </div>
                        {hypothesis.evidence.length > 0 && (
                          <p className="mt-2 text-sm text-gray-600">
                            Based on: {hypothesis.evidence.slice(0, 3).join(', ')}
                            {hypothesis.evidence.length > 3 && ` +${hypothesis.evidence.length - 3} more`}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Free text insights */}
              {inference.freeTextInsights && inference.freeTextInsights.length > 0 && (
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-medium text-gray-900 mb-2">Additional Insights</h3>
                  <ul className="space-y-1">
                    {inference.freeTextInsights.map((insight, idx) => (
                      <li key={idx} className="text-sm text-gray-700 flex items-start gap-2">
                        <span className="text-blue-500 mt-0.5">•</span>
                        {insight}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Summary Card */}
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-gray-900">Case Summary</h2>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-gray-500">Pupil</dt>
                  <dd className="font-medium text-gray-900">{pupilInitials}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Year Group</dt>
                  <dd className="font-medium text-gray-900">{yearGroup}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">School</dt>
                  <dd className="font-medium text-gray-900">{schoolName}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Behaviors Identified</dt>
                  <dd className="font-medium text-gray-900">{selectedSymptoms.size}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between">
            <Button variant="secondary" onClick={() => setStep('symptoms')}>
              Back: Edit Behaviors
            </Button>
            <Button onClick={handleCreateCase} disabled={loading}>
              {loading ? 'Creating Case...' : 'Create Case & Continue'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
