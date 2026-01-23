'use client'

import { useState, useMemo } from 'react'
import { Card, CardContent, Badge, Input, Select } from '@/components/ui'
import { Strategy, filterStrategies, StrategyFilters } from '@/lib/strategies'
import { PATHWAYS, HYPOTHESES } from '@/lib/constants'

interface StrategyBrowserProps {
  strategies: Strategy[]
  selectedIds: string[]
  onSelect: (strategy: Strategy) => void
  maxSelections?: number
  presetPathway?: string
  presetHypotheses?: string[]
}

export function StrategyBrowser({
  strategies,
  selectedIds,
  onSelect,
  maxSelections = 3,
  presetPathway,
  presetHypotheses = [],
}: StrategyBrowserProps) {
  const [filters, setFilters] = useState<StrategyFilters>({
    pathway: presetPathway,
    hypotheses: presetHypotheses,
    effort: undefined,
    searchTerm: '',
  })
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const filteredStrategies = useMemo(() => {
    return filterStrategies(filters)
  }, [filters])

  const updateFilter = (key: keyof StrategyFilters, value: string | string[] | undefined) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const toggleHypothesisFilter = (hypothesisId: string) => {
    setFilters(prev => {
      const current = prev.hypotheses || []
      const updated = current.includes(hypothesisId)
        ? current.filter(h => h !== hypothesisId)
        : [...current, hypothesisId]
      return { ...prev, hypotheses: updated }
    })
  }

  const getEffortBadgeVariant = (effort: string): 'success' | 'warning' | 'danger' => {
    switch (effort) {
      case 'LOW': return 'success'
      case 'MEDIUM': return 'warning'
      case 'HIGH': return 'danger'
      default: return 'warning'
    }
  }

  const canSelect = selectedIds.length < maxSelections

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card>
        <CardContent className="pt-4">
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Pathway
                </label>
                <Select
                  id="pathway-filter"
                  value={filters.pathway || ''}
                  onChange={(e) => updateFilter('pathway', e.target.value || undefined)}
                  options={[
                    { value: '', label: 'All pathways' },
                    ...PATHWAYS.map(p => ({ value: p.id, label: p.label })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Effort Level
                </label>
                <Select
                  id="effort-filter"
                  value={filters.effort || ''}
                  onChange={(e) => updateFilter('effort', e.target.value || undefined)}
                  options={[
                    { value: '', label: 'All effort levels' },
                    { value: 'LOW', label: 'Low effort' },
                    { value: 'MEDIUM', label: 'Medium effort' },
                    { value: 'HIGH', label: 'High effort' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Search
              </label>
              <Input
                type="text"
                placeholder="Search strategies..."
                value={filters.searchTerm || ''}
                onChange={(e) => updateFilter('searchTerm', e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Hypothesis Tags
              </label>
              <div className="flex flex-wrap gap-2">
                {HYPOTHESES.map(h => {
                  const isActive = filters.hypotheses?.includes(h.id)
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHypothesisFilter(h.id)}
                      className={`
                        px-3 py-1 text-xs rounded-full border transition-colors
                        ${isActive
                          ? 'bg-indigo-100 border-indigo-500 text-indigo-700'
                          : 'bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100'
                        }
                      `}
                    >
                      {h.label.split(' (')[0]}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      <div className="text-sm text-gray-500 mb-2">
        {filteredStrategies.length} strateg{filteredStrategies.length === 1 ? 'y' : 'ies'} found
        {selectedIds.length > 0 && ` • ${selectedIds.length}/${maxSelections} selected`}
      </div>

      <div className="space-y-3">
        {filteredStrategies.map((strategy) => {
          const isSelected = selectedIds.includes(strategy.id)
          const isExpanded = expandedId === strategy.id

          return (
            <div
              key={strategy.id}
              className={`
                rounded-lg border-2 transition-colors
                ${isSelected
                  ? 'border-indigo-500 bg-indigo-50'
                  : 'border-gray-200 bg-white'
                }
              `}
            >
              <div className="p-4">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onSelect(strategy)}
                    disabled={!isSelected && !canSelect}
                    className={`
                      mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors
                      ${isSelected
                        ? 'bg-indigo-600 border-indigo-600'
                        : canSelect
                          ? 'border-gray-300 hover:border-indigo-400'
                          : 'border-gray-200 bg-gray-100 cursor-not-allowed'
                      }
                    `}
                  >
                    {isSelected && (
                      <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-medium text-gray-900">{strategy.name}</span>
                      <Badge variant={getEffortBadgeVariant(strategy.effort)}>
                        {strategy.effort}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-600">{strategy.description}</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {strategy.hypotheses.slice(0, 3).map(h => (
                        <span
                          key={h}
                          className="px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded"
                        >
                          {HYPOTHESES.find(hyp => hyp.id === h)?.label.split(' (')[0] || h}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : strategy.id)}
                    className="text-indigo-600 text-sm hover:underline flex-shrink-0"
                  >
                    {isExpanded ? 'Hide' : 'Details'}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="px-4 pb-4 border-t border-gray-200 pt-4 ml-8 space-y-4">
                  {/* Why It Helps */}
                  {strategy.whyItHelps && (
                    <div className="bg-green-50 border-l-4 border-green-500 p-3 rounded-r">
                      <h4 className="font-medium text-sm text-green-800 mb-1">Why this helps</h4>
                      <p className="text-sm text-green-700">{strategy.whyItHelps}</p>
                    </div>
                  )}

                  {/* What To Expect */}
                  {strategy.whatToExpect && (
                    <div className="bg-blue-50 border-l-4 border-blue-500 p-3 rounded-r">
                      <h4 className="font-medium text-sm text-blue-800 mb-1">What to expect</h4>
                      <p className="text-sm text-blue-700">{strategy.whatToExpect}</p>
                    </div>
                  )}

                  {/* How To Introduce */}
                  {strategy.howToIntroduce && (
                    <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded-r">
                      <h4 className="font-medium text-sm text-amber-800 mb-1">How to introduce positively</h4>
                      <p className="text-sm text-amber-700">{strategy.howToIntroduce}</p>
                    </div>
                  )}

                  <div>
                    <h4 className="font-medium text-sm text-gray-900 mb-2">How to implement:</h4>
                    <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                      {strategy.howTo.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  </div>

                  {strategy.scriptTemplates.length > 0 && (
                    <div>
                      <h4 className="font-medium text-sm text-gray-900 mb-2">Script templates:</h4>
                      <div className="space-y-2">
                        {strategy.scriptTemplates.map((script, i) => (
                          <p key={i} className="text-sm text-gray-600 italic bg-gray-50 p-2 rounded">
                            &ldquo;{script}&rdquo;
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {strategy.pitfalls.length > 0 && (
                    <div>
                      <h4 className="font-medium text-sm text-gray-900 mb-2">Pitfalls to avoid:</h4>
                      <ul className="list-disc list-inside text-sm text-amber-700 space-y-1">
                        {strategy.pitfalls.map((pitfall, i) => (
                          <li key={i}>{pitfall}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {strategy.contraindications.length > 0 && (
                    <div>
                      <h4 className="font-medium text-sm text-gray-900 mb-2">Contraindications:</h4>
                      <ul className="list-disc list-inside text-sm text-red-600 space-y-1">
                        {strategy.contraindications.map((contra, i) => (
                          <li key={i}>{contra}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {filteredStrategies.length === 0 && (
          <div className="text-center py-8 text-gray-500">
            No strategies match your filters. Try adjusting the criteria.
          </div>
        )}
      </div>
    </div>
  )
}
