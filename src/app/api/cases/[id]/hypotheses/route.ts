import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    const { id: caseId } = await params
    const body = await request.json()
    const { hypotheses } = body

    // Enforce max 2 hypotheses
    if (hypotheses.length > 2) {
      return NextResponse.json(
        { error: 'Maximum 2 hypotheses allowed' },
        { status: 400 }
      )
    }

    // Delete existing hypotheses for this case
    await prisma.hypothesisSelection.deleteMany({
      where: { caseId },
    })

    // Create new hypotheses
    const created = await Promise.all(
      hypotheses.map((h: { hypothesisId: string; rationale: string }) =>
        prisma.hypothesisSelection.create({
          data: {
            caseId,
            hypothesisId: h.hypothesisId,
            rationale: h.rationale,
          },
        })
      )
    )

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_HYPOTHESES',
      details: { hypothesesCount: hypotheses.length, hypothesisIds: hypotheses.map((h: { hypothesisId: string }) => h.hypothesisId) },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error('Failed to save hypotheses:', error)
    return NextResponse.json(
      { error: 'Failed to save hypotheses' },
      { status: 500 }
    )
  }
}
