import { ExportCaseData, BASE_STYLES } from './types'

interface ParentSummaryProps {
  data: ExportCaseData
}

// Parent-friendly descriptions of focus areas
const HYPOTHESIS_PARENT_DESCRIPTIONS: Record<string, string> = {
  DEMAND_EXCEEDS_SKILL: "Some things at school might feel a bit too hard right now. This isn't about trying harder - it's about finding the right level so your child can experience success and build confidence.",
  THREAT_AVOIDANCE: "School might sometimes feel overwhelming or unsafe for your child. This can show as anxiety, avoiding situations, or becoming upset. We're focusing on helping them feel calmer and more secure.",
  SENSORY_OVERLOAD: "Your child might experience sounds, lights, or busy spaces more intensely than others. Things that seem okay to most people might feel genuinely uncomfortable for them. We're making adjustments to help.",
  SOCIAL_MISMATCH: "Social situations at school can be confusing for your child. They might find it hard to know what's expected or how to respond. We're providing extra support and clear guidance.",
  EXEC_FUNCTION_INITIATION: "Your child might find it hard to get started on tasks, stay organised, or manage their time. This isn't about being lazy - their brain just works differently with planning and starting things.",
  INSTRUCTIONAL_MISMATCH: "Your child might learn differently from how information is usually taught. We're adapting our approach to match how they learn best.",
  STRESS_CONTEXT: "Things happening outside school might be affecting how your child copes at school. We're being mindful of this and providing extra support."
}

