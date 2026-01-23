'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, CardFooter, Badge } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import { StrategyBrowser } from '@/components/StrategyBrowser'
import { ActionEditor } from '@/components/ActionEditor'
import {
  Strategy,
  PlanAction,
  getStrategyById,
  getDecisionRulesForHypotheses,
  DecisionRule,
} from '@/lib/strategies'
import { Measure, getAllMeasures } from '@/lib/measures'

interface IntakeData {
  symptoms?: string[]
  inference?: {
    suggestedPathway: string
    recommendedStrategies?: string[]
    topHypotheses?: Array<{ id: string; confidence: number }>
  }
}

interface CaseData {
  pathway?: string // Optional - system is now hypothesis-driven
  intake?: IntakeData
  safetyTriage?: { outcome: string } | null
  hypotheses?: { id: string; hypothesisId: string }[]
  plan?: { actions: PlanAction[] } | null
}

type ViewMode = 'browse' | 'edit'

export default function PlanPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [measures, setMeasures] = useState<Measure[]>([])
  const [actions, setActions] = useState<PlanAction[]>([])
  const [decisionRules, setDecisionRules] = useState<DecisionRule[]>([])
  const [recommendedStrategies, setRecommendedStrategies] = useState<Strategy[]>([])
  const [error, setError] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('browse')

  useEffect(() => {
    Promise.all([
      fetch(`/api/cases/${caseId}`).then(res => res.json()),
      fetch(`/api/cases/${caseId}/strategies`).then(res => res.json()),
      fetch('/api/measures').then(res => res.json()),
    ])
      .then(([caseJson, strategiesData, measuresData]) => {
        setCaseData(caseJson)
        setStrategies(strategiesData)
        setMeasures(measuresData)

        const hypothesisIds = caseJson.hypotheses?.map((h: { hypothesisId: string }) => h.hypothesisId) || []

        // Compute recommended strategies based on hypotheses
        const scored = strategiesData.map((s: Strategy) => {
          let score = 0
          // Score based on hypothesis match (primary driver)
          for (const hId of hypothesisIds) {
            if (s.hypotheses.includes(hId)) score += 10
          }
          // Score based on pathway match (optional/legacy)
          if (caseJson.pathway && s.pathways.includes(caseJson.pathway)) score += 3
          // Lower effort strategies get a small boost
          if (s.effort === 'LOW') score += 2
          else if (s.effort === 'MEDIUM') score += 1
          // Boost from intake if available
          if (caseJson.intake?.inference?.recommendedStrategies?.includes(s.id)) score += 8
          return { strategy: s, score }
        })
        .filter((x: { strategy: Strategy; score: number }) => x.score > 5)
        .sort((a: { score: number }, b: { score: number }) => b.score - a.score)
        .slice(0, 6)
        .map((x: { strategy: Strategy }) => x.strategy)

        setRecommendedStrategies(scored)

        // Load existing actions or auto-populate with top 3 recommendations
        if (caseJson.plan?.actions && Array.isArray(caseJson.plan.actions) && caseJson.plan.actions.length > 0) {
          setActions(caseJson.plan.actions)
          setViewMode('edit')
        } else if (scored.length > 0) {
          // Auto-select top 3 recommended strategies
          const autoActions: PlanAction[] = scored.slice(0, 3).map((s: Strategy) => ({
            strategyId: s.id,
            strategyName: s.name,
            who: 'Class teacher', // sensible default
            when: 'During lessons',
            frequency: 'Daily',
            dose: '2-3 times per day',
            script: s.scriptTemplates[0] || '',
            linkedMeasureIds: s.suggestedMeasures?.slice(0, 2) || [],
          }))
          setActions(autoActions)
          setViewMode('edit')
        }

        // Get decision rules based on hypotheses (pathway is optional/legacy)
        const rules = getDecisionRulesForHypotheses(hypothesisIds, caseJson.pathway ?? undefined)
        setDecisionRules(rules)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [caseId])

  const selectedStrategyIds = actions.map(a => a.strategyId)
  const hypothesisIds = caseData?.hypotheses?.map(h => h.hypothesisId) || []

  const handleSelectStrategy = (strategy: Strategy) => {
    setError('')
    const existingIndex = actions.findIndex(a => a.strategyId === strategy.id)

    if (existingIndex >= 0) {
      // Remove
      setActions(prev => prev.filter(a => a.strategyId !== strategy.id))
    } else {
      // Add
      if (actions.length >= 3) {
        setError('Maximum 3 actions allowed. Remove one to add another.')
        return
      }

      const newAction: PlanAction = {
        strategyId: strategy.id,
        strategyName: strategy.name,
        who: '',
        when: '',
        frequency: '',
        dose: '',
        script: strategy.scriptTemplates[0] || '',
        linkedMeasureIds: [],
      }
      setActions(prev => [...prev, newAction])
      setViewMode('edit')
    }
  }

  const handleUpdateAction = (index: number, updatedAction: PlanAction) => {
    setActions(prev => prev.map((a, i) => (i === index ? updatedAction : a)))
  }

  const handleRemoveAction = (index: number) => {
    setActions(prev => prev.filter((_, i) => i !== index))
    if (actions.length <= 1) {
      setViewMode('browse')
    }
  }

  const validateActions = (): boolean => {
    for (const action of actions) {
      if (!action.who || !action.when || !action.frequency || !action.dose) {
        setError('Please complete all required fields (who, when, frequency, dose) for each action.')
        return false
      }
    }
    return true
  }

  const handleSave = async () => {
    if (actions.length === 0) {
      setError('Please select at least one action')
      return
    }

    if (!validateActions()) {
      return
    }

    setSaving(true)
    setError('')

    try {
      const res = await fetch(`/api/cases/${caseId}/plan`, {
        method: caseData?.plan ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actions }),
      })

      if (!res.ok) throw new Error('Failed to save plan')

      router.push(`/cases/${caseId}/measures`)
      router.refresh()
    } catch (err) {
      console.error(err)
      setError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const getPriorityBadgeVariant = (priority: string): 'danger' | 'warning' | 'default' => {
    switch (priority) {
      case 'MUST': return 'danger'
      case 'SHOULD': return 'warning'
      default: return 'default'
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading strategies...</div>
  }

  // Check progression - need hypotheses first
  if (!caseData?.hypotheses || caseData.hypotheses.length === 0) {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="incomplete"
        step="Plan"
        requiredStep="Hypotheses"
      />
    )
  }

  // Check if escalated
  if (caseData?.safetyTriage?.outcome === 'STOP_ESCALATE') {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="escalated"
        step="Plan"
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Build Your Plan</h2>
        <p className="text-gray-600 mt-1">
          Select up to 3 strategies from the library, then configure each action with specifics.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Recommended Strategies */}
      {recommendedStrategies.length > 0 && viewMode === 'browse' && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h3 className="font-semibold">Recommended for You</h3>
            </div>
            <p className="text-sm text-gray-500">
              Based on your hypotheses, these strategies are most likely to help. We've pre-selected the top 3.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              {recommendedStrategies.slice(0, 6).map(strategy => {
                const isSelected = selectedStrategyIds.includes(strategy.id)
                return (
                  <div
                    key={strategy.id}
                    onClick={() => handleSelectStrategy(strategy)}
                    className={`p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-green-500 bg-green-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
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
                        <h4 className="font-medium text-gray-900 text-sm">{strategy.name}</h4>
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">{strategy.description}</p>
                        {strategy.whyItHelps && (
                          <p className="text-xs text-green-700 mt-2 line-clamp-2 bg-green-50 p-1.5 rounded">
                            <span className="font-medium">Why it helps:</span> {strategy.whyItHelps.split('.')[0]}.
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          <Badge variant={strategy.effort === 'LOW' ? 'success' : strategy.effort === 'MEDIUM' ? 'warning' : 'default'}>
                            {strategy.effort}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
            {actions.length > 0 && (
              <div className="mt-4 pt-4 border-t border-gray-200">
                <Button onClick={() => setViewMode('edit')} className="w-full">
                  Configure Selected Strategies ({actions.length})
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Decision Rules */}
      {decisionRules.length > 0 && viewMode === 'browse' && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Strategy Guidance</h3>
            <p className="text-sm text-gray-500">
              Based on the hypotheses selected:
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {decisionRules.map(rule => (
                <div
                  key={rule.id}
                  className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg"
                >
                  <Badge variant={getPriorityBadgeVariant(rule.priority)}>
                    {rule.priority}
                  </Badge>
                  <div>
                    <p className="text-sm text-gray-900">{rule.recommendation}</p>
                    <p className="text-xs text-gray-500 mt-1">{rule.condition}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* View Mode Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          type="button"
          onClick={() => setViewMode('browse')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            viewMode === 'browse'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Browse Strategies
        </button>
        <button
          type="button"
          onClick={() => setViewMode('edit')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            viewMode === 'edit'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Configure Actions {actions.length > 0 && `(${actions.length})`}
        </button>
      </div>

      {/* Browse View */}
      {viewMode === 'browse' && (
        <StrategyBrowser
          strategies={strategies}
          selectedIds={selectedStrategyIds}
          onSelect={handleSelectStrategy}
          maxSelections={3}
          presetPathway={caseData?.pathway}
          presetHypotheses={hypothesisIds}
        />
      )}

      {/* Edit View */}
      {viewMode === 'edit' && (
        <div className="space-y-6">
          {actions.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center">
                <p className="text-gray-500">
                  No strategies selected yet.{' '}
                  <button
                    type="button"
                    onClick={() => setViewMode('browse')}
                    className="text-indigo-600 hover:underline"
                  >
                    Browse strategies
                  </button>{' '}
                  to add actions to your plan.
                </p>
              </CardContent>
            </Card>
          ) : (
            actions.map((action, index) => {
              const strategy = getStrategyById(action.strategyId)
              if (!strategy) return null

              return (
                <ActionEditor
                  key={action.strategyId}
                  action={action}
                  strategy={strategy}
                  measures={measures}
                  selectedMeasureIds={[]}
                  onUpdate={(updated) => handleUpdateAction(index, updated)}
                  onRemove={() => handleRemoveAction(index)}
                  index={index}
                />
              )
            })
          )}

          {actions.length > 0 && actions.length < 3 && (
            <button
              type="button"
              onClick={() => setViewMode('browse')}
              className="w-full p-4 border-2 border-dashed border-gray-300 rounded-lg text-gray-500 hover:border-indigo-400 hover:text-indigo-600 transition-colors"
            >
              + Add another strategy ({3 - actions.length} remaining)
            </button>
          )}
        </div>
      )}

      {/* Footer */}
      <Card>
        <CardFooter>
          <div className="w-full">
            <div className="flex justify-center mb-3">
              <span className="text-sm text-gray-500">
                {actions.length}/3 actions configured
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="secondary"
                onClick={() => router.push(`/cases/${caseId}/hypotheses`)}
                className="flex-1"
              >
                Back
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || actions.length === 0}
                className="flex-1"
              >
                {saving ? 'Saving...' : 'Save & Continue to Measures'}
              </Button>
            </div>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
