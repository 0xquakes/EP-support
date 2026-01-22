'use client'

import { useState } from 'react'
import { Textarea, Input, Select } from './ui'

interface Option {
  id: string
  label: string
}

interface Question {
  id: string
  prompt: string
  type: 'textarea' | 'text' | 'number' | 'radio' | 'multiselect' | 'select'
  required?: boolean
  helpText?: string
  options?: Option[]
  min?: number
  max?: number
}

interface Section {
  id: string
  title: string
  questions: Question[]
}

interface DynamicFormProps {
  sections: Section[]
  values: Record<string, unknown>
  onChange: (id: string, value: unknown) => void
  errors?: Record<string, string>
}

export function DynamicForm({ sections, values, onChange, errors = {} }: DynamicFormProps) {
  return (
    <div className="space-y-8">
      {sections.map((section) => (
        <div key={section.id} className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900 border-b pb-2">
            {section.title}
          </h3>
          <div className="space-y-6">
            {section.questions.map((question) => (
              <QuestionField
                key={question.id}
                question={question}
                value={values[question.id]}
                onChange={(value) => onChange(question.id, value)}
                error={errors[question.id]}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

interface QuestionFieldProps {
  question: Question
  value: unknown
  onChange: (value: unknown) => void
  error?: string
}

function QuestionField({ question, value, onChange, error }: QuestionFieldProps) {
  const { id, prompt, type, required, helpText, options } = question

  const baseClasses = error ? 'border-red-300' : ''

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {prompt}
        {required && <span className="text-red-500 ml-1">*</span>}
      </label>

      {helpText && (
        <p className="text-sm text-gray-500">{helpText}</p>
      )}

      {type === 'textarea' && (
        <textarea
          id={id}
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 ${baseClasses}`}
        />
      )}

      {type === 'text' && (
        <input
          type="text"
          id={id}
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 ${baseClasses}`}
        />
      )}

      {type === 'number' && (
        <input
          type="number"
          id={id}
          value={(value as number) ?? ''}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 ${baseClasses}`}
        />
      )}

      {type === 'select' && options && (
        <select
          id={id}
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 ${baseClasses}`}
        >
          <option value="">Select...</option>
          {options.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      )}

      {type === 'radio' && options && (
        <div className="space-y-2">
          {options.map((opt) => (
            <label
              key={opt.id}
              className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-gray-300 cursor-pointer"
            >
              <input
                type="radio"
                name={id}
                value={opt.id}
                checked={value === opt.id}
                onChange={() => onChange(opt.id)}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-sm text-gray-700">{opt.label}</span>
            </label>
          ))}
        </div>
      )}

      {type === 'multiselect' && options && (
        <div className="space-y-2">
          {options.map((opt) => {
            const selected = Array.isArray(value) ? value : []
            const isChecked = selected.includes(opt.id)
            return (
              <label
                key={opt.id}
                className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-gray-300 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => {
                    if (isChecked) {
                      onChange(selected.filter((s: string) => s !== opt.id))
                    } else {
                      onChange([...selected, opt.id])
                    }
                  }}
                  className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-sm text-gray-700">{opt.label}</span>
              </label>
            )
          })}
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

// Helper to validate form
export function validateForm(
  sections: Section[],
  values: Record<string, unknown>
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {}

  for (const section of sections) {
    for (const question of section.questions) {
      if (question.required) {
        const value = values[question.id]
        if (
          value === undefined ||
          value === null ||
          value === '' ||
          (Array.isArray(value) && value.length === 0)
        ) {
          errors[question.id] = 'This field is required'
        }
      }
    }
  }

  return { valid: Object.keys(errors).length === 0, errors }
}
