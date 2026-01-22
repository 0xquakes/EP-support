'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { WORKFLOW_STEPS } from '@/lib/constants'

interface WorkflowStepperProps {
  caseId: string
  completedSteps?: string[]
  isEscalated?: boolean
}

// Steps blocked when case is escalated
const BLOCKED_WHEN_ESCALATED = ['consult', 'hypotheses', 'plan', 'measures']

export function WorkflowStepper({ caseId, completedSteps = [], isEscalated = false }: WorkflowStepperProps) {
  const pathname = usePathname()

  const getCurrentStep = () => {
    for (const step of WORKFLOW_STEPS) {
      if (pathname.includes(`/${step.path}`)) {
        return step.id
      }
    }
    return 'triage'
  }

  const currentStep = getCurrentStep()
  const currentIndex = WORKFLOW_STEPS.findIndex(s => s.id === currentStep)

  return (
    <nav className="mb-8 overflow-x-auto">
      <ol className="flex items-center min-w-max">
        {WORKFLOW_STEPS.map((step, index) => {
          const isCompleted = completedSteps.includes(step.id)
          const isCurrent = step.id === currentStep
          const isPast = index < currentIndex
          const isBlocked = isEscalated && BLOCKED_WHEN_ESCALATED.includes(step.id)

          return (
            <li key={step.id} className="flex items-center">
              <Link
                href={`/cases/${caseId}/${step.path}`}
                className={`
                  flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors
                  ${isBlocked
                    ? 'text-gray-400 cursor-not-allowed'
                    : isCurrent
                      ? 'bg-indigo-100 text-indigo-700'
                      : isCompleted || isPast
                        ? 'text-green-700 hover:bg-green-50'
                        : 'text-gray-500 hover:bg-gray-100'
                  }
                `}
                onClick={isBlocked ? (e) => e.preventDefault() : undefined}
              >
                <span className={`
                  flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full text-xs
                  ${isBlocked
                    ? 'bg-gray-200 text-gray-400'
                    : isCurrent
                      ? 'bg-indigo-600 text-white'
                      : isCompleted || isPast
                        ? 'bg-green-600 text-white'
                        : 'bg-gray-300 text-gray-600'
                  }
                `}>
                  {isBlocked ? '×' : isCompleted || isPast ? '✓' : index + 1}
                </span>
                <span className="hidden sm:inline">{step.label}</span>
              </Link>
              {index < WORKFLOW_STEPS.length - 1 && (
                <div className={`
                  w-4 sm:w-8 h-0.5 mx-0.5 sm:mx-1
                  ${index < currentIndex && !isBlocked ? 'bg-green-600' : 'bg-gray-300'}
                `} />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
