'use client'

import { useEffect, useState } from 'react'

interface DBError {
  error: string
  hint: string
  dbError: boolean
}

export function DBErrorAlert({ error }: { error?: DBError | null }) {
  const [dismissed, setDismissed] = useState(false)

  if (!error?.dbError || dismissed) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-xl overflow-hidden">
        <div className="bg-red-600 px-6 py-4">
          <div className="flex items-center gap-3">
            <svg
              className="h-8 w-8 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <h2 className="text-xl font-bold text-white">Database Error</h2>
          </div>
        </div>

        <div className="p-6">
          <p className="text-gray-800 font-medium mb-2">{error.error}</p>

          {error.hint && (
            <div className="bg-gray-100 rounded-lg p-4 mt-4">
              <p className="text-sm text-gray-600 font-medium mb-2">To fix this:</p>
              <code className="block bg-gray-800 text-green-400 rounded px-3 py-2 text-sm font-mono">
                {error.hint}
              </code>
            </div>
          )}

          <div className="mt-6 flex gap-3">
            <button
              onClick={() => window.location.reload()}
              className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg font-medium hover:bg-blue-700 transition-colors"
            >
              Retry
            </button>
            <button
              onClick={() => setDismissed(true)}
              className="flex-1 bg-gray-200 text-gray-700 py-2 px-4 rounded-lg font-medium hover:bg-gray-300 transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>

        <div className="bg-gray-50 px-6 py-3 border-t">
          <p className="text-xs text-gray-500">
            Need help? Run <code className="bg-gray-200 px-1 rounded">npm run dev:setup</code> to set
            up everything automatically.
          </p>
        </div>
      </div>
    </div>
  )
}

/**
 * Hook to check API responses for DB errors
 */
export function useDBErrorCheck() {
  const [dbError, setDbError] = useState<DBError | null>(null)

  const checkResponse = async (response: Response) => {
    if (response.status === 503) {
      const data = await response.json()
      if (data.dbError) {
        setDbError(data)
        return true
      }
    }
    return false
  }

  const clearError = () => setDbError(null)

  return { dbError, checkResponse, clearError, DBErrorAlert: () => <DBErrorAlert error={dbError} /> }
}
