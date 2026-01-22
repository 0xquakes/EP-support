import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import bcrypt from 'bcryptjs'

// Create Prisma client
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const email = credentials.email as string
        const password = credentials.password as string

        const user = await prisma.user.findUnique({
          where: { email },
          include: { school: true },
        })

        if (!user || !user.passwordHash) {
          return null
        }

        const isValid = await bcrypt.compare(password, user.passwordHash)

        if (!isValid) {
          return null
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          schoolId: user.schoolId,
          schoolName: user.school?.name,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.schoolId = user.schoolId
        token.schoolName = user.schoolName
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as string
        session.user.schoolId = token.schoolId as string | null
        session.user.schoolName = token.schoolName as string | undefined
      }
      return session
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
})

// Helper to get current user with role check
export async function getCurrentUser() {
  const session = await auth()
  return session?.user ?? null
}

// Role check helpers
export function canManageCase(userRole: string, caseCreatorId: string, userId: string): boolean {
  if (userRole === 'ADMIN') return true
  if (userRole === 'SENCO') return true
  if (userRole === 'TEACHER' && caseCreatorId === userId) return true
  return false
}

export function canViewCase(userRole: string, caseCreatorId: string, userId: string): boolean {
  if (userRole === 'ADMIN') return true
  if (userRole === 'SENCO') return true
  if (userRole === 'TEACHER' && caseCreatorId === userId) return true
  return false
}

export function canManageUsers(userRole: string): boolean {
  return userRole === 'ADMIN'
}
