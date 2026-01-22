import { ExportCaseData, BASE_STYLES } from './types'

interface EPPackProps {
  data: ExportCaseData
}

export function EPPack({ data }: EPPackProps) {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const getTrendBadge = (direction: string): string => {
    switch (direction) {
      case 'improving':
        return '<span class="badge badge-green">Improving</span>'
      case 'worsening':
        return '<span class="badge badge-red">Worsening</span>'
      case 'flat':
        return '<span class="badge badge-gray">Stable</span>'
      default:
        return '<span class="badge badge-gray">Insufficient data</span>'
    }
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>EP Referral Evidence Pack - ${data.pupilInitials}</title>
  <style>${BASE_STYLES}
    .summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin-bottom: 16pt; }
    .summary-item { background: #f9fafb; padding: 10pt; border-radius: 4pt; text-align: center; }
    .summary-item .label { font-size: 9pt; color: #6b7280; }
    .summary-item .value { font-size: 14pt; font-weight: 600; }
    @page { margin: 15mm; }
    @media print { .page-break { page-break-before: always; } }
  </style>
</head>
<body>
  <div class="page">
    <div class="header" style="border-bottom-color: #7c3aed;">
      <div>
        <div class="header-title" style="color: #7c3aed;">EP Referral Evidence Pack</div>
        <div style="font-size: 10pt; color: #6b7280; margin-top: 4pt;">School-based consultation and intervention summary</div>
      </div>
      <div class="header-meta">
        <div style="font-weight: 600;">${data.pupilInitials}</div>
        <div>${data.yearGroup} | ${data.school.name}</div>
        <div>${today}</div>
      </div>
    </div>

    <div class="summary-box">
      <div class="summary-item">
        <div class="label">Pathway</div>
        <div class="value" style="font-size: 10pt;">${data.pathwayLabel}</div>
      </div>
      <div class="summary-item">
        <div class="label">Hypotheses</div>
        <div class="value">${data.hypotheses.length}</div>
      </div>
      <div class="summary-item">
        <div class="label">Strategies</div>
        <div class="value">${data.plan?.actions.length || 0}</div>
      </div>
      <div class="summary-item">
        <div class="label">Entries Recorded</div>
        <div class="value">${data.measureSummary?.totalEntries || 0}</div>
      </div>
    </div>

    <!-- Section 1: Safety Triage -->
    <h2>1. Safety Triage</h2>
    ${data.safetyTriage ? `
    <div class="card">
      <table>
        <tr>
          <td width="50%">Immediate risk to self/others:</td>
          <td>${data.safetyTriage.immediateRisk ? '<span class="badge badge-red">Yes</span>' : '<span class="badge badge-green">No</span>'}</td>
        </tr>
        <tr>
          <td>Weapons or serious harm incidents:</td>
          <td>${data.safetyTriage.weaponsOrSeriousHarm ? '<span class="badge badge-red">Yes</span>' : '<span class="badge badge-green">No</span>'}</td>
        </tr>
        <tr>
          <td>Missing episodes or absconding:</td>
          <td>${data.safetyTriage.missingEpisodes ? '<span class="badge badge-red">Yes</span>' : '<span class="badge badge-green">No</span>'}</td>
        </tr>
        <tr>
          <td>Safeguarding concern:</td>
          <td>${data.safetyTriage.safeguardingConcern ? '<span class="badge badge-red">Yes</span>' : '<span class="badge badge-green">No</span>'}</td>
        </tr>
      </table>
      <p><strong>Outcome:</strong> <span class="badge ${data.safetyTriage.outcome === 'CONTINUE' ? 'badge-green' : 'badge-red'}">${data.safetyTriage.outcome}</span></p>
      ${data.safetyTriage.notes ? `<p><strong>Notes:</strong> ${data.safetyTriage.notes}</p>` : ''}
    </div>
    ` : '<p class="card">Safety triage not completed.</p>'}

    <!-- Section 2: Executive Summary (LLM) -->
    ${data.llmText?.epText ? `
    <h2>2. Executive Summary</h2>
    <div class="card" style="background: #f5f3ff; border-left: 4pt solid #7c3aed;">
      <p style="white-space: pre-wrap;">${data.llmText.epText}</p>
    </div>
    ` : ''}

    <!-- Section 3: Consultation Summary -->
    <h2>${data.llmText?.epText ? '3' : '2'}. Consultation Summary</h2>
    ${data.consultation ? `
    <div class="card">
      ${data.consultation.presentingConcern ? `
      <h3>Presenting Concern</h3>
      <p>${data.consultation.presentingConcern}</p>
      ` : ''}

      ${data.consultation.strengths ? `
      <h3>Strengths Identified</h3>
      <p>${data.consultation.strengths}</p>
      ` : ''}

      ${data.consultation.twoWeekGoal ? `
      <h3>Two-Week Goal</h3>
      <p>${data.consultation.twoWeekGoal}</p>
      ` : ''}

      ${data.consultation.contextTriggers && data.consultation.contextTriggers.length > 0 ? `
      <h3>Context/Triggers</h3>
      <ul>
        ${data.consultation.contextTriggers.map(t => `<li>${t}</li>`).join('')}
      </ul>
      ` : ''}

      ${data.consultation.earlySigns ? `
      <h3>Early Warning Signs</h3>
      <p>${data.consultation.earlySigns}</p>
      ` : ''}

      ${data.consultation.whatHelps ? `
      <h3>What Helps</h3>
      <p>${data.consultation.whatHelps}</p>
      ` : ''}

      ${data.consultation.whatTriedAlready ? `
      <h3>Previous Interventions Tried</h3>
      <p>${data.consultation.whatTriedAlready}</p>
      ` : ''}
    </div>
    ` : '<p class="card">Consultation not completed.</p>'}

    <!-- Section: Working Hypotheses -->
    <h2>${data.llmText?.epText ? '4' : '3'}. Working Hypotheses</h2>
    <p style="font-style: italic; color: #6b7280; margin-bottom: 12pt;">
      Note: These are working hypotheses to guide intervention, not clinical assessments. They represent the school team's best understanding of the factors contributing to current difficulties.
    </p>
    ${data.hypotheses.length > 0 ? `
    <div class="card">
      ${data.hypotheses.map((h, i) => `
      <div style="${i > 0 ? 'border-top: 1px solid #e5e7eb; padding-top: 12pt; margin-top: 12pt;' : ''}">
        <h3>${h.hypothesisLabel}</h3>
        <p>${h.rationale}</p>
      </div>
      `).join('')}
    </div>
    ` : '<p class="card">No hypotheses selected.</p>'}

    <div class="page-break"></div>

    <!-- Section: Intervention Plan -->
    <h2>${data.llmText?.epText ? '5' : '4'}. Intervention Plan</h2>
    ${data.plan?.actions && data.plan.actions.length > 0 ? data.plan.actions.map((action, i) => `
    <div class="card">
      <h3>${i + 1}. ${action.strategyName}</h3>
      <table>
        <tr>
          <td width="25%"><strong>Who:</strong></td>
          <td width="25%">${action.who || 'Not specified'}</td>
          <td width="25%"><strong>When:</strong></td>
          <td width="25%">${action.when || 'Not specified'}</td>
        </tr>
        <tr>
          <td><strong>Frequency:</strong></td>
          <td>${action.frequency || 'Not specified'}</td>
          <td><strong>Duration:</strong></td>
          <td>${action.dose || 'Not specified'}</td>
        </tr>
      </table>

      ${action.howTo.length > 0 ? `
      <h4 style="margin-top: 12pt;">Implementation Steps</h4>
      <ol>
        ${action.howTo.map(step => `<li>${step}</li>`).join('')}
      </ol>
      ` : ''}

      ${action.script ? `
      <div class="script-box">
        <strong>Suggested Language:</strong> "${action.script}"
      </div>
      ` : ''}

      ${action.pitfalls.length > 0 ? `
      <div class="alert">
        <strong>Implementation Notes:</strong> Avoid ${action.pitfalls.join('; ').toLowerCase()}
      </div>
      ` : ''}
    </div>
    `).join('') : '<p class="card">No intervention strategies selected.</p>'}

    <!-- Section: Progress Monitoring -->
    <h2>${data.llmText?.epText ? '6' : '5'}. Progress Monitoring</h2>
    <table>
      <thead>
        <tr>
          <th>Measure</th>
          <th>Type</th>
          <th>Frequency</th>
        </tr>
      </thead>
      <tbody>
        ${data.plan?.measures.map(m => `
        <tr>
          <td>${m.measureName}</td>
          <td>${m.measureId === 'MEAS_FIDELITY_TICK' ? 'Fidelity' : 'Progress'}</td>
          <td>${m.frequencyLabel}</td>
        </tr>
        `).join('') || '<tr><td colspan="3">No measures configured</td></tr>'}
      </tbody>
    </table>

    <!-- Section: Two-Week Summary (if data exists) -->
    ${data.measureSummary && data.measureSummary.totalEntries > 0 ? `
    <h2>${data.llmText?.epText ? '7' : '6'}. Two-Week Progress Summary</h2>
    <div class="card">
      <div class="two-col" style="margin-bottom: 16pt;">
        <div>
          <strong>Total Entries Recorded:</strong> ${data.measureSummary.totalEntries}
        </div>
        ${data.measureSummary.overallFidelity !== null ? `
        <div>
          <strong>Plan Fidelity Rate:</strong>
          <span class="badge ${data.measureSummary.overallFidelity >= 80 ? 'badge-green' : data.measureSummary.overallFidelity >= 60 ? 'badge-yellow' : 'badge-red'}">
            ${data.measureSummary.overallFidelity.toFixed(0)}%
          </span>
        </div>
        ` : ''}
      </div>

      <table>
        <thead>
          <tr>
            <th>Measure</th>
            <th>Entries</th>
            <th>Trend</th>
            <th>Week 1 Avg</th>
            <th>Week 2 Avg</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          ${data.measureSummary.summaries.map(s => `
          <tr>
            <td>${s.measureName}</td>
            <td>${s.entryCount}</td>
            <td>${getTrendBadge(s.direction)}</td>
            <td>${s.firstWeekAvg !== null ? s.firstWeekAvg.toFixed(1) : '-'}</td>
            <td>${s.secondWeekAvg !== null ? s.secondWeekAvg.toFixed(1) : '-'}</td>
            <td>${s.percentChange !== null ? `${s.percentChange > 0 ? '+' : ''}${s.percentChange.toFixed(0)}%` : '-'}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ` : ''}

    <!-- Review -->
    ${data.plan?.reviewDate ? `
    <h2>Review Date</h2>
    <div class="card">
      <p><strong>Planned Review:</strong> ${new Date(data.plan.reviewDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </div>
    ` : ''}

    <!-- Missing Information -->
    ${data.missingInfo && data.missingInfo.length > 0 ? `
    <h2>Information Gaps</h2>
    <div class="card">
      <p style="color: #6b7280; margin-bottom: 12pt;">The following information may strengthen this referral:</p>

      ${data.missingInfo.filter(m => m.importance === 'required').length > 0 ? `
      <h3 style="color: #dc2626;">Required</h3>
      <ul>
        ${data.missingInfo.filter(m => m.importance === 'required').map(m => `<li>${m.label}</li>`).join('')}
      </ul>
      ` : ''}

      ${data.missingInfo.filter(m => m.importance === 'recommended').length > 0 ? `
      <h3 style="color: #d97706;">Recommended</h3>
      <ul>
        ${data.missingInfo.filter(m => m.importance === 'recommended').map(m => `<li>${m.label}</li>`).join('')}
      </ul>
      ` : ''}

      ${data.missingInfo.filter(m => m.importance === 'optional').length > 0 ? `
      <h3 style="color: #6b7280;">Optional</h3>
      <ul>
        ${data.missingInfo.filter(m => m.importance === 'optional').map(m => `<li>${m.label}</li>`).join('')}
      </ul>
      ` : ''}
    </div>
    ` : ''}

    <div class="footer">
      <p><strong>Generated:</strong> ${new Date().toLocaleString('en-GB')}</p>
      <p><strong>School:</strong> ${data.school.name}</p>
      <p style="margin-top: 8pt; font-style: italic;">
        This document summarises school-based consultation and intervention. The hypotheses and strategies represent professional judgements based on available information, not clinical assessments. This pack is intended to support referral discussions with external professionals.
      </p>
    </div>
  </div>
</body>
</html>
`
}
