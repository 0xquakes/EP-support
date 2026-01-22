'use client'

import { useMemo } from 'react'

interface SparklineProps {
  data: (number | null)[]
  width?: number
  height?: number
  color?: string
  showDots?: boolean
  lowerIsBetter?: boolean
}

export function Sparkline({
  data,
  width = 120,
  height = 32,
  color = '#6366f1',
  showDots = true,
  lowerIsBetter = false,
}: SparklineProps) {
  const { path, dots, trend } = useMemo(() => {
    // Filter out null values for calculations
    const validData = data.map((v, i) => ({ value: v, index: i })).filter(d => d.value !== null) as { value: number; index: number }[]

    if (validData.length < 2) {
      return { path: '', dots: [], trend: 'flat' }
    }

    // Calculate min/max for scaling
    const values = validData.map(d => d.value)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const range = max - min || 1

    // Padding
    const padding = 4
    const chartWidth = width - padding * 2
    const chartHeight = height - padding * 2

    // Scale functions
    const xScale = (index: number) => padding + (index / (data.length - 1)) * chartWidth
    const yScale = (value: number) => padding + chartHeight - ((value - min) / range) * chartHeight

    // Build path
    const pathPoints: string[] = []
    let lastX = 0
    let lastY = 0

    validData.forEach((d, i) => {
      const x = xScale(d.index)
      const y = yScale(d.value)

      if (i === 0) {
        pathPoints.push(`M ${x} ${y}`)
      } else {
        pathPoints.push(`L ${x} ${y}`)
      }

      lastX = x
      lastY = y
    })

    // Calculate trend
    const firstHalf = validData.slice(0, Math.ceil(validData.length / 2))
    const secondHalf = validData.slice(Math.ceil(validData.length / 2))

    const firstAvg = firstHalf.reduce((sum, d) => sum + d.value, 0) / firstHalf.length
    const secondAvg = secondHalf.reduce((sum, d) => sum + d.value, 0) / secondHalf.length

    let trend: 'up' | 'down' | 'flat' = 'flat'
    const change = ((secondAvg - firstAvg) / Math.abs(firstAvg || 1)) * 100

    if (Math.abs(change) >= 10) {
      trend = change > 0 ? 'up' : 'down'
    }

    // Generate dots for valid data points
    const dots = validData.map(d => ({
      x: xScale(d.index),
      y: yScale(d.value),
    }))

    return { path: pathPoints.join(' '), dots, trend }
  }, [data, width, height])

  // Determine color based on trend
  const getTrendColor = () => {
    if (trend === 'flat') return color
    const isImproving = lowerIsBetter ? trend === 'down' : trend === 'up'
    return isImproving ? '#22c55e' : '#ef4444'
  }

  const lineColor = getTrendColor()

  if (data.filter(d => d !== null).length < 2) {
    return (
      <div
        style={{ width, height }}
        className="flex items-center justify-center text-xs text-gray-400"
      >
        No data
      </div>
    )
  }

  return (
    <svg width={width} height={height} className="overflow-visible">
      {/* Line */}
      <path
        d={path}
        fill="none"
        stroke={lineColor}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Dots */}
      {showDots && dots.map((dot, i) => (
        <circle
          key={i}
          cx={dot.x}
          cy={dot.y}
          r={2}
          fill={lineColor}
        />
      ))}
    </svg>
  )
}

interface TrendBadgeProps {
  direction: 'improving' | 'flat' | 'worsening' | 'insufficient_data'
  label: string
}

export function TrendBadge({ direction, label }: TrendBadgeProps) {
  const getStyles = () => {
    switch (direction) {
      case 'improving':
        return 'bg-green-100 text-green-800 border-green-200'
      case 'worsening':
        return 'bg-red-100 text-red-800 border-red-200'
      case 'flat':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-50 text-gray-500 border-gray-200'
    }
  }

  const getIcon = () => {
    switch (direction) {
      case 'improving':
        return (
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
        )
      case 'worsening':
        return (
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        )
      case 'flat':
        return (
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14" />
          </svg>
        )
      default:
        return (
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )
    }
  }

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border ${getStyles()}`}>
      {getIcon()}
      {label}
    </span>
  )
}
