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
    const { measures } = body

    // Enforce max 2 measures + fidelity tick = 3 total
    if (measures.length > 3) {
      return NextResponse.json(
        { error: 'Maximum 2 progress measures (plus fidelity tick) allowed' },
        { status: 400 }
      )
    }

    // Get the plan for this case
    const plan = await prisma.plan.findUnique({
      where: { caseId },
    })

    if (!plan) {
      return NextResponse.json(
        { error: 'Plan not found. Please complete the plan step first.' },
        { status: 400 }
      )
    }

    // Delete existing measure plans
    await prisma.measurePlan.deleteMany({
      where: { planId: plan.id },
    })

    // Create new measure plans
    const created = await Promise.all(
      measures.map((m: { measureId: string; frequency: string }) =>
        prisma.measurePlan.create({
          data: {
            planId: plan.id,
            measureId: m.measureId,
            frequency: m.frequency,
          },
        })
      )
    )

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_MEASURES',
      details: { measuresCount: measures.length, measureIds: measures.map((m: { measureId: string }) => m.measureId) },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error('Failed to save measures:', error)
    return NextResponse.json(
      { error: 'Failed to save measures' },
      { status: 500 }
    )
  }
}
