import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: caseId } = await params

    const entries = await prisma.measureEntry.findMany({
      where: { caseId },
      orderBy: { occurredAt: 'desc' },
      take: 100,
    })

    return NextResponse.json(entries)
  } catch (error) {
    console.error('Failed to fetch entries:', error)
    return NextResponse.json(
      { error: 'Failed to fetch entries' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    const { id: caseId } = await params
    const body = await request.json()
    const { measureId, valueNumber, valueText, occurredAt } = body

    // Validate required fields
    if (!measureId || !occurredAt) {
      return NextResponse.json(
        { error: 'measureId and occurredAt are required' },
        { status: 400 }
      )
    }

    // Verify this measure is part of the case's plan
    const plan = await prisma.plan.findUnique({
      where: { caseId },
      include: { measures: true },
    })

    if (!plan) {
      return NextResponse.json(
        { error: 'No plan found for this case' },
        { status: 400 }
      )
    }

    const isMeasureInPlan = plan.measures.some(m => m.measureId === measureId)
    if (!isMeasureInPlan) {
      return NextResponse.json(
        { error: 'This measure is not part of the case plan' },
        { status: 400 }
      )
    }

    const entry = await prisma.measureEntry.create({
      data: {
        caseId,
        measureId,
        valueNumber: valueNumber !== undefined ? parseFloat(valueNumber) : null,
        valueText: valueText || null,
        occurredAt: new Date(occurredAt),
        createdById: session?.user?.id,
      },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'ADD_MEASURE_ENTRY',
      details: { measureId, entryId: entry.id },
    })

    return NextResponse.json(entry, { status: 201 })
  } catch (error) {
    console.error('Failed to create entry:', error)
    return NextResponse.json(
      { error: 'Failed to create entry' },
      { status: 500 }
    )
  }
}
