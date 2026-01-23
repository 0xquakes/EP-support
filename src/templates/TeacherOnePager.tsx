import { ExportCaseData, BASE_STYLES } from './types'

interface TeacherOnePagerProps {
  data: ExportCaseData
}

// Map hypothesis IDs to need summaries
const HYPOTHESIS_NEED_SUMMARIES: Record<string, string> = {
  DEMAND_EXCEEDS_SKILL: "The pupil may find certain tasks or expectations beyond their current skill level, leading to frustration, avoidance, or distress. This isn't about effort or motivation - it's about ensuring the task matches what they can currently do.",
  THREAT_AVOIDANCE: "The pupil may be experiencing anxiety or a sense of threat that triggers their nervous system's protective responses. This can show as withdrawal, fight/flight behaviours, or shutting down. Creating safety is the priority.",
  SENSORY_OVERLOAD: "The pupil may be experiencing the sensory environment differently - sounds, lights, crowds, or textures that seem normal to others may be genuinely overwhelming. Adjusting the environment can make a significant difference.",
  SOCIAL_MISMATCH: "The pupil may find social situations confusing or unpredictable. They may struggle to read social cues, understand unwritten rules, or know what's expected in social situations. Clear, explicit support helps.",
  EXEC_FUNCTION_INITIATION: "The pupil may struggle with organisation, getting started on tasks, or managing their time and attention. This isn't about willingness - it's about the brain's executive functions that manage planning and initiation.",
  INSTRUCTIONAL_MISMATCH: "The way information is being presented may not match how this pupil learns best. They may need different approaches - more visual, more hands-on, or broken into smaller steps - to access the learning.",
  STRESS_CONTEXT: "External factors - home circumstances, transitions, health, or other life stressors - may be affecting the pupil's capacity to cope with school demands. Their current difficulties may be a response to these pressures."
}

