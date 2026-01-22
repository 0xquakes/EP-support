'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, CardFooter, Textarea } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'

interface Question {
  id: string
  prompt: string
  type: 'textarea' | 'radio' | 'multiselect'
  required: boolean
  helpText?: string
  options?: { id: string; label: string }[]
  conditional?: { field: string; value: string }
}

interface Section {
  id: string
  title: string
  questions: Question[]
}

interface PathwayData {
  title: string
  sections: Section[]
}

interface CaseData {
  pathway: string
  safetyTriage?: { outcome: string } | null
  consultation?: { id: string; pathwaySpecific: Record<string, unknown> } | null
}

export default function ConsultPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [pathwayData, setPathwayData] = useState<PathwayData | null>(null)
  const [responses, setResponses] = useState<Record<string, string | string[]>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    const loadData = async () => {
      try {
        const caseRes = await fetch(`/api/cases/${caseId}`)
        const caseJson = await caseRes.json()
        setCaseData(caseJson)

        // Load existing responses if any
        if (caseJson.consultation?.pathwaySpecific) {
          setResponses(caseJson.consultation.pathwaySpecific as Record<string, string | string[]>)
        }

        // Fetch pathway questions
        const questionsRes = await fetch(`/api/questions/${caseJson.pathway}`)
        const questionsJson = await questionsRes.json()
        setPathwayData(questionsJson)
      } catch (error) {
        console.error('Failed to load:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [caseId])

  const handleTextChange = (questionId: string, value: string) => {
    setResponses(prev => ({ ...prev, [questionId]: value }))
    if (errors[questionId]) {
      setErrors(prev => {
        const next = { ...prev }
        delete next[questionId]
        return next
      })
    }
  }

  const handleRadioChange = (questionId: string, value: string) => {
    setResponses(prev => ({ ...prev, [questionId]: value }))
    if (errors[questionId]) {
      setErrors(prev => {
        const next = { ...prev }
        delete next[questionId]
        return next
      })
    }
  }

  const handleMultiselectChange = (questionId: string, optionId: string, checked: boolean) => {
    setResponses(prev => {
      const current = (prev[questionId] as string[]) || []
      if (checked) {
        return { ...prev, [questionId]: [...current, optionId] }
      } else {
        return { ...prev, [questionId]: current.filter(id => id !== optionId) }
      }
    })
  }

  const isQuestionVisible = (question: Question) => {
    if (!question.conditional) return true
    const condValue = responses[question.conditional.field]
    return condValue === question.conditional.value
  }

  const validateResponses = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (pathwayData) {
      for (const section of pathwayData.sections) {
        for (const question of section.questions) {
          if (question.required && isQuestionVisible(question)) {
            const value = responses[question.id]
            if (!value || (Array.isArray(value) && value.length === 0)) {
              newErrors[question.id] = 'This field is required'
            }
          }
        }
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSave = async (continueNext: boolean) => {
    if (continueNext && !validateResponses()) {
      return
    }

    setSaving(true)
    try {
      const method = caseData?.consultation ? 'PATCH' : 'POST'
      const res = await fetch(`/api/cases/${caseId}/consultation`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathwaySpecific: responses }),
      })

      if (!res.ok) throw new Error('Failed to save consultation')

      if (continueNext) {
        router.push(`/cases/${caseId}/hypotheses`)
      }
      router.refresh()
    } catch (error) {
      console.error(error)
    } finally {
      setSaving(false)
    }
  }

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

  if (!pathwayData) {
    return <div className="text-center py-12 text-red-500">Failed to load questions</div>
  }

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900">{pathwayData.title}</h2>
        <p className="text-gray-600 mt-1">
          Answer these questions to help identify patterns and build your evidence base.
        </p>
      </div>

      {pathwayData.sections.map((section) => (
        <Card key={section.id}>
          <CardHeader>
            <h3 className="font-semibold">{section.title}</h3>
          </CardHeader>
          <CardContent className="space-y-6">
            {section.questions.map((question) => {
              if (!isQuestionVisible(question)) return null
              const error = errors[question.id]

              return (
                <div key={question.id}>
                  {question.type === 'textarea' && (
                    <div className="space-y-1">
                      <Textarea
                        id={question.id}
                        label={question.prompt}
                        helpText={question.helpText}
                        required={question.required}
                        value={(responses[question.id] as string) || ''}
                        onChange={(e) => handleTextChange(question.id, e.target.value)}
                        className={error ? 'border-red-300' : ''}
                      />
                      {error && <p className="text-sm text-red-600">{error}</p>}
                    </div>
                  )}

                  {question.type === 'radio' && question.options && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-gray-700">
                        {question.prompt}
                        {question.required && <span className="text-red-500 ml-1">*</span>}
                      </label>
                      {question.helpText && (
                        <p className="text-sm text-gray-500 mb-2">{question.helpText}</p>
                      )}
                      <div className="space-y-2">
                        {question.options.map((option) => (
                          <label key={option.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-gray-300 cursor-pointer">
                            <input
                              type="radio"
                              name={question.id}
                              value={option.id}
                              checked={responses[question.id] === option.id}
                              onChange={() => handleRadioChange(question.id, option.id)}
                              className="h-4 w-4 border-gray-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="text-sm text-gray-900">{option.label}</span>
                          </label>
                        ))}
                      </div>
                      {error && <p className="text-sm text-red-600">{error}</p>}
                    </div>
                  )}

                  {question.type === 'multiselect' && question.options && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-gray-700">
                        {question.prompt}
                        {question.required && <span className="text-red-500 ml-1">*</span>}
                      </label>
                      {question.helpText && (
                        <p className="text-sm text-gray-500 mb-2">{question.helpText}</p>
                      )}
                      <div className="space-y-2">
                        {question.options.map((option) => {
                          const checked = ((responses[question.id] as string[]) || []).includes(option.id)
                          return (
                            <label key={option.id} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-gray-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => handleMultiselectChange(question.id, option.id, e.target.checked)}
                                className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="text-sm text-gray-900">{option.label}</span>
                            </label>
                          )
                        })}
                      </div>
                      {error && <p className="text-sm text-red-600">{error}</p>}
                    </div>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardFooter>
          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <Button variant="secondary" onClick={() => handleSave(false)} disabled={saving} className="flex-1">
              Save Progress
            </Button>
            <Button onClick={() => handleSave(true)} disabled={saving} className="flex-1">
              {saving ? 'Saving...' : 'Save & Continue to Hypotheses'}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
