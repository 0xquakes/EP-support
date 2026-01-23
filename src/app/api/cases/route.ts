import { NextRequest, NextResponse } from 'next/server'
import { prisma, formatDBError } from '@/lib/db'
import { auth } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'

export async function GET() {
  try {
    const cases = await prisma.case.findMany({
      include: {
        school: true,
      },
      orderBy: {
        updatedAt: 'desc',
      },
    })
    return NextResponse.json(cases)
  } catch (error) {
    console.error('Failed to fetch cases:', error)
    const dbError = formatDBError(error)
    return NextResponse.json(
      {
        error: dbError.error,
        hint: dbError.hint,
        dbError: true,
      },
      { status: 503 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    const body = await request.json()
    const { pupilInitials, yearGroup, pathway, schoolName, intake } = body

    if (!pupilInitials || !yearGroup || !schoolName) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Find or create school
    let school = await prisma.school.findFirst({
      where: { name: schoolName },
    })

    if (!school) {
      school = await prisma.school.create({
        data: { name: schoolName },
      })
    }

    // Create the case
    const newCase = await prisma.case.create({
      data: {
        pupilInitials,
        yearGroup,
        pathway: pathway || null, // Optional - system is now hypothesis-driven
        schoolId: school.id,
        status: 'IN_PROGRESS',
        intake: intake || null, // Store intake data if provided
        createdById: session?.user?.id,
      },
      include: {
        school: true,
      },
    })

    await createAuditLog({
      caseId: newCase.id,
      userId: session?.user?.id,
      action: 'CREATE_CASE',
      details: {
        pupilInitials,
        yearGroup,
        pathway,
        schoolName,
        hasIntake: !!intake,
        symptomCount: intake?.symptoms?.length || 0,
      },
    })

    return NextResponse.json(newCase, { status: 201 })
  } catch (error) {
    console.error('Failed to create case:', error)
    return NextResponse.json(
      { error: 'Failed to create case' },
      { status: 500 }
    )
  }
}
