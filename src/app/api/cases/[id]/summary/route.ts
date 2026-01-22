import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { computeAllMeasureSummaries, MeasureEntry } from '@/lib/measures'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params

    // Get case with plan and measures
    const caseData = await prisma.case.findUnique({
      where: { id: caseId },
      include: {
        plan: {
          include: {
            measures: true,
          },
        },
      },
    })

    if (!caseData) {
      return NextResponse.json({ error: 'Case not found' }, { status: 404 })
    }

    if (!caseData.plan?.measures) {
      return NextResponse.json({ summaries: [], overallFidelity: null })
    }

    // Get entries for the last 14 days
    const entries = await prisma.measureEntry.findMany({
      where: { caseId },
      orderBy: { occurredAt: 'desc' },
    })

    // Convert to the expected format
    const formattedEntries: MeasureEntry[] = entries.map(e => ({
      id: e.id,
      measureId: e.measureId,
      valueNumber: e.valueNumber,
      valueText: e.valueText,
      occurredAt: e.occurredAt.toISOString(),
      createdAt: e.createdAt.toISOString(),
    }))

    // Compute summaries
    const measureIds = caseData.plan.measures.map(m => m.measureId)
    const summaries = computeAllMeasureSummaries(measureIds, formattedEntries, 14)

    // Calculate overall fidelity rate
    const fidelitySummary = summaries.find(s => s.measureId === 'MEAS_FIDELITY_TICK')
    const overallFidelity = fidelitySummary?.fidelityRate ?? null

    return NextResponse.json({
      summaries,
      overallFidelity,
      totalEntries: entries.length,
    })
  } catch (error) {
    console.error('Failed to get summary:', error)
    return NextResponse.json(
      { error: 'Failed to get summary' },
      { status: 500 }
    )
  }
}
