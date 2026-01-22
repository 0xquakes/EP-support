import measuresData from '../../data/measures.json'

export interface Measure {
  id: string
  name: string
  type: 'NUMBER' | 'BOOLEAN'
  instructions: string
  frequencySuggestions: string[]
}

export interface MeasureEntry {
  id: string
  measureId: string
  valueNumber: number | null
  valueText: string | null
  occurredAt: string
  createdAt: string
}

export type TrendDirection = 'improving' | 'flat' | 'worsening' | 'insufficient_data'

export interface MeasureSummary {
  measureId: string
  measureName: string
  measureType: 'NUMBER' | 'BOOLEAN'
  entryCount: number
  direction: TrendDirection
  directionLabel: string
  firstWeekAvg: number | null
  secondWeekAvg: number | null
  percentChange: number | null
  fidelityRate: number | null // Only for MEAS_FIDELITY_TICK
  dataPoints: { date: string; value: number }[]
}

export function getAllMeasures(): Measure[] {
  return measuresData.measures as Measure[]
}

export function getMeasureById(id: string): Measure | undefined {
  return getAllMeasures().find(m => m.id === id)
}

export function getSuggestedMeasuresForStrategies(strategyIds: string[]): string[] {
  const common = ['MEAS_FIDELITY_TICK']

  if (strategyIds.some(id => id.includes('PHONICS') || id.includes('READING'))) {
    common.push('MEAS_CB_READING_FLUENCY')
  }
  if (strategyIds.some(id => id.includes('EBSA') || id.includes('TIMETABLE') || id.includes('MEET'))) {
    common.push('MEAS_ATTENDANCE_MINUTES', 'MEAS_DISTRESS_RATING')
  }
  if (strategyIds.some(id => id.includes('LOW_AROUSAL') || id.includes('SAFE_SPACE'))) {
    common.push('MEAS_INCIDENT_COUNT', 'MEAS_RECOVERY_TIME')
  }

  return [...new Set(common)]
}

export const FREQUENCY_OPTIONS = [
  { value: 'DAILY', label: 'Daily' },
  { value: '3X_PER_WEEK', label: '3x per week' },
  { value: '2X_PER_WEEK', label: '2x per week' },
  { value: 'WEEKLY', label: 'Weekly' },
]

// Measures where lower is better
const LOWER_IS_BETTER = [
  'MEAS_INCIDENT_COUNT',
  'MEAS_RECOVERY_TIME',
  'MEAS_DISTRESS_RATING',
]

// Threshold for determining direction (percentage change)
const IMPROVEMENT_THRESHOLD = 10 // 10% improvement needed
const WORSENING_THRESHOLD = 10 // 10% worsening needed

/**
 * Compute 2-week summary for a measure
 */
