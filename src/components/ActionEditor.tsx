'use client'

import { useState } from 'react'
import { Card, CardHeader, CardContent, Input, Select, Textarea, Badge } from '@/components/ui'
import { Strategy, PlanAction, FREQUENCY_OPTIONS, DOSE_OPTIONS, getStrategyById } from '@/lib/strategies'
import { Measure } from '@/lib/measures'

interface ActionEditorProps {
  action: PlanAction
  strategy: Strategy
  measures: Measure[]
  selectedMeasureIds: string[]
  onUpdate: (action: PlanAction) => void
  onRemove: () => void
  index: number
}

export function ActionEditor({
  action,
  strategy,
  measures,
  selectedMeasureIds,
  onUpdate,
  onRemove,
  index,
}: ActionEditorProps) {
  const [showMeasureLink, setShowMeasureLink] = useState(false)
  const [showGuidance, setShowGuidance] = useState(true)

  const updateField = (field: keyof PlanAction, value: string | string[]) => {
    onUpdate({ ...action, [field]: value })
  }

  const toggleMeasureLink = (measureId: string) => {
    const current = action.linkedMeasureIds || []
    const updated = current.includes(measureId)
      ? current.filter(id => id !== measureId)
      : [...current, measureId]
    updateField('linkedMeasureIds', updated)
  }

  const getEffortBadgeVariant = (effort: string): 'success' | 'warning' | 'danger' => {
    switch (effort) {
      case 'LOW': return 'success'
      case 'MEDIUM': return 'warning'
      case 'HIGH': return 'danger'
      default: return 'warning'
    }
  }

  // Get suggested measures for this strategy
  const suggestedMeasures = measures.filter(m =>
    strategy.suggestedMeasures.includes(m.id)
  )

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-gray-500">Action {index + 1}</span>
              <Badge variant={getEffortBadgeVariant(strategy.effort)}>
                {strategy.effort}
              </Badge>
            </div>
            <h3 className="font-semibold text-gray-900 mt-1">{strategy.name}</h3>
            <p className="text-sm text-gray-600 mt-1">{strategy.description}</p>
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="text-red-600 hover:text-red-800 text-sm"
          >
            Remove
          </button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Guidance Section - Why It Helps, What To Expect, How To Introduce */}
        {(strategy.whyItHelps || strategy.whatToExpect || strategy.howToIntroduce) && (
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuidance(!showGuidance)}
              className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <span className="text-sm font-medium text-gray-700">Strategy Guidance</span>
              <svg
                className={`w-5 h-5 text-gray-500 transition-transform ${showGuidance ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showGuidance && (
              <div className="p-4 space-y-4">
                {strategy.whyItHelps && (
                  <div className="bg-green-50 border-l-4 border-green-500 p-3 rounded-r">
                    <h4 className="text-sm font-medium text-green-800 mb-1">Why this helps</h4>
                    <p className="text-sm text-green-700">{strategy.whyItHelps}</p>
                  </div>
                )}

                {strategy.whatToExpect && (
                  <div className="bg-blue-50 border-l-4 border-blue-500 p-3 rounded-r">
                    <h4 className="text-sm font-medium text-blue-800 mb-1">What to expect</h4>
                    <p className="text-sm text-blue-700">{strategy.whatToExpect}</p>
                  </div>
                )}

                {strategy.howToIntroduce && (
                  <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded-r">
                    <h4 className="text-sm font-medium text-amber-800 mb-1">How to introduce positively</h4>
                    <p className="text-sm text-amber-700">{strategy.howToIntroduce}</p>
                  </div>
                )}

                {/* How To Steps */}
                {strategy.howTo && strategy.howTo.length > 0 && (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                    <h4 className="text-sm font-medium text-gray-800 mb-2">How to do it:</h4>
                    <ol className="list-decimal list-inside text-sm text-gray-700 space-y-1">
                      {strategy.howTo.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Who/When/Frequency/Dose */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id={`who-${index}`}
            label="Who will deliver this?"
            placeholder="e.g., Class teacher, TA, SENCO"
            value={action.who}
            onChange={(e) => updateField('who', e.target.value)}
            required
          />
          <Input
            id={`when-${index}`}
            label="When?"
            placeholder="e.g., Morning arrival, During maths"
            value={action.when}
            onChange={(e) => updateField('when', e.target.value)}
            required
          />
          <Select
            id={`frequency-${index}`}
            label="Frequency"
            value={action.frequency}
            onChange={(e) => updateField('frequency', e.target.value)}
            options={[
              { value: '', label: 'Select frequency...' },
              ...FREQUENCY_OPTIONS,
            ]}
            required
          />
          <Select
            id={`dose-${index}`}
            label="Dose / Duration"
            value={action.dose}
            onChange={(e) => updateField('dose', e.target.value)}
            options={[
              { value: '', label: 'Select dose...' },
              ...DOSE_OPTIONS,
            ]}
            required
          />
        </div>

        {/* Script */}
        <div>
          <Textarea
            id={`script-${index}`}
            label="Script / What to say"
            placeholder="Enter the script or key phrases to use..."
            value={action.script}
            onChange={(e) => updateField('script', e.target.value)}
            rows={3}
          />
          {strategy.scriptTemplates.length > 0 && (
            <div className="mt-2">
              <span className="text-xs text-gray-500">Template suggestions:</span>
              <div className="flex flex-wrap gap-2 mt-1">
                {strategy.scriptTemplates.map((template, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => updateField('script', template)}
                    className="text-xs text-indigo-600 hover:text-indigo-800 underline"
                  >
                    Use template {i + 1}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pitfalls (read-only) */}
        {strategy.pitfalls.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-amber-800 mb-2">Pitfalls to avoid:</h4>
            <ul className="list-disc list-inside text-sm text-amber-700 space-y-1">
              {strategy.pitfalls.map((pitfall, i) => (
                <li key={i}>{pitfall}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Contraindications (read-only) */}
        {strategy.contraindications.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-red-800 mb-2">Contraindications:</h4>
            <ul className="list-disc list-inside text-sm text-red-700 space-y-1">
              {strategy.contraindications.map((contra, i) => (
                <li key={i}>{contra}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Measure Links */}
        <div>
          <button
            type="button"
            onClick={() => setShowMeasureLink(!showMeasureLink)}
            className="text-sm text-indigo-600 hover:text-indigo-800"
          >
            {showMeasureLink ? 'Hide measure links' : 'Link to measures'}
            {action.linkedMeasureIds?.length > 0 && ` (${action.linkedMeasureIds.length} linked)`}
          </button>

          {showMeasureLink && (
            <div className="mt-3 p-3 bg-gray-50 rounded-lg">
              {selectedMeasureIds.length > 0 ? (
                <>
                  <p className="text-sm text-gray-600 mb-2">
                    Link this action to measures for tracking:
                  </p>
                  <div className="space-y-2">
                    {measures
                      .filter(m => selectedMeasureIds.includes(m.id))
                      .map(measure => {
                        const isLinked = action.linkedMeasureIds?.includes(measure.id)
                        const isSuggested = strategy.suggestedMeasures.includes(measure.id)
                        return (
                          <label
                            key={measure.id}
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={isLinked}
                              onChange={() => toggleMeasureLink(measure.id)}
                              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="text-sm text-gray-700">{measure.name}</span>
                            {isSuggested && (
                              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">
                                Suggested
                              </span>
                            )}
                          </label>
                        )
                      })}
                  </div>
                </>
              ) : (
                <p className="text-sm text-gray-500 italic">
                  Measures will be selected in the next step. You can link this action to measures later.
                </p>
              )}

              {suggestedMeasures.length > 0 && selectedMeasureIds.length === 0 && (
                <div className="mt-2 pt-2 border-t border-gray-200">
                  <p className="text-xs text-gray-500">
                    Suggested measures for this strategy: {suggestedMeasures.map(m => m.name).join(', ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