export function TeacherOnePager({ data }: TeacherOnePagerProps) {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  // Build the needs summary from hypotheses
  const needsSummary = data.hypotheses.map(h => ({
    label: h.hypothesisLabel,
    summary: HYPOTHESIS_NEED_SUMMARIES[h.hypothesisId] || h.rationale
  }))

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Support Plan - ${data.pupilInitials}</title>
  <style>
    ${BASE_STYLES}
    .need-summary { background: #faf5ff; border-left: 4pt solid #9333ea; padding: 12pt; margin-bottom: 12pt; }
    .strategy-section { page-break-inside: avoid; }
    .strategy-rationale { background: #f0fdf4; padding: 10pt; border-radius: 4pt; margin: 8pt 0; }
    .expect-section { background: #eff6ff; padding: 10pt; border-radius: 4pt; margin: 8pt 0; }
    .introduce-section { background: #fefce8; padding: 10pt; border-radius: 4pt; margin: 8pt 0; }
    .next-steps { background: #f0f9ff; border: 2pt solid #0284c7; border-radius: 6pt; padding: 16pt; margin: 16pt 0; }
    .step-item { display: flex; align-items: flex-start; margin-bottom: 8pt; }
    .step-number { background: #0284c7; color: white; width: 20pt; height: 20pt; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 10pt; font-weight: 600; margin-right: 10pt; flex-shrink: 0; }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div>
        <div class="header-title">Support Plan</div>
        <div style="font-size: 14pt; font-weight: 600; margin-top: 4pt;">${data.pupilInitials} | ${data.yearGroup}</div>
      </div>
      <div class="header-meta">
        <div>${data.school.name}</div>
        <div>${today}</div>
      </div>
    </div>

    ${data.keyAdults ? `
    <div class="section">
      <strong>Key Adults:</strong> ${data.keyAdults}
    </div>
    ` : ''}

    <!-- Summary of Need -->
    <h2>Understanding ${data.pupilInitials}'s Needs</h2>
    ${data.consultation?.strengths ? `
    <div class="card" style="background: #ecfdf5; border-left: 4pt solid #10b981;">
      <strong>Strengths to build on:</strong> ${data.consultation.strengths}
    </div>
    ` : ''}

    ${needsSummary.length > 0 ? needsSummary.map(need => `
    <div class="need-summary">
      <h3 style="color: #7c3aed; margin-bottom: 6pt;">${need.label}</h3>
      <p style="margin: 0;">${need.summary}</p>
    </div>
    `).join('') : `
    <p>No specific focus areas have been identified yet. Complete the consultation to identify areas for support.</p>
    `}

    ${data.consultation?.whatHelps ? `
    <div class="card">
      <strong>What already helps:</strong> ${data.consultation.whatHelps}
    </div>
    ` : ''}

    <div class="alert">
      <strong>Key Strategies - Do These!</strong>
    </div>

    ${data.plan?.actions.map((action, i) => `
    <div class="card strategy-section">
      <h3>${i + 1}. ${action.strategyName}</h3>

      <table>
        <tr>
          <td><strong>Who:</strong> ${action.who || 'Class team'}</td>
          <td><strong>When:</strong> ${action.when || 'As needed'}</td>
        </tr>
        <tr>
          <td><strong>How often:</strong> ${action.frequency || 'Daily'}</td>
          <td><strong>Duration:</strong> ${action.dose || 'Ongoing'}</td>
        </tr>
      </table>

      ${action.whyItHelps ? `
      <div class="strategy-rationale">
        <strong style="color: #166534;">Why this helps:</strong>
        <p style="margin: 4pt 0 0 0;">${action.whyItHelps}</p>
      </div>
      ` : ''}

      ${action.howTo.length > 0 ? `
      <h4 style="margin-top: 10pt; margin-bottom: 6pt;">How to do it:</h4>
      <ul>
        ${action.howTo.map(step => `<li>${step}</li>`).join('')}
      </ul>
      ` : ''}

      ${action.script ? `
      <div class="script-box">
        <strong>What to say:</strong> "${action.script}"
      </div>
      ` : ''}

      ${action.whatToExpect ? `
      <div class="expect-section">
        <strong style="color: #1d4ed8;">What to expect:</strong>
        <p style="margin: 4pt 0 0 0;">${action.whatToExpect}</p>
      </div>
      ` : ''}

      ${action.howToIntroduce ? `
      <div class="introduce-section">
        <strong style="color: #854d0e;">How to introduce positively:</strong>
        <p style="margin: 4pt 0 0 0;">${action.howToIntroduce}</p>
      </div>
      ` : ''}

      ${action.pitfalls.length > 0 ? `
      <p style="color: #b45309; font-size: 10pt; margin-top: 8pt;"><strong>Things to avoid:</strong> ${action.pitfalls.join('; ')}</p>
      ` : ''}
    </div>
    `).join('') || '<p>No strategies selected.</p>'}

    <!-- Next Steps -->
    <div class="next-steps">
      <h2 style="margin-top: 0; color: #0369a1;">Next Steps</h2>
      <div class="step-item">
        <div class="step-number">1</div>
        <div><strong>This week:</strong> Set up the strategies above. Ensure all staff working with ${data.pupilInitials} understand the approaches and have the resources they need (e.g., visual schedules, safe space identified).</div>
      </div>
      <div class="step-item">
        <div class="step-number">2</div>
        <div><strong>Daily:</strong> Implement strategies consistently. ${data.plan?.measures.length ? `Record the agreed measures: ${data.plan.measures.map(m => m.measureName).join(', ')}.` : 'Track how things are going informally.'}</div>
      </div>
      <div class="step-item">
        <div class="step-number">3</div>
        <div><strong>Weekly:</strong> Brief catch-up between key adults to share what's working, what's not, and any patterns noticed. Adjust approaches as needed.</div>
      </div>
      <div class="step-item">
        <div class="step-number">4</div>
        <div><strong>At review${data.plan?.reviewDate ? ` (${new Date(data.plan.reviewDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })})` : ''}:</strong> Formally review progress. Consider: Are things improving? Do we need to try something different? Is further assessment or support needed?</div>
      </div>
    </div>

    <h2>Track Progress</h2>
    <p>Record these measures as agreed:</p>
    <table>
      <thead>
        <tr>
          <th>What to record</th>
          <th>How often</th>
        </tr>
      </thead>
      <tbody>
        ${data.plan?.measures.map(m => `
        <tr>
          <td>${m.measureName}</td>
          <td>${m.frequencyLabel}</td>
        </tr>
        `).join('') || '<tr><td colspan="2">No measures selected</td></tr>'}
      </tbody>
    </table>

    ${data.plan?.reviewDate ? `
    <div class="alert" style="background: #dbeafe; border-left-color: #3b82f6;">
      <strong>Review Date:</strong> ${new Date(data.plan.reviewDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
    </div>
    ` : ''}

    ${data.missingInfo && data.missingInfo.filter(m => m.importance === 'required').length > 0 ? `
    <div class="alert alert-danger" style="margin-top: 16pt;">
      <strong>Missing Information:</strong>
      <ul style="margin-top: 8pt; margin-bottom: 0;">
        ${data.missingInfo.filter(m => m.importance === 'required').map(m => `<li>${m.label}</li>`).join('')}
      </ul>
    </div>
    ` : ''}

    <div class="footer">
      <p>Generated: ${new Date().toLocaleString('en-GB')} | This is a working document to support the pupil's learning. Review regularly with SENCO.</p>
    </div>
  </div>
</body>
</html>
`
}