export function computeMeasureSummary(
  measureId: string,
  entries: MeasureEntry[],
  daysBack: number = 14
): MeasureSummary {
  const measure = getMeasureById(measureId)
  const now = new Date()
  const cutoffDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000)

  // Filter entries to the time window and this measure
  const relevantEntries = entries
    .filter(e => e.measureId === measureId)
    .filter(e => new Date(e.occurredAt) >= cutoffDate)
    .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime())

  // Convert entries to numeric values
  const dataPoints: { date: string; value: number }[] = relevantEntries
    .map(e => {
      let value: number
      if (measure?.type === 'BOOLEAN') {
        value = (e.valueText === 'yes' || e.valueText === 'true') ? 1 : 0
      } else {
        value = e.valueNumber ?? 0
      }
      return {
        date: new Date(e.occurredAt).toISOString().split('T')[0],
        value,
      }
    })

  // Split into first and second week
  const midpoint = new Date(now.getTime() - (daysBack / 2) * 24 * 60 * 60 * 1000)
  const firstWeekEntries = dataPoints.filter(d => new Date(d.date) < midpoint)
  const secondWeekEntries = dataPoints.filter(d => new Date(d.date) >= midpoint)

  // Calculate averages
  const firstWeekAvg = firstWeekEntries.length > 0
    ? firstWeekEntries.reduce((sum, d) => sum + d.value, 0) / firstWeekEntries.length
    : null

  const secondWeekAvg = secondWeekEntries.length > 0
    ? secondWeekEntries.reduce((sum, d) => sum + d.value, 0) / secondWeekEntries.length
    : null

  // Calculate percent change
  let percentChange: number | null = null
  if (firstWeekAvg !== null && secondWeekAvg !== null && firstWeekAvg !== 0) {
    percentChange = ((secondWeekAvg - firstWeekAvg) / Math.abs(firstWeekAvg)) * 100
  }

  // Determine direction
  let direction: TrendDirection = 'insufficient_data'
  let directionLabel = 'Insufficient data'

  if (dataPoints.length >= 3 && firstWeekAvg !== null && secondWeekAvg !== null) {
    const lowerIsBetter = LOWER_IS_BETTER.includes(measureId)

    if (percentChange !== null) {
      if (lowerIsBetter) {
        // For measures where lower is better
        if (percentChange <= -IMPROVEMENT_THRESHOLD) {
          direction = 'improving'
          directionLabel = 'Improving'
        } else if (percentChange >= WORSENING_THRESHOLD) {
          direction = 'worsening'
          directionLabel = 'Worsening'
        } else {
          direction = 'flat'
          directionLabel = 'Stable'
        }
      } else {
        // For measures where higher is better
        if (percentChange >= IMPROVEMENT_THRESHOLD) {
          direction = 'improving'
          directionLabel = 'Improving'
        } else if (percentChange <= -WORSENING_THRESHOLD) {
          direction = 'worsening'
          directionLabel = 'Worsening'
        } else {
          direction = 'flat'
          directionLabel = 'Stable'
        }
      }
    }
  }

  // Calculate fidelity rate for fidelity measure
  let fidelityRate: number | null = null
  if (measureId === 'MEAS_FIDELITY_TICK' && dataPoints.length > 0) {
    const yesCount = dataPoints.filter(d => d.value === 1).length
    fidelityRate = (yesCount / dataPoints.length) * 100
  }

  return {
    measureId,
    measureName: measure?.name || measureId,
    measureType: measure?.type || 'NUMBER',
    entryCount: dataPoints.length,
    direction,
    directionLabel,
    firstWeekAvg,
    secondWeekAvg,
    percentChange,
    fidelityRate,
    dataPoints,
  }
}

/**
 * Compute summaries for all measures in a plan
 */
export function computeAllMeasureSummaries(
  measureIds: string[],
  entries: MeasureEntry[],
  daysBack: number = 14
): MeasureSummary[] {
  return measureIds.map(id => computeMeasureSummary(id, entries, daysBack))
}

/**
 * Get trend data for last N days (for sparkline)
 * Returns array of values, one per day (null if no data)
 */
export function getTrendData(
  measureId: string,
  entries: MeasureEntry[],
  days: number = 14
): (number | null)[] {
  const measure = getMeasureById(measureId)
  const now = new Date()
  const result: (number | null)[] = []

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
    const dateStr = date.toISOString().split('T')[0]

    // Find entries for this date
    const dayEntries = entries.filter(e => {
      const entryDate = new Date(e.occurredAt).toISOString().split('T')[0]
      return e.measureId === measureId && entryDate === dateStr
    })

    if (dayEntries.length === 0) {
      result.push(null)
    } else {
      // Average if multiple entries
      let total = 0
      for (const entry of dayEntries) {
        if (measure?.type === 'BOOLEAN') {
          total += (entry.valueText === 'yes' || entry.valueText === 'true') ? 1 : 0
        } else {
          total += entry.valueNumber ?? 0
        }
      }
      result.push(total / dayEntries.length)
    }
  }

  return result
}
