'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, CardFooter, Textarea } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import { HYPOTHESES } from '@/lib/constants'

interface SelectedHypothesis {
  hypothesisId: string
  rationale: string
}

interface CaseData {
  safetyTriage?: { outcome: string } | null
  consultation?: { id: string } | null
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
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`/api/cases/${caseId}`)
      .then(res => res.json())
      .then(data => {
        setCaseData(data)
        if (data.hypotheses && data.hypotheses.length > 0) {
          setSelected(data.hypotheses.map((h: { hypothesisId: string; rationale: string }) => ({
            hypothesisId: h.hypothesisId,
            rationale: h.rationale,
          })))
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [caseId])

  const toggleHypothesis = (hypothesisId: string) => {
    setError('')
    setSelected(prev => {
      const exists = prev.find(h => h.hypothesisId === hypothesisId)
      if (exists) {
        return prev.filter(h => h.hypothesisId !== hypothesisId)
      } else {
        if (prev.length >= 2) {
          setError('Maximum 2 hypotheses allowed. Remove one to add another.')
          return prev
        }
        return [...prev, { hypothesisId, rationale: '' }]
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
      setError('Please select at least one hypothesis')
      return
    }

    if (selected.some(h => !h.rationale.trim())) {
      setError('Please provide rationale for all selected hypotheses')
      return
    }

    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/hypotheses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hypotheses: selected }),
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
    return <div className="text-center py-12 text-gray-500">Loading...</div>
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

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Select Hypotheses</h2>
        <p className="text-gray-600 mt-1">
          Based on your consultation, select up to 2 working hypotheses that best explain the presenting difficulties.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <h3 className="font-semibold">Available Hypotheses</h3>
          <p className="text-sm text-gray-500">
            Select hypotheses that align with the evidence gathered. Maximum 2 allowed.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {HYPOTHESES.map((hypothesis) => {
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
                  <div>
                    <span className="font-medium text-gray-900">{hypothesis.label}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {selected.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Provide Rationale</h3>
            <p className="text-sm text-gray-500">
              For each selected hypothesis, explain briefly why you think it applies to this pupil.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {selected.map((sel) => {
              const hypothesis = HYPOTHESES.find(h => h.id === sel.hypothesisId)
              return (
                <div key={sel.hypothesisId}>
                  <Textarea
                    id={`rationale-${sel.hypothesisId}`}
                    label={hypothesis?.label || sel.hypothesisId}
                    placeholder="What evidence from the consultation supports this hypothesis?"
                    value={sel.rationale}
                    onChange={(e) => updateRationale(sel.hypothesisId, e.target.value)}
                    required
                  />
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
                {selected.length}/2 hypotheses selected
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button variant="secondary" onClick={() => router.push(`/cases/${caseId}/consult`)} className="flex-1">
                Back
              </Button>
              <Button onClick={handleSave} disabled={saving || selected.length === 0} className="flex-1">
                {saving ? 'Saving...' : 'Save & Continue to Plan'}
              </Button>
            </div>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
