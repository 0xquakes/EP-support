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

    // Build pathwaySpecific with import metadata if present
    // Note: We intentionally do NOT store raw pasted text (GDPR compliance)
    // Only the extraction method is recorded, not the source content
    const pathwaySpecific = body.pathwaySpecific ? { ...body.pathwaySpecific } : {}
    if (body.importedFrom) {
      pathwaySpecific._importedFrom = body.importedFrom
    }

    const consultation = await prisma.consultation.upsert({
      where: { caseId },
      create: {
        caseId,
        strengths: body.strengths,
        twoWeekGoal: body.twoWeekGoal,
        presentingConcern: body.presentingConcern,
        contextTriggers: body.contextTriggers,
        earlySigns: body.earlySigns,
        adultResponses: body.adultResponses,
        whatHelps: body.whatHelps,
        whenOk: body.whenOk,
        whatTriedAlready: body.whatTriedAlready,
        unmetNeedChecks: body.unmetNeedChecks,
        pathwaySpecific,
      },
      update: {
        strengths: body.strengths,
        twoWeekGoal: body.twoWeekGoal,
        presentingConcern: body.presentingConcern,
        contextTriggers: body.contextTriggers,
        earlySigns: body.earlySigns,
        adultResponses: body.adultResponses,
        whatHelps: body.whatHelps,
        whenOk: body.whenOk,
        whatTriedAlready: body.whatTriedAlready,
        unmetNeedChecks: body.unmetNeedChecks,
        pathwaySpecific,
      },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_CONSULT',
      details: { created: true },
    })

    return NextResponse.json(consultation, { status: 201 })
  } catch (error) {
    console.error('Failed to create consultation:', error)
    return NextResponse.json(
      { error: 'Failed to create consultation' },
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

    // Build pathwaySpecific with import metadata if present
    // Note: We intentionally do NOT store raw pasted text (GDPR compliance)
    const pathwaySpecific = body.pathwaySpecific ? { ...body.pathwaySpecific } : undefined
    if (pathwaySpecific && body.importedFrom) {
      pathwaySpecific._importedFrom = body.importedFrom
    }

    const consultation = await prisma.consultation.update({
      where: { caseId },
      data: {
        strengths: body.strengths,
        twoWeekGoal: body.twoWeekGoal,
        presentingConcern: body.presentingConcern,
        contextTriggers: body.contextTriggers,
        earlySigns: body.earlySigns,
        adultResponses: body.adultResponses,
        whatHelps: body.whatHelps,
        whenOk: body.whenOk,
        whatTriedAlready: body.whatTriedAlready,
        unmetNeedChecks: body.unmetNeedChecks,
        pathwaySpecific,
      },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_CONSULT',
      details: { updated: true },
    })

    return NextResponse.json(consultation)
  } catch (error) {
    console.error('Failed to update consultation:', error)
    return NextResponse.json(
      { error: 'Failed to update consultation' },
      { status: 500 }
    )
  }
}