export function ParentSummary({ data }: ParentSummaryProps) {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  // Get parent-friendly descriptions for the hypotheses
  const focusAreas = data.hypotheses.map(h => ({
    label: h.hypothesisLabel,
    description: HYPOTHESIS_PARENT_DESCRIPTIONS[h.hypothesisId] || h.rationale
  }))

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Support Plan Summary - ${data.pupilInitials}</title>
  <style>${BASE_STYLES}
    body { font-size: 12pt; line-height: 1.6; }
    .friendly { background: #ecfdf5; border-radius: 8pt; padding: 16pt; margin: 16pt 0; }
    .focus-area { background: #f5f3ff; border-left: 4pt solid #8b5cf6; padding: 12pt; margin: 12pt 0; }
    .strategy-card { background: #f8fafc; border: 1pt solid #e2e8f0; border-radius: 6pt; padding: 12pt; margin: 12pt 0; }
    .expect-box { background: #eff6ff; border-radius: 4pt; padding: 10pt; margin-top: 8pt; }
    .home-tip { background: #fef3c7; border-radius: 4pt; padding: 10pt; margin-top: 8pt; }
    .timeline { border-left: 3pt solid #10b981; padding-left: 16pt; margin: 16pt 0; }
    .timeline-item { margin-bottom: 12pt; position: relative; }
    .timeline-item::before { content: ''; position: absolute; left: -21pt; top: 4pt; width: 10pt; height: 10pt; background: #10b981; border-radius: 50%; }
  </style>
</head>
<body>
  <div class="page">
    <div class="header" style="border-bottom-color: #10b981;">
      <div>
        <div class="header-title" style="color: #10b981;">Support Plan for Parents/Carers</div>
        <div style="font-size: 12pt; margin-top: 4pt;">${data.pupilInitials} | ${data.yearGroup}</div>
      </div>
      <div class="header-meta">
        <div>${data.school.name}</div>
        <div>${today}</div>
      </div>
    </div>

    <div class="friendly">
      <p>Dear Parent/Carer,</p>
      <p>Following our recent discussions, we have put together a plan to support ${data.pupilInitials}. This letter explains what we understand about what ${data.pupilInitials} needs, what we're going to try, and what you might notice as things improve.</p>
    </div>

    ${data.consultation?.strengths ? `
    <h2 style="color: #10b981;">What's going well</h2>
    <div class="card" style="background: #ecfdf5; border-left: 4pt solid #10b981;">
      <p>${data.consultation.strengths}</p>
    </div>
    ` : ''}

    <h2>What we understand about ${data.pupilInitials}'s needs</h2>
    <p>Based on our conversations and observations, we think ${data.pupilInitials} might benefit from support in these areas:</p>

    ${focusAreas.length > 0 ? focusAreas.map(area => `
    <div class="focus-area">
      <h3 style="color: #7c3aed; margin-bottom: 6pt;">${area.label}</h3>
      <p style="margin: 0;">${area.description}</p>
    </div>
    `).join('') : `
    <p>We are still completing our assessment to identify specific areas of need.</p>
    `}

    <h2>What we're going to do at school</h2>
    <p>We've chosen these specific approaches because they're designed to help with ${data.pupilInitials}'s particular needs:</p>

    ${data.plan?.actions.map((action, i) => `
    <div class="strategy-card">
      <h3>${i + 1}. ${action.strategyName}</h3>
      ${action.whyItHelps ? `
      <p><strong>Why this helps:</strong> ${action.whyItHelps.split('.').slice(0, 2).join('.')}.</p>
      ` : `
      <p>${action.howTo[0] || 'Specific support from the class team'}</p>
      `}
      ${action.whatToExpect ? `
      <div class="expect-box">
        <strong style="color: #1d4ed8;">What you might notice:</strong>
        <p style="margin: 4pt 0 0 0;">${action.whatToExpect.split('.').slice(0, 2).join('.')}.</p>
      </div>
      ` : ''}
    </div>
    `).join('') || '<p>We are developing a support plan.</p>'}

    <h2>How you can help at home</h2>
    <div class="card">
      <ul>
        <li><strong>Talk positively about school</strong> - even small things like "I wonder what you'll do in art today?" can help</li>
        <li><strong>Keep us in the loop</strong> - if anything changes at home that might affect how ${data.pupilInitials} is feeling, please let us know</li>
        <li><strong>Celebrate small wins</strong> - notice and praise effort, not just achievement</li>
        <li><strong>Keep mornings calm</strong> - a predictable routine on school days can help reduce anxiety</li>
        <li><strong>Ask open questions</strong> - "What was okay about today?" rather than "How was school?"</li>
      </ul>
    </div>

    ${data.consultation?.whatHelps ? `
    <div class="home-tip">
      <strong>Things that help ${data.pupilInitials}:</strong>
      <p style="margin: 4pt 0 0 0;">${data.consultation.whatHelps}</p>
    </div>
    ` : ''}

    <h2>What happens next</h2>
    <div class="timeline">
      <div class="timeline-item">
        <strong>Now:</strong> Staff are briefed on the strategies and will start using them straight away.
      </div>
      <div class="timeline-item">
        <strong>Each day:</strong> We'll be implementing the strategies consistently and tracking how things are going.
      </div>
      <div class="timeline-item">
        <strong>Each week:</strong> Key staff will meet briefly to discuss what's working and make any adjustments needed.
      </div>
      <div class="timeline-item">
        <strong>At review${data.plan?.reviewDate ? ` (${new Date(data.plan.reviewDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })})` : ' (4-6 weeks)'}:</strong> We'll formally review progress and contact you. We'll discuss: Is it helping? Do we need to try something different? What next steps might be useful?
      </div>
    </div>

    <h2>How we'll know it's working</h2>
    <p>We'll be keeping track of progress by monitoring:</p>
    <ul>
      ${data.plan?.measures.map(m => `
      <li>${m.measureName} (${m.frequencyLabel.toLowerCase()})</li>
      `).join('') || '<li>General progress and wellbeing</li>'}
    </ul>
    <p>We'll share this information with you at our review meeting.</p>

    <div class="friendly" style="margin-top: 24pt;">
      <p><strong>Questions?</strong> Please don't hesitate to get in touch if you'd like to discuss anything about this plan. We're here to work together to support ${data.pupilInitials}.</p>
      <p style="margin-top: 12pt;">Kind regards,<br>The ${data.school.name} SEND Team</p>
    </div>

    <div class="footer">
      <p>Date: ${today} | School: ${data.school.name}</p>
      <p>If you have questions about this plan, please contact the school's SENCO.</p>
    </div>
  </div>
</body>
</html>
`
}
