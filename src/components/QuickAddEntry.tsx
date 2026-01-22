'use client'

import { useState } from 'react'
import { Button } from '@/components/ui'

interface Measure {
  id: string
  name: string
  type: 'NUMBER' | 'BOOLEAN'
  instructions: string
}

interface QuickAddEntryProps {
  measure: Measure
  frequency: string
  onSubmit: (value: number | string) => Promise<void>
  disabled?: boolean
}

export function QuickAddEntry({
  measure,
  frequency,
  onSubmit,
  disabled = false,
}: QuickAddEntryProps) {
  const [value, setValue] = useState<string>('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async () => {
    if (!value) return

    setSaving(true)
    try {
      if (measure.type === 'NUMBER') {
        await onSubmit(parseFloat(value))
      } else {
        await onSubmit(value)
      }
      setValue('')
    } finally {
      setSaving(false)
    }
  }

  const handleBooleanSelect = async (boolValue: 'yes' | 'no') => {
    setSaving(true)
    try {
      await onSubmit(boolValue)
    } finally {
      setSaving(false)
    }
  }

  // Quick number buttons for common measures
  const getQuickButtons = () => {
    if (measure.type === 'BOOLEAN') return null

    const id = measure.id
    if (id === 'MEAS_INCIDENT_COUNT') {
      return [0, 1, 2, 3, 4, 5]
    }
    if (id === 'MEAS_DISTRESS_RATING') {
      return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    }
    if (id === 'MEAS_RECOVERY_TIME') {
      return [5, 10, 15, 20, 30, 45, 60]
    }
    if (id === 'MEAS_ATTENDANCE_MINUTES') {
      return [30, 60, 90, 120, 180, 240, 300]
    }
    if (id === 'MEAS_ENGAGEMENT_SAMPLE') {
      return [0, 20, 40, 60, 80, 100]
    }
    if (id === 'MEAS_TASK_COMPLETION') {
      return [0, 25, 50, 75, 100]
    }
    return null
  }

  const quickButtons = getQuickButtons()

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-indigo-50 px-4 py-3 border-b border-indigo-100">
        <h3 className="font-semibold text-gray-900 text-sm">{measure.name}</h3>
        <p className="text-xs text-gray-500 mt-0.5">{frequency}</p>
      </div>

      {/* Input Area */}
      <div className="p-4">
        {measure.type === 'BOOLEAN' ? (
          // Large tap targets for Yes/No
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleBooleanSelect('yes')}
              disabled={disabled || saving}
              className={`
                py-6 rounded-xl text-lg font-semibold transition-all active:scale-95
                ${saving ? 'opacity-50' : ''}
                bg-green-50 border-2 border-green-200 text-green-700
                hover:bg-green-100 hover:border-green-300
                active:bg-green-200
              `}
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => handleBooleanSelect('no')}
              disabled={disabled || saving}
              className={`
                py-6 rounded-xl text-lg font-semibold transition-all active:scale-95
                ${saving ? 'opacity-50' : ''}
                bg-red-50 border-2 border-red-200 text-red-700
                hover:bg-red-100 hover:border-red-300
                active:bg-red-200
              `}
            >
              No
            </button>
          </div>
        ) : quickButtons ? (
          // Quick number buttons
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 justify-center">
              {quickButtons.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={async () => {
                    setSaving(true)
                    try {
                      await onSubmit(num)
                    } finally {
                      setSaving(false)
                    }
                  }}
                  disabled={disabled || saving}
                  className={`
                    min-w-[3rem] py-3 px-3 rounded-xl text-base font-semibold transition-all active:scale-95
                    ${saving ? 'opacity-50' : ''}
                    bg-gray-50 border-2 border-gray-200 text-gray-700
                    hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700
                    active:bg-indigo-100
                  `}
                >
                  {num}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Other value"
                disabled={disabled || saving}
                className="flex-1 px-4 py-3 border border-gray-300 rounded-xl text-base focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
              <Button
                onClick={handleSubmit}
                disabled={disabled || saving || !value}
                className="px-6"
              >
                {saving ? '...' : 'Add'}
              </Button>
            </div>
          </div>
        ) : (
          // Generic number input
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Enter value"
              disabled={disabled || saving}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-xl text-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
            <Button
              onClick={handleSubmit}
              disabled={disabled || saving || !value}
              className="px-6 py-3"
            >
              {saving ? '...' : 'Add'}
            </Button>
          </div>
        )}
      </div>

      {/* Instructions */}
      <div className="px-4 pb-3">
        <p className="text-xs text-gray-500">{measure.instructions}</p>
      </div>
    </div>
  )
}
