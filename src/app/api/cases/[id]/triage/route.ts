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

    const triage = await prisma.safetyTriage.create({
      data: {
        caseId,
        immediateRisk: body.immediateRisk ?? false,
        weaponsOrSeriousHarm: body.weaponsOrSeriousHarm ?? false,
        missingEpisodes: body.missingEpisodes ?? false,
        safeguardingConcern: body.safeguardingConcern ?? false,
        notes: body.notes,
        outcome: body.outcome,
      },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_TRIAGE',
      details: { outcome: body.outcome },
    })

    return NextResponse.json(triage, { status: 201 })
  } catch (error) {
    console.error('Failed to create triage:', error)
    return NextResponse.json(
      { error: 'Failed to create triage' },
      { status: 500 }
    )
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    const { id: caseId } = await params
    const body = await request.json()

    const triage = await prisma.safetyTriage.update({
      where: { caseId },
      data: {
        immediateRisk: body.immediateRisk,
        weaponsOrSeriousHarm: body.weaponsOrSeriousHarm,
        missingEpisodes: body.missingEpisodes,
        safeguardingConcern: body.safeguardingConcern,
        notes: body.notes,
        outcome: body.outcome,
      },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_TRIAGE',
      details: { outcome: body.outcome },
    })

    return NextResponse.json(triage)
  } catch (error) {
    console.error('Failed to update triage:', error)
    return NextResponse.json(
      { error: 'Failed to update triage' },
      { status: 500 }
    )
  }
}
