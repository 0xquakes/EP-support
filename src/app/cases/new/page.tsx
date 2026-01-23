'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Redirects to the new guided intake flow.
 * The intake page handles symptom collection, analysis, and case creation.
 */
export default function NewCasePage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/cases/intake')
  }, [router])

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="text-center text-gray-500">
        Redirecting to guided intake...
      </div>
    </div>
  )
}
