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
  getDecisionRulesForPathway,
  DecisionRule,
} from '@/lib/strategies'
import { Measure, getAllMeasures } from '@/lib/measures'

interface CaseData {
  pathway: string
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

        // Load existing actions
        if (caseJson.plan?.actions && Array.isArray(caseJson.plan.actions)) {
          setActions(caseJson.plan.actions)
          if (caseJson.plan.actions.length > 0) {
            setViewMode('edit')
          }
        }

        // Get decision rules for this pathway
        const hypothesisIds = caseJson.hypotheses?.map((h: { hypothesisId: string }) => h.hypothesisId) || []
        const rules = getDecisionRulesForPathway(caseJson.pathway, hypothesisIds)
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

      {/* Decision Rules */}
      {decisionRules.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Pathway Recommendations</h3>
            <p className="text-sm text-gray-500">
              Based on the pathway and hypotheses selected:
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
          presetPathway={caseData.pathway}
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
