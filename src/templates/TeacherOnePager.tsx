import { ExportCaseData, BASE_STYLES } from './types'

interface TeacherOnePagerProps {
  data: ExportCaseData
}

export function TeacherOnePager({ data }: TeacherOnePagerProps) {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Support Plan - ${data.pupilInitials}</title>
  <style>${BASE_STYLES}</style>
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

    <div class="alert">
      <strong>Key Strategies - Do These!</strong>
    </div>

    ${data.plan?.actions.map((action, i) => `
    <div class="card">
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
      ${action.howTo.length > 0 ? `
      <ul>
        ${action.howTo.slice(0, 3).map(step => `<li>${step}</li>`).join('')}
      </ul>
      ` : ''}
      ${action.script ? `
      <div class="script-box">
        <strong>What to say:</strong> "${action.script}"
      </div>
      ` : ''}
      ${action.pitfalls.length > 0 ? `
      <p style="color: #b45309; font-size: 10pt;"><strong>Avoid:</strong> ${action.pitfalls.slice(0, 2).join('; ')}</p>
      ` : ''}
    </div>
    `).join('') || '<p>No strategies selected.</p>'}

    ${data.llmText?.teacherText ? `
    <div class="section" style="background: #f0fdf4; border-left: 4pt solid #22c55e; padding: 12pt; margin: 16pt 0;">
      <h3 style="margin-bottom: 8pt; color: #166534;">Summary</h3>
      <p style="white-space: pre-wrap;">${data.llmText.teacherText}</p>
    </div>
    ` : `
    <h2>Why These Strategies?</h2>
    <p>Based on our consultation, the current difficulties may be linked to:</p>
    <ul>
      ${data.hypotheses.map(h => `<li>${h.hypothesisLabel}</li>`).join('')}
    </ul>
    `}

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
