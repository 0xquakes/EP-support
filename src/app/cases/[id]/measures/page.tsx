'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, CardFooter, Select } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import { FREQUENCY_OPTIONS } from '@/lib/measures'

interface Measure {
  id: string
  name: string
  type: 'NUMBER' | 'BOOLEAN'
  instructions: string
  frequencySuggestions: string[]
}

interface SelectedMeasure {
  measureId: string
  frequency: string
}

interface PlanAction {
  strategyId: string
  linkedMeasureIds?: string[]
}

interface CaseData {
  safetyTriage?: { outcome: string } | null
  plan?: {
    id: string
    actions?: PlanAction[]
    measures?: { measureId: string; frequency: string }[]
  } | null
}

export default function MeasuresPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [measures, setMeasures] = useState<Measure[]>([])
  const [selected, setSelected] = useState<SelectedMeasure[]>([])
  const [recommendedMeasureIds, setRecommendedMeasureIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      fetch(`/api/cases/${caseId}`).then(res => res.json()),
      fetch('/api/measures').then(res => res.json()),
      fetch(`/api/cases/${caseId}/strategies`).then(res => res.json())
    ])
      .then(([caseJson, measuresData, strategiesData]) => {
        setCaseData(caseJson)
        setMeasures(measuresData)

        // Collect recommended measure IDs from selected strategies
        const recommendedIds = new Set<string>()
        if (caseJson.plan?.actions) {
          for (const action of caseJson.plan.actions) {
            // Find strategy and get its suggested measures
            const strategy = strategiesData.find((s: { id: string }) => s.id === action.strategyId)
            if (strategy?.suggestedMeasures) {
              for (const mId of strategy.suggestedMeasures) {
                recommendedIds.add(mId)
              }
            }
            // Also include any linked measures from the action
            if (action.linkedMeasureIds) {
              for (const mId of action.linkedMeasureIds) {
                recommendedIds.add(mId)
              }
            }
          }
        }
        setRecommendedMeasureIds(recommendedIds)

        // Always include fidelity tick
        const defaultSelected: SelectedMeasure[] = [{
          measureId: 'MEAS_FIDELITY_TICK',
          frequency: 'DAILY',
        }]

        if (caseJson.plan?.measures && caseJson.plan.measures.length > 0) {
          setSelected(caseJson.plan.measures.map((m: { measureId: string; frequency: string }) => ({
            measureId: m.measureId,
            frequency: m.frequency,
          })))
        } else {
          // Auto-select top 2 recommended measures
          const autoSelected = [...defaultSelected]
          let count = 0
          for (const mId of recommendedIds) {
            if (mId !== 'MEAS_FIDELITY_TICK' && count < 2) {
              const measure = measuresData.find((m: Measure) => m.id === mId)
              if (measure) {
                autoSelected.push({
                  measureId: mId,
                  frequency: measure.frequencySuggestions[0] || 'DAILY',
                })
                count++
              }
            }
          }
          setSelected(autoSelected)
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [caseId])

  const toggleMeasure = (measureId: string) => {
    setError('')

    // Fidelity tick is always required
    if (measureId === 'MEAS_FIDELITY_TICK') {
      setError('Fidelity tick is required and cannot be removed.')
      return
    }

    setSelected(prev => {
      const exists = prev.find(m => m.measureId === measureId)
      if (exists) {
        return prev.filter(m => m.measureId !== measureId)
      } else {
        // Max 2 measures + fidelity tick = 3 total
        if (prev.length >= 3) {
          setError('Maximum 2 measures (plus fidelity tick) allowed.')
          return prev
        }
        const measure = measures.find(m => m.id === measureId)
        return [...prev, {
          measureId,
          frequency: measure?.frequencySuggestions[0] || 'DAILY',
        }]
      }
    })
  }

  const updateFrequency = (measureId: string, frequency: string) => {
    setSelected(prev => prev.map(m =>
      m.measureId === measureId ? { ...m, frequency } : m
    ))
  }

  const handleSave = async () => {
    if (selected.length === 0) {
      setError('Please select at least the fidelity tick')
      return
    }

    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/measures`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ measures: selected }),
      })

      if (!res.ok) throw new Error('Failed to save measures')

      router.push(`/cases/${caseId}/export`)
    } catch (err) {
      console.error(err)
      setError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading measures...</div>
  }

  // Check progression - need plan first
  if (!caseData?.plan) {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="incomplete"
        step="Measures"
        requiredStep="Plan"
      />
    )
  }

  // Check if escalated
  if (caseData?.safetyTriage?.outcome === 'STOP_ESCALATE') {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="escalated"
        step="Measures"
      />
    )
  }

  const fidelityMeasure = measures.find(m => m.id === 'MEAS_FIDELITY_TICK')
  const recommendedMeasures = measures.filter(m => m.id !== 'MEAS_FIDELITY_TICK' && recommendedMeasureIds.has(m.id))
  const otherMeasures = measures.filter(m => m.id !== 'MEAS_FIDELITY_TICK' && !recommendedMeasureIds.has(m.id))

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Select Measures</h2>
        <p className="text-gray-600 mt-1">
          Choose up to 2 progress measures (plus required fidelity tick) to track the plan&apos;s effectiveness.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Fidelity Tick - Always Required */}
      {fidelityMeasure && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Required: Fidelity Tracking</h3>
          </CardHeader>
          <CardContent>
            <div className="p-4 rounded-lg border-2 border-indigo-500 bg-indigo-50">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 w-5 h-5 rounded border-2 bg-indigo-600 border-indigo-600 flex items-center justify-center flex-shrink-0">
                  <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="flex-1">
                  <span className="font-medium text-gray-900">{fidelityMeasure.name}</span>
                  <p className="text-sm text-gray-600 mt-1">{fidelityMeasure.instructions}</p>
                </div>
                <div className="w-32">
                  <Select
                    id="fidelity-frequency"
                    value={selected.find(m => m.measureId === 'MEAS_FIDELITY_TICK')?.frequency || 'DAILY'}
                    onChange={(e) => updateFrequency('MEAS_FIDELITY_TICK', e.target.value)}
                    options={FREQUENCY_OPTIONS}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recommended Measures */}
      {recommendedMeasures.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h3 className="font-semibold">Recommended for Your Strategies</h3>
            </div>
            <p className="text-sm text-gray-500">
              These measures align with the strategies you selected. We've pre-selected the most relevant ones.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {recommendedMeasures.map((measure) => {
              const isSelected = selected.some(m => m.measureId === measure.id)

              return (
                <div
                  key={measure.id}
                  className={`p-4 rounded-lg border-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-green-500 bg-green-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => toggleMeasure(measure.id)}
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
                    <div className="flex-1">
                      <span className="font-medium text-gray-900">{measure.name}</span>
                      <p className="text-sm text-gray-600 mt-1">{measure.instructions}</p>
                    </div>
                    {isSelected && (
                      <div className="w-32" onClick={(e) => e.stopPropagation()}>
                        <Select
                          id={`freq-${measure.id}`}
                          value={selected.find(m => m.measureId === measure.id)?.frequency || 'DAILY'}
                          onChange={(e) => updateFrequency(measure.id, e.target.value)}
                          options={FREQUENCY_OPTIONS}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Other Measures */}
      {otherMeasures.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Other Measures</h3>
            <p className="text-sm text-gray-500">
              Additional options if you want to track something specific.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {otherMeasures.map((measure) => {
              const isSelected = selected.some(m => m.measureId === measure.id)

              return (
                <div
                  key={measure.id}
                  className={`p-4 rounded-lg border-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => toggleMeasure(measure.id)}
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
                      <span className="font-medium text-gray-900">{measure.name}</span>
                      <p className="text-sm text-gray-600 mt-1">{measure.instructions}</p>
                    </div>
                    {isSelected && (
                      <div className="w-32" onClick={(e) => e.stopPropagation()}>
                        <Select
                          id={`freq-${measure.id}`}
                          value={selected.find(m => m.measureId === measure.id)?.frequency || 'DAILY'}
                          onChange={(e) => updateFrequency(measure.id, e.target.value)}
                          options={FREQUENCY_OPTIONS}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardFooter>
          <div className="w-full">
            <div className="flex justify-center mb-3">
              <span className="text-sm text-gray-500">
                {selected.length - 1}/2 progress measures selected (+ fidelity)
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button variant="secondary" onClick={() => router.push(`/cases/${caseId}/plan`)} className="flex-1">
                Back
              </Button>
              <Button onClick={handleSave} disabled={saving} className="flex-1">
                {saving ? 'Saving...' : 'Save & Continue to Export'}
              </Button>
            </div>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
