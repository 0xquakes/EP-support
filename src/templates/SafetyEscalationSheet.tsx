import { ExportCaseData, BASE_STYLES } from './types'

interface SafetyEscalationSheetProps {
  data: ExportCaseData
}

export function SafetyEscalationSheet({ data }: SafetyEscalationSheetProps) {
  const now = new Date()
  const timestamp = now.toLocaleString('en-GB')
  const date = now.toLocaleDateString('en-GB', {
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
  <title>Safety Escalation - ${data.pupilInitials}</title>
  <style>${BASE_STYLES}
    .urgent-header { background: #dc2626; color: white; padding: 16pt; border-radius: 6pt 6pt 0 0; }
    .urgent-body { border: 2pt solid #dc2626; border-top: none; border-radius: 0 0 6pt 6pt; padding: 16pt; }
    .concern-item { display: flex; align-items: center; gap: 8pt; padding: 8pt 0; border-bottom: 1px solid #fee2e2; }
    .concern-icon { width: 20pt; height: 20pt; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; }
    .concern-yes { background: #dc2626; color: white; }
    .concern-no { background: #d1d5db; color: #6b7280; }
    .action-box { background: #fef2f2; border: 1pt solid #fecaca; border-radius: 4pt; padding: 12pt; margin-bottom: 12pt; }
    .signature-line { border-bottom: 1pt solid #000; width: 200pt; display: inline-block; margin-top: 8pt; }
  </style>
</head>
<body>
  <div class="page">
    <div class="urgent-header">
      <h1 style="margin: 0; font-size: 18pt;">SAFETY ESCALATION REPORT</h1>
      <p style="margin: 4pt 0 0 0; opacity: 0.9;">Immediate Action Required</p>
    </div>
    <div class="urgent-body">
      <div class="two-col" style="margin-bottom: 16pt;">
        <div>
          <p><strong>Pupil:</strong> ${data.pupilInitials}</p>
          <p><strong>Year Group:</strong> ${data.yearGroup}</p>
          <p><strong>School:</strong> ${data.school.name}</p>
        </div>
        <div>
          <p><strong>Date:</strong> ${date}</p>
          <p><strong>Time:</strong> ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
          <p><strong>Key Adults:</strong> ${data.keyAdults || 'Not specified'}</p>
        </div>
      </div>

      <h2 style="color: #dc2626;">Safety Concerns Identified</h2>

      ${data.safetyTriage ? `
      <div style="margin-bottom: 16pt;">
        <div class="concern-item">
          <div class="concern-icon ${data.safetyTriage.immediateRisk ? 'concern-yes' : 'concern-no'}">
            ${data.safetyTriage.immediateRisk ? '!' : '-'}
          </div>
          <div>
            <strong>Immediate risk to self or others</strong>
            ${data.safetyTriage.immediateRisk ? '<br><span style="color: #dc2626;">This pupil may pose an immediate risk. Ensure appropriate supervision.</span>' : ''}
          </div>
        </div>

        <div class="concern-item">
          <div class="concern-icon ${data.safetyTriage.weaponsOrSeriousHarm ? 'concern-yes' : 'concern-no'}">
            ${data.safetyTriage.weaponsOrSeriousHarm ? '!' : '-'}
          </div>
          <div>
            <strong>Weapons or serious harm incidents</strong>
            ${data.safetyTriage.weaponsOrSeriousHarm ? '<br><span style="color: #dc2626;">History of or current concern about weapons or serious harm.</span>' : ''}
          </div>
        </div>

        <div class="concern-item">
          <div class="concern-icon ${data.safetyTriage.missingEpisodes ? 'concern-yes' : 'concern-no'}">
            ${data.safetyTriage.missingEpisodes ? '!' : '-'}
          </div>
          <div>
            <strong>Missing episodes or absconding</strong>
            ${data.safetyTriage.missingEpisodes ? '<br><span style="color: #dc2626;">Pupil has left or attempted to leave school/supervision without permission.</span>' : ''}
          </div>
        </div>

        <div class="concern-item" style="border-bottom: none;">
          <div class="concern-icon ${data.safetyTriage.safeguardingConcern ? 'concern-yes' : 'concern-no'}">
            ${data.safetyTriage.safeguardingConcern ? '!' : '-'}
          </div>
          <div>
            <strong>Safeguarding concern</strong>
            ${data.safetyTriage.safeguardingConcern ? '<br><span style="color: #dc2626;">Safeguarding procedures may need to be followed.</span>' : ''}
          </div>
        </div>
      </div>

      ${data.safetyTriage.notes ? `
      <div class="card" style="background: #fef2f2;">
        <h3>Additional Information</h3>
        <p>${data.safetyTriage.notes}</p>
      </div>
      ` : ''}
      ` : '<p>Safety triage information not available.</p>'}

      <h2 style="color: #dc2626;">Required Actions</h2>
      <div class="action-box">
        <ol>
          <li><strong>Inform the Designated Safeguarding Lead (DSL) immediately</strong>
            <br><span style="color: #6b7280;">Share this document with the DSL. Do not delay.</span></li>
          <li><strong>Ensure appropriate adult supervision</strong>
            <br><span style="color: #6b7280;">The pupil should not be left unsupervised until risk has been assessed.</span></li>
          <li><strong>Consider referral to appropriate services</strong>
            <br><span style="color: #6b7280;">CAMHS, crisis team, social care, or police as appropriate to the situation.</span></li>
          <li><strong>Document all concerns and actions taken</strong>
            <br><span style="color: #6b7280;">Use school safeguarding recording systems (e.g., CPOMS, MyConcern).</span></li>
          <li><strong>Contact parents/carers if safe to do so</strong>
            <br><span style="color: #6b7280;">Discuss with DSL before contacting if there are safeguarding concerns about home.</span></li>
          <li><strong>Follow school safeguarding policy</strong>
            <br><span style="color: #6b7280;">This document does not replace established procedures.</span></li>
        </ol>
      </div>

      <div class="alert alert-danger" style="margin-top: 24pt;">
        <strong>Important:</strong> This escalation means the standard school-based support pathway is paused.
        Do not proceed with planning strategies or measures until the safety concerns have been addressed
        and the DSL has confirmed it is appropriate to continue.
      </div>

      <h2>Record of Actions</h2>
      <table>
        <thead>
          <tr>
            <th width="30%">Action</th>
            <th width="25%">Completed by</th>
            <th width="25%">Date/Time</th>
            <th width="20%">Initials</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>DSL informed</td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
          <tr>
            <td>Parents contacted</td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
          <tr>
            <td>External referral made</td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
          <tr>
            <td>Supervision arrangements</td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
        </tbody>
      </table>

      <div style="margin-top: 24pt;">
        <p><strong>DSL Signature:</strong> <span class="signature-line"></span></p>
        <p style="margin-top: 16pt;"><strong>Date:</strong> <span class="signature-line" style="width: 100pt;"></span></p>
      </div>
    </div>

    <div class="footer">
      <p><strong>Generated:</strong> ${timestamp}</p>
      <p><strong>Document ID:</strong> ESC-${data.id.substring(0, 8).toUpperCase()}</p>
      <p style="margin-top: 8pt;">This is a confidential safeguarding document. Handle in accordance with data protection and safeguarding policies.</p>
    </div>
  </div>
</body>
</html>
`
}
