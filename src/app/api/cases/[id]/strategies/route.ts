import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getStrategiesForContext } from '@/lib/strategies'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params

    const caseData = await prisma.case.findUnique({
      where: { id: caseId },
      include: {
        hypotheses: true,
      },
    })

    if (!caseData) {
      return NextResponse.json(
        { error: 'Case not found' },
        { status: 404 }
      )
    }

    const hypothesisIds = caseData.hypotheses.map(h => h.hypothesisId)
    // Now hypothesis-driven only (pathway is optional/legacy)
    const strategies = getStrategiesForContext(hypothesisIds, caseData.pathway ?? undefined)

    return NextResponse.json(strategies)
  } catch (error) {
    console.error('Failed to get strategies:', error)
    return NextResponse.json(
      { error: 'Failed to get strategies' },
      { status: 500 }
    )
  }
}
