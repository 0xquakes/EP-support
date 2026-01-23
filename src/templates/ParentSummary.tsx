import { ExportCaseData, BASE_STYLES } from './types'

interface ParentSummaryProps {
  data: ExportCaseData
}

export function ParentSummary({ data }: ParentSummaryProps) {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  // Simple, accessible language for parents
  const getPathwayDescription = (pathway: string | null): string => {
    switch (pathway) {
      case 'UNSAFE_ENGAGEMENT':
        return 'managing behaviour and staying engaged in learning'
      case 'EBSA_ASD_MISMATCH':
        return 'feeling comfortable and settled at school'
      case 'ACADEMIC_DELAY':
        return 'keeping up with reading and schoolwork'
      default:
        return 'learning at school'
    }
  }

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
      ${data.llmText?.parentText ? `
      <div style="white-space: pre-wrap;">${data.llmText.parentText}</div>
      ` : `
      <p>Following our recent discussion, we have put together a plan to help ${data.pupilInitials} with ${getPathwayDescription(data.pathway)}. This letter explains what we're going to try and how you can help at home.</p>
      `}
    </div>

    ${!data.llmText?.parentText ? `
    <h2>What we've noticed</h2>
    <p>${data.pupilInitials} has been finding some things tricky at school lately. This is quite common, and we've seen this pattern before with other pupils. The good news is that there are practical things we can do to help.</p>

    ${data.consultation?.strengths ? `
    <h2>What's going well</h2>
    <p>${data.consultation.strengths}</p>
    ` : ''}

    <h2>What we're going to try</h2>
    <p>We've chosen some specific strategies that we think will help. Here's what we'll be doing at school:</p>

    <ul>
      ${data.plan?.actions.map(action => `
      <li>
        <strong>${action.strategyName}</strong><br>
        <span style="color: #6b7280;">${action.howTo[0] || 'Specific support from the class team'}</span>
      </li>
      `).join('') || '<li>We are developing a support plan</li>'}
    </ul>

    <h2>How you can help at home</h2>
    <ul>
      <li>Talk positively about school - even small things like "I wonder what you'll do in PE today?"</li>
      <li>Keep us informed if anything changes at home that might affect how ${data.pupilInitials} is feeling</li>
      <li>Let us know if you notice improvements or concerns</li>
      <li>Try to keep a consistent routine on school mornings</li>
    </ul>
    ` : `
    <h2>The strategies we're using</h2>
    <ul>
      ${data.plan?.actions.map(action => `
      <li>
        <strong>${action.strategyName}</strong><br>
        <span style="color: #6b7280;">${action.howTo[0] || 'Specific support from the class team'}</span>
      </li>
      `).join('') || '<li>We are developing a support plan</li>'}
    </ul>
    `}

    ${data.consultation?.whatHelps ? `
    <div class="card">
      <h3>Things that help ${data.pupilInitials}</h3>
      <p>${data.consultation.whatHelps}</p>
    </div>
    ` : ''}

    <h2>How we'll know it's working</h2>
    <p>We'll be keeping track of how things are going by monitoring:</p>
    <ul>
      ${data.plan?.measures.map(m => `
      <li>${m.measureName} (${m.frequencyLabel})</li>
      `).join('') || '<li>General progress and wellbeing</li>'}
    </ul>

    <h2>Review</h2>
    <p>We'll review this plan in 4-6 weeks and let you know how things are going. ${data.plan?.reviewDate ? `Our next review is planned for ${new Date(data.plan.reviewDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.` : ''}</p>

    <p>Please get in touch if you have any questions or concerns. We're here to work together to support ${data.pupilInitials}.</p>

    <div style="margin-top: 24pt;">
      <p>Kind regards,</p>
      <p>The ${data.school.name} SEND Team</p>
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
