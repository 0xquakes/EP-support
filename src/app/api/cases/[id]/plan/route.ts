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
    const { reviewDate, actions } = body

    // Enforce max 3 actions
    if (actions && actions.length > 3) {
      return NextResponse.json(
        { error: 'Maximum 3 actions allowed' },
        { status: 400 }
      )
    }

    // Check if plan already exists
    const existingPlan = await prisma.plan.findUnique({
      where: { caseId },
    })

    let plan
    if (existingPlan) {
      plan = await prisma.plan.update({
        where: { caseId },
        data: {
          reviewDate: reviewDate ? new Date(reviewDate) : null,
          actions,
        },
      })
    } else {
      plan = await prisma.plan.create({
        data: {
          caseId,
          reviewDate: reviewDate ? new Date(reviewDate) : null,
          actions,
        },
      })
    }

    // Update case status to ACTIVE_PLAN
    await prisma.case.update({
      where: { id: caseId },
      data: { status: 'ACTIVE_PLAN' },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_PLAN',
      details: { actionsCount: actions?.length || 0 },
    })

    return NextResponse.json(plan, { status: existingPlan ? 200 : 201 })
  } catch (error) {
    console.error('Failed to save plan:', error)
    return NextResponse.json(
      { error: 'Failed to save plan' },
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
    const { reviewDate, actions } = body

    // Enforce max 3 actions
    if (actions && actions.length > 3) {
      return NextResponse.json(
        { error: 'Maximum 3 actions allowed' },
        { status: 400 }
      )
    }

    const plan = await prisma.plan.update({
      where: { caseId },
      data: {
        ...(reviewDate !== undefined && { reviewDate: reviewDate ? new Date(reviewDate) : null }),
        ...(actions !== undefined && { actions }),
      },
    })

    await createAuditLog({
      caseId,
      userId: session?.user?.id,
      action: 'EDIT_PLAN',
      details: { actionsCount: actions?.length || 0, updated: true },
    })

    return NextResponse.json(plan)
  } catch (error) {
    console.error('Failed to update plan:', error)
    return NextResponse.json(
      { error: 'Failed to update plan' },
      { status: 500 }
    )
  }
}
