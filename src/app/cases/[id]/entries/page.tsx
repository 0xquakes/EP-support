'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Button, Card, CardHeader, CardContent, Badge } from '@/components/ui'
import { WorkflowBlocker } from '@/components/WorkflowBlocker'
import { QuickAddEntry } from '@/components/QuickAddEntry'
import { Sparkline, TrendBadge } from '@/components/Sparkline'
import {
  FREQUENCY_OPTIONS,
  MeasureEntry,
  MeasureSummary,
  computeMeasureSummary,
  getTrendData,
} from '@/lib/measures'

interface Measure {
  id: string
  name: string
  type: 'NUMBER' | 'BOOLEAN'
  instructions: string
  frequencySuggestions: string[]
}

interface MeasurePlan {
  measureId: string
  frequency: string
}

interface CaseData {
  safetyTriage?: { outcome: string } | null
  plan?: { id: string; measures?: MeasurePlan[] } | null
}

type ViewMode = 'quick' | 'history' | 'summary'

// Measures where lower is better (for sparkline coloring)
const LOWER_IS_BETTER = [
  'MEAS_INCIDENT_COUNT',
  'MEAS_RECOVERY_TIME',
  'MEAS_DISTRESS_RATING',
]

export default function EntriesPage() {
  const router = useRouter()
  const params = useParams()
  const caseId = params.id as string

  const [loading, setLoading] = useState(true)
  const [caseData, setCaseData] = useState<CaseData | null>(null)
  const [measures, setMeasures] = useState<Measure[]>([])
  const [entries, setEntries] = useState<MeasureEntry[]>([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('quick')

  const fetchEntries = async () => {
    const res = await fetch(`/api/cases/${caseId}/entries`)
    const data = await res.json()
    setEntries(Array.isArray(data) ? data : [])
  }

  useEffect(() => {
    Promise.all([
      fetch(`/api/cases/${caseId}`).then(res => res.json()),
      fetch('/api/measures').then(res => res.json()),
      fetch(`/api/cases/${caseId}/entries`).then(res => res.json())
    ])
      .then(([caseJson, measuresData, entriesData]) => {
        setCaseData(caseJson)
        setMeasures(measuresData)
        setEntries(Array.isArray(entriesData) ? entriesData : [])
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [caseId])

  const getMeasureInfo = (measureId: string): Measure | undefined => {
    return measures.find(m => m.id === measureId)
  }

  const getFrequencyLabel = (value: string): string => {
    return FREQUENCY_OPTIONS.find(f => f.value === value)?.label || value
  }

  const handleAddEntry = async (measureId: string, value: number | string) => {
    setError('')
    setSuccess('')

    const measure = getMeasureInfo(measureId)
    const today = new Date().toISOString().split('T')[0]

    try {
      const payload: {
        measureId: string
        occurredAt: string
        valueNumber?: number
        valueText?: string
      } = {
        measureId,
        occurredAt: today,
      }

      if (typeof value === 'number') {
        payload.valueNumber = value
      } else {
        payload.valueText = value
      }

      const res = await fetch(`/api/cases/${caseId}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) throw new Error('Failed to save entry')

      const newEntry = await res.json()
      setEntries(prev => [newEntry, ...prev])
      setSuccess(`Recorded for ${measure?.name}`)
      setTimeout(() => setSuccess(''), 2000)
    } catch (err) {
      console.error(err)
      setError('Failed to save. Try again.')
      setTimeout(() => setError(''), 3000)
    }
  }

  // Compute summaries for all measures
  const summaries = useMemo<MeasureSummary[]>(() => {
    if (!caseData?.plan?.measures) return []
    return caseData.plan.measures.map(mp =>
      computeMeasureSummary(mp.measureId, entries, 14)
    )
  }, [caseData?.plan?.measures, entries])

  const formatDate = (dateStr: string): string => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  }

  const formatValue = (entry: MeasureEntry, measure: Measure | undefined): string => {
    if (measure?.type === 'BOOLEAN') {
      return entry.valueText === 'yes' || entry.valueText === 'true' ? 'Yes' : 'No'
    }
    return entry.valueNumber?.toString() || entry.valueText || '-'
  }

  if (loading) {
    return <div className="text-center py-12 text-gray-500">Loading...</div>
  }

  if (!caseData?.plan?.measures || caseData.plan.measures.length === 0) {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="incomplete"
        step="Entries"
        requiredStep="Measures"
      />
    )
  }

  if (caseData?.safetyTriage?.outcome === 'STOP_ESCALATE') {
    return (
      <WorkflowBlocker
        caseId={caseId}
        type="escalated"
        step="Entries"
      />
    )
  }

  const planMeasures = caseData.plan.measures

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Track Progress</h2>
          <p className="text-sm text-gray-600">
            {viewMode === 'quick' ? 'Tap to record today\'s data' : viewMode === 'summary' ? '14-day summary' : 'Recent entries'}
          </p>
        </div>
      </div>

      {/* Feedback Messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-2 rounded-lg text-sm">
          {success}
        </div>
      )}

      {/* View Mode Tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => setViewMode('quick')}
          className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors ${
            viewMode === 'quick'
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Quick Add
        </button>
        <button
          type="button"
          onClick={() => setViewMode('summary')}
          className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors ${
            viewMode === 'summary'
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Trends
        </button>
        <button
          type="button"
          onClick={() => setViewMode('history')}
          className={`flex-1 py-2 px-3 text-sm font-medium rounded-md transition-colors ${
            viewMode === 'history'
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          History
        </button>
      </div>

      {/* Quick Add View - Mobile Optimized */}
      {viewMode === 'quick' && (
        <div className="space-y-4">
          {planMeasures.map((mp) => {
            const measure = getMeasureInfo(mp.measureId)
            if (!measure) return null

            return (
              <QuickAddEntry
                key={mp.measureId}
                measure={measure}
                frequency={getFrequencyLabel(mp.frequency)}
                onSubmit={(value) => handleAddEntry(mp.measureId, value)}
              />
            )
          })}
        </div>
      )}

      {/* Summary/Trends View */}
      {viewMode === 'summary' && (
        <div className="space-y-4">
          {summaries.map((summary) => {
            const measure = getMeasureInfo(summary.measureId)
            const trendData = getTrendData(summary.measureId, entries, 14)
            const lowerIsBetter = LOWER_IS_BETTER.includes(summary.measureId)

            return (
              <Card key={summary.measureId}>
                <CardContent className="py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-gray-900">{summary.measureName}</h3>
                        <TrendBadge direction={summary.direction} label={summary.directionLabel} />
                      </div>

                      <div className="mt-3 flex items-center gap-4">
                        <Sparkline
                          data={trendData}
                          width={140}
                          height={40}
                          lowerIsBetter={lowerIsBetter}
                        />
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        <div>
                          <span className="text-gray-500">Entries:</span>
                          <span className="ml-1 font-medium">{summary.entryCount}</span>
                        </div>
                        {summary.fidelityRate !== null && (
                          <div>
                            <span className="text-gray-500">Fidelity:</span>
                            <span className={`ml-1 font-medium ${
                              summary.fidelityRate >= 80 ? 'text-green-600' :
                              summary.fidelityRate >= 60 ? 'text-yellow-600' : 'text-red-600'
                            }`}>
                              {summary.fidelityRate.toFixed(0)}%
                            </span>
                          </div>
                        )}
                        {summary.firstWeekAvg !== null && summary.measureType === 'NUMBER' && (
                          <>
                            <div>
                              <span className="text-gray-500">Week 1 avg:</span>
                              <span className="ml-1 font-medium">{summary.firstWeekAvg.toFixed(1)}</span>
                            </div>
                            <div>
                              <span className="text-gray-500">Week 2 avg:</span>
                              <span className="ml-1 font-medium">{summary.secondWeekAvg?.toFixed(1) || '-'}</span>
                            </div>
                          </>
                        )}
                        {summary.percentChange !== null && summary.measureType === 'NUMBER' && (
                          <div className="col-span-2">
                            <span className="text-gray-500">Change:</span>
                            <span className={`ml-1 font-medium ${
                              (lowerIsBetter ? summary.percentChange < 0 : summary.percentChange > 0)
                                ? 'text-green-600'
                                : summary.percentChange === 0 ? 'text-gray-600' : 'text-red-600'
                            }`}>
                              {summary.percentChange > 0 ? '+' : ''}{summary.percentChange.toFixed(0)}%
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}

          {summaries.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              No measures configured yet.
            </div>
          )}
        </div>
      )}

      {/* History View */}
      {viewMode === 'history' && (
        <div className="space-y-4">
          {planMeasures.map((mp) => {
            const measure = getMeasureInfo(mp.measureId)
            const measureEntries = entries
              .filter(e => e.measureId === mp.measureId)
              .slice(0, 14)

            if (!measure) return null

            return (
              <Card key={mp.measureId}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-gray-900">{measure.name}</h3>
                    <Badge variant="default">{getFrequencyLabel(mp.frequency)}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  {measureEntries.length > 0 ? (
                    <div className="space-y-1">
                      {measureEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0"
                        >
                          <span className="text-sm text-gray-600">
                            {formatDate(entry.occurredAt)}
                          </span>
                          <span className={`text-sm font-medium ${
                            measure.type === 'BOOLEAN'
                              ? (entry.valueText === 'yes' || entry.valueText === 'true')
                                ? 'text-green-600'
                                : 'text-red-600'
                              : 'text-gray-900'
                          }`}>
                            {formatValue(entry, measure)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic py-2">
                      No entries yet
                    </p>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Navigation */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              variant="secondary"
              onClick={() => router.push(`/cases/${caseId}/export`)}
              className="flex-1"
            >
              Export Documents
            </Button>
            <Button
              onClick={() => router.push(`/cases/${caseId}`)}
              className="flex-1"
            >
              Case Overview
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
