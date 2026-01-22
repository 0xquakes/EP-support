import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import bcrypt from 'bcryptjs'

// Ensure DATABASE_URL is set
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set')
}

// Create Prisma client with adapter
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

// Data files to track
const DATA_FILES = [
  'strategies.json',
  'measures.json',
  'dynamic_checks.json',
  'questions_unsafe.json',
  'questions_ebsa.json',
  'questions_academic.json',
]

// Demo credentials (documented in README)
const DEMO_USERS = [
  {
    email: 'admin@demo.com',
    password: 'admin123',
    name: 'Admin User',
    role: 'ADMIN' as const,
  },
  {
    email: 'senco@demo.com',
    password: 'senco123',
    name: 'SENCO User',
    role: 'SENCO' as const,
  },
  {
    email: 'demo@example.com',
    password: 'demo123',
    name: 'Demo Teacher',
    role: 'TEACHER' as const,
  },
]

function getFileChecksum(filepath: string): string {
  const content = fs.readFileSync(filepath)
  return crypto.createHash('md5').update(content).digest('hex')
}

function getFileVersion(filepath: string): number {
  try {
    const content = JSON.parse(fs.readFileSync(filepath, 'utf-8'))
    return content.version || 1
  } catch {
    return 1
  }
}

async function seedContentMeta() {
  console.log('🌱 Seeding content metadata...')

  const dataDir = path.join(process.cwd(), 'data')

  for (const filename of DATA_FILES) {
    const filepath = path.join(dataDir, filename)

    if (!fs.existsSync(filepath)) {
      console.log(`  ⚠️  File not found: ${filename}`)
      continue
    }

    const checksum = getFileChecksum(filepath)
    const version = getFileVersion(filepath)

    await prisma.contentMeta.upsert({
      where: { filename },
      update: {
        checksum,
        version,
        updatedAt: new Date(),
      },
      create: {
        filename,
        checksum,
        version,
      },
    })

    console.log(`  ✓ ${filename} (v${version})`)
  }
}

async function seedDemoSchool() {
  console.log('🏫 Seeding demo school...')

  const school = await prisma.school.upsert({
    where: { id: 'demo-school' },
    update: {},
    create: {
      id: 'demo-school',
      name: 'Demo Primary School',
      localAuthority: 'Demo LA',
    },
  })

  console.log(`  ✓ Created school: ${school.name}`)
  return school
}

async function seedDemoUsers(schoolId: string) {
  console.log('👤 Seeding demo users...')

  const users = []

  for (const userData of DEMO_USERS) {
    const passwordHash = await bcrypt.hash(userData.password, 10)

    const user = await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        passwordHash,
        name: userData.name,
        role: userData.role,
        schoolId,
      },
      create: {
        email: userData.email,
        passwordHash,
        name: userData.name,
        role: userData.role,
        schoolId,
      },
    })

    console.log(`  ✓ ${user.role}: ${user.email} (password: ${userData.password})`)
    users.push(user)
  }

  return users
}

async function seedSampleCase(schoolId: string, userId: string) {
  console.log('📋 Seeding sample case...')

  // Check if sample case already exists
  const existingCase = await prisma.case.findFirst({
    where: { pupilInitials: 'JB', schoolId },
  })

  if (existingCase) {
    console.log('  ⏭️  Sample case already exists, skipping')
    return existingCase
  }

  const sampleCase = await prisma.case.create({
    data: {
      pupilInitials: 'JB',
      yearGroup: 'Year 4',
      keyAdults: 'Mrs Smith (Class Teacher), Mr Jones (SENCO)',
      pathway: 'UNSAFE_ENGAGEMENT',
      status: 'IN_PROGRESS',
      schoolId,
      createdById: userId,
    },
  })

  console.log(`  ✓ Created sample case: ${sampleCase.pupilInitials}`)
  return sampleCase
}

async function main() {
  console.log('\n🚀 Starting database seed...\n')
  console.log(`📍 Database: ${process.env.DATABASE_URL?.replace(/:[^:@]+@/, ':****@')}\n`)

  try {
    // Seed content metadata
    await seedContentMeta()

    // Seed demo data
    const school = await seedDemoSchool()
    const users = await seedDemoUsers(school.id)

    // Find the teacher user for creating sample case
    const teacherUser = users.find(u => u.role === 'TEACHER')
    if (teacherUser) {
      await seedSampleCase(school.id, teacherUser.id)
    }

    console.log('\n✅ Seed completed successfully!\n')

    // Show summary
    const counts = {
      contentMeta: await prisma.contentMeta.count(),
      schools: await prisma.school.count(),
      users: await prisma.user.count(),
      cases: await prisma.case.count(),
    }

    console.log('📊 Database summary:')
    console.log(`   Content files tracked: ${counts.contentMeta}`)
    console.log(`   Schools: ${counts.schools}`)
    console.log(`   Users: ${counts.users}`)
    console.log(`   Cases: ${counts.cases}`)
    console.log('')

    console.log('🔐 Demo Credentials:')
    console.log('   Admin:   admin@demo.com / admin123')
    console.log('   SENCO:   senco@demo.com / senco123')
    console.log('   Teacher: demo@example.com / demo123')
    console.log('')

  } catch (error) {
    console.error('❌ Seed failed:', error)
    throw error
  } finally {
    await prisma.$disconnect()
    await pool.end()
  }
}

main()
