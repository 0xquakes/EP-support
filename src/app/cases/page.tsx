import Link from 'next/link'
import { prisma } from '@/lib/db'
import { Button, Card, CardContent, Badge } from '@/components/ui'
import { PATHWAYS, CASE_STATUSES } from '@/lib/constants'

export default async function CasesPage() {
  const cases = await prisma.case.findMany({
    include: {
      school: true,
    },
    orderBy: {
      updatedAt: 'desc',
    },
  })

  const getStatusBadge = (status: string) => {
    const statusConfig = CASE_STATUSES.find(s => s.id === status)
    const variantMap: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info'> = {
      IN_PROGRESS: 'warning',
      ACTIVE_PLAN: 'success',
      CLOSED: 'default',
    }
    return (
      <Badge variant={variantMap[status] || 'default'}>
        {statusConfig?.label || status}
      </Badge>
    )
  }

  const getPathwayLabel = (pathway: string | null) => {
    if (!pathway) return null
    return PATHWAYS.find(p => p.id === pathway)?.label || pathway
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cases</h1>
          <p className="text-gray-600 mt-1">Manage consultations and track progress</p>
        </div>
        <Link href="/cases/new">
          <Button>New Case</Button>
        </Link>
      </div>

      {cases.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl text-gray-400">+</span>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No cases yet</h3>
            <p className="text-gray-600 mb-4">Start your first consultation to help a pupil.</p>
            <Link href="/cases/new">
              <Button>Start New Case</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {cases.map((caseItem) => (
            <Link key={caseItem.id} href={`/cases/${caseItem.id}/triage`}>
              <Card className="hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer">
                <CardContent className="py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center">
                        <span className="text-indigo-600 font-semibold">
                          {caseItem.pupilInitials}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-900">
                          {caseItem.pupilInitials} - {caseItem.yearGroup}
                        </h3>
                        <p className="text-sm text-gray-500">
                          {caseItem.school?.name || 'No school'}
                          {getPathwayLabel(caseItem.pathway) && ` • ${getPathwayLabel(caseItem.pathway)}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {getStatusBadge(caseItem.status)}
                      <span className="text-sm text-gray-500">
                        {new Date(caseItem.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
