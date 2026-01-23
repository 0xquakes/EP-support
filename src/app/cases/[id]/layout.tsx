import { prisma } from '@/lib/db'
import { notFound } from 'next/navigation'
import { WorkflowStepper } from '@/components/WorkflowStepper'
import { Badge } from '@/components/ui'
import { PATHWAYS } from '@/lib/constants'
import Link from 'next/link'

interface CaseLayoutProps {
  children: React.ReactNode
  params: Promise<{ id: string }>
}

export default async function CaseLayout({ children, params }: CaseLayoutProps) {
  const { id } = await params

  const caseData = await prisma.case.findUnique({
    where: { id },
    include: {
      school: true,
      safetyTriage: true,
      consultation: true,
      hypotheses: true,
      plan: {
        include: {
          measures: true,
        },
      },
    },
  })

  if (!caseData) {
    notFound()
  }

  const completedSteps: string[] = []
  if (caseData.safetyTriage) completedSteps.push('triage')
  if (caseData.consultation) completedSteps.push('consult')
  if (caseData.hypotheses.length > 0) completedSteps.push('hypotheses')
  if (caseData.plan) completedSteps.push('plan')
  if (caseData.plan?.measures && caseData.plan.measures.length > 0) completedSteps.push('measures')

  const pathwayLabel = caseData.pathway
    ? PATHWAYS.find(p => p.id === caseData.pathway)?.label || caseData.pathway
    : null
  const isEscalated = caseData.safetyTriage?.outcome === 'STOP_ESCALATE'

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mb-2">
          <Link href="/cases" className="text-indigo-600 hover:text-indigo-800 text-sm">
            &larr; All Cases
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
            {caseData.pupilInitials} - {caseData.yearGroup}
          </h1>
          <div className="flex gap-2">
            {pathwayLabel && <Badge variant="info">{pathwayLabel}</Badge>}
            {isEscalated && <Badge variant="danger">Escalated</Badge>}
          </div>
        </div>
        <p className="text-gray-600 text-sm sm:text-base">{caseData.school?.name}</p>
        {caseData.keyAdults && (
          <p className="text-gray-500 text-sm mt-1">Key adults: {caseData.keyAdults}</p>
        )}
      </div>

      {isEscalated && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-800">
            <strong>Case Escalated:</strong> This case was marked for escalation during triage.
            Some workflow steps are restricted. You can generate a Safety Escalation export.
          </p>
        </div>
      )}

      <WorkflowStepper caseId={id} completedSteps={completedSteps} isEscalated={isEscalated} />

      {children}
    </div>
  )
}
