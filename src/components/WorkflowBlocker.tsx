'use client'

import Link from 'next/link'
import { Card, CardContent, Button } from './ui'

interface WorkflowBlockerProps {
  caseId: string
  type: 'escalated' | 'incomplete'
  step?: string
  requiredStep?: string
}

export function WorkflowBlocker({ caseId, type, step, requiredStep }: WorkflowBlockerProps) {
  if (type === 'escalated') {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardContent className="py-8 text-center">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-red-900 mb-2">Case Escalated</h3>
          <p className="text-red-700 mb-4">
            This case has been marked as needing escalation during safety triage.
            The {step} step is not available for escalated cases.
          </p>
          <p className="text-sm text-red-600 mb-6">
            You can generate a Safety Escalation export to document the concerns.
          </p>
          <div className="flex justify-center gap-4">
            <Link href={`/cases/${caseId}/export`}>
              <Button variant="danger">Go to Export</Button>
            </Link>
            <Link href={`/cases/${caseId}/triage`}>
              <Button variant="secondary">Review Triage</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-amber-200 bg-amber-50">
      <CardContent className="py-8 text-center">
        <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m0-6v.01M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9-4.03-9-9-9z" />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-amber-900 mb-2">Step Not Available Yet</h3>
        <p className="text-amber-700 mb-6">
          Please complete the <strong>{requiredStep}</strong> step before continuing to {step}.
        </p>
        <Link href={`/cases/${caseId}/${requiredStep?.toLowerCase().replace(' ', '')}`}>
          <Button>Go to {requiredStep}</Button>
        </Link>
      </CardContent>
    </Card>
  )
}
