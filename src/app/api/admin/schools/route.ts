import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'

// GET /api/admin/schools - List all schools
export async function GET() {
  try {
    const session = await auth()

    if (!session?.user || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const schools = await prisma.school.findMany({
      select: {
        id: true,
        name: true,
        localAuthority: true,
        _count: {
          select: {
            users: true,
            cases: true,
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    })

    return NextResponse.json(schools)
  } catch (error) {
    console.error('Failed to fetch schools:', error)
    return NextResponse.json(
      { error: 'Failed to fetch schools' },
      { status: 500 }
    )
  }
}

// POST /api/admin/schools - Create a new school
export async function POST(request: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { name, localAuthority } = body

    if (!name) {
      return NextResponse.json(
        { error: 'School name is required' },
        { status: 400 }
      )
    }

    const school = await prisma.school.create({
      data: {
        name,
        localAuthority: localAuthority || null,
      },
      select: {
        id: true,
        name: true,
        localAuthority: true,
      },
    })

    return NextResponse.json(school, { status: 201 })
  } catch (error) {
    console.error('Failed to create school:', error)
    return NextResponse.json(
      { error: 'Failed to create school' },
      { status: 500 }
    )
  }
}
