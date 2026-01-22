'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession, signOut } from 'next-auth/react'
import { Badge } from './ui'

export function Navbar() {
  const pathname = usePathname()
  const { data: session, status } = useSession()

  // Don't show navbar on login page
  if (pathname === '/login') {
    return null
  }

  const isActive = (path: string) => {
    if (path === '/') return pathname === '/'
    return pathname.startsWith(path)
  }

  const getRoleBadgeVariant = (role: string): 'default' | 'success' | 'warning' | 'info' => {
    switch (role) {
      case 'ADMIN': return 'danger' as 'warning'
      case 'SENCO': return 'info'
      case 'TEACHER': return 'success'
      default: return 'default'
    }
  }

  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">EP</span>
              </div>
              <span className="font-semibold text-gray-900">While You Wait</span>
            </Link>

            {status === 'authenticated' && (
              <nav className="hidden md:flex items-center gap-1">
                <Link
                  href="/cases"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive('/cases')
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Cases
                </Link>
                <Link
                  href="/library"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive('/library')
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Strategy Library
                </Link>
                {session?.user?.role === 'ADMIN' && (
                  <Link
                    href="/admin"
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isActive('/admin')
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    Admin
                  </Link>
                )}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-4">
            {status === 'loading' && (
              <span className="text-sm text-gray-500">Loading...</span>
            )}

            {status === 'authenticated' && session?.user && (
              <>
                <div className="hidden sm:flex items-center gap-2">
                  <Badge variant={getRoleBadgeVariant(session.user.role)}>
                    {session.user.role}
                  </Badge>
                  <span className="text-sm text-gray-600">
                    {session.user.name || session.user.email}
                  </span>
                </div>
                <button
                  onClick={() => signOut({ callbackUrl: '/login' })}
                  className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Sign Out
                </button>
              </>
            )}

            {status === 'unauthenticated' && (
              <Link
                href="/login"
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
