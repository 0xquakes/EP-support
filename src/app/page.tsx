import Link from 'next/link'
import { Button } from '@/components/ui'

export default function Home() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          While You Wait: EP Pack
        </h1>
        <p className="text-xl text-gray-600 max-w-2xl mx-auto">
          A guided consultation tool for teachers and SENCOs to use while waiting for Educational Psychologist input.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8 mb-12">
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center mb-4">
            <span className="text-2xl">!</span>
          </div>
          <h3 className="font-semibold text-lg mb-2">Unsafe Behaviours / SEMH</h3>
          <p className="text-gray-600 text-sm">
            For pupils presenting with unsafe behaviours or non-engagement, often with unmet SEND.
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center mb-4">
            <span className="text-2xl">H</span>
          </div>
          <h3 className="font-semibold text-lg mb-2">EBSA with Mismatch</h3>
          <p className="text-gray-600 text-sm">
            Emotionally-based school avoidance with environmental or instructional mismatch factors.
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
            <span className="text-2xl">A</span>
          </div>
          <h3 className="font-semibold text-lg mb-2">Academic Delay (2+ years)</h3>
          <p className="text-gray-600 text-sm">
            Significant academic gaps requiring targeted intervention and progress monitoring.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl p-8 shadow-sm border border-gray-200 mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">What You&apos;ll Get</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <div>
            <h4 className="font-semibold mb-2">Teacher 1-Pager</h4>
            <p className="text-gray-600 text-sm">
              Concise summary with clear actions and scripts for classroom implementation.
            </p>
          </div>
          <div>
            <h4 className="font-semibold mb-2">Parent Summary</h4>
            <p className="text-gray-600 text-sm">
              Accessible explanation of the plan in parent-friendly language.
            </p>
          </div>
          <div>
            <h4 className="font-semibold mb-2">EP Evidence Pack</h4>
            <p className="text-gray-600 text-sm">
              Structured evidence document ready for Educational Psychologist review.
            </p>
          </div>
        </div>
      </div>

      <div className="text-center">
        <Link href="/cases/new">
          <Button size="lg">Start New Consultation</Button>
        </Link>
        <p className="mt-4 text-sm text-gray-500">Takes approximately 15-25 minutes</p>
      </div>
    </div>
  )
}
