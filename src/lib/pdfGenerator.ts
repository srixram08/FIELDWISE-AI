import { jsPDF } from 'jspdf';
import type { QualityDossier } from '../shared/types.ts';

export function downloadDossierPdf(dossier: QualityDossier): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 52) {
      doc.addPage();
      y = 48;
    }
  };

  // Top Header Band
  doc.setFillColor(20, 24, 29);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('FIELDWISE AI', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(234, 88, 12);
  doc.text('Task Completion Quality Dossier', margin, 54);
  doc.setTextColor(207, 212, 220);
  doc.setFontSize(9);
  doc.text(`Dossier: ${dossier.dossierNumber}  |  Task: ${dossier.taskCode} v${dossier.taskPackVersion}`, margin, 70);
  doc.text(`Origin: ${dossier.dataOrigin}`, pageWidth - margin, 70, { align: 'right' });

  y = 110;

  // Prominent Disclaimer Box
  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(234, 88, 12);
  doc.setLineWidth(0.75);
  const discLines = doc.splitTextToSize(`IMPORTANT DISCLAIMER: ${dossier.disclaimer}`, maxWidth - 20);
  const discHeight = discLines.length * 13 + 16;
  doc.rect(margin, y, maxWidth, discHeight, 'FD');
  doc.setTextColor(154, 52, 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(discLines, margin + 10, y + 15);
  y += discHeight + 20;

  // Metadata Summary
  doc.setTextColor(28, 33, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Task & Session Identification', margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const metaRows = [
    ['Title', dossier.title],
    ['Equipment Unit', dossier.equipmentTag],
    ['Facility Location', dossier.facilityLocation],
    ['Frontline Worker', dossier.workerName],
    ['Generated At', new Date(dossier.generatedAt).toLocaleString()],
    ['Workflow Status (Deterministic)', dossier.workflowStatus],
    ['Reviewer Sign-Off', dossier.reviewedBy ? `${dossier.reviewedBy} (${new Date(dossier.reviewedAt || '').toLocaleString()})` : 'Pending authorized technical review'],
    [
      'Provenance Integrity',
      dossier.provenanceDigest
        ? `${dossier.provenanceAlgorithm || 'SHA-256'}: ${dossier.provenanceDigest}`
        : 'Unsealed legacy snapshot (no SHA-256 digest recorded)',
    ],
  ];
  metaRows.forEach(([label, val]) => {
    ensureSpace(16);
    doc.setTextColor(99, 108, 120);
    doc.text(`${label}:`, margin, y);
    doc.setTextColor(28, 33, 39);
    const valLines = doc.splitTextToSize(val, maxWidth - 150);
    doc.text(valLines, margin + 150, y);
    y += Math.max(14, valLines.length * 12);
  });

  y += 12;

  // Executive Summary
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(28, 33, 39);
  doc.text(`2. Executive Summary (${dossier.narrativeMode})`, margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(47, 53, 61);
  const narrLines = doc.splitTextToSize(dossier.narrativeSummary, maxWidth);
  doc.text(narrLines, margin, y);
  y += narrLines.length * 13 + 16;

  // Checklist Evaluations & Uncertainty Ledger
  ensureSpace(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(28, 33, 39);
  doc.text('3. Checklist Verification & Uncertainty Ledger', margin, y);
  y += 16;

  dossier.evaluations.forEach((ev) => {
    const line1 = `${ev.requirementId}: ${ev.title}  [${ev.status} | Uncertainty: ${ev.uncertaintyLevel}]`;
    const rLines = doc.splitTextToSize(`Reported: ${ev.workerReportedSummary}`, maxWidth - 14);
    const sLines = doc.splitTextToSize(`Supported: ${ev.evidenceSupportedSummary}`, maxWidth - 14);
    const ratLines = doc.splitTextToSize(`Rule Note: ${ev.rationale}`, maxWidth - 14);
    const blockH = 22 + (rLines.length + sLines.length + ratLines.length) * 11;
    ensureSpace(blockH + 8);

    doc.setDrawColor(226, 229, 233);
    doc.setFillColor(246, 247, 248);
    doc.rect(margin, y, maxWidth, blockH, 'FD');
    doc.setTextColor(20, 24, 29);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(line1, maxWidth - 14), margin + 7, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(70, 78, 89);
    let innerY = y + 26;
    doc.text(rLines, margin + 7, innerY);
    innerY += rLines.length * 11;
    doc.text(sLines, margin + 7, innerY);
    innerY += sLines.length * 11;
    doc.text(ratLines, margin + 7, innerY);
    y += blockH + 8;
  });

  // Evidence Register
  y += 8;
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(28, 33, 39);
  doc.text(`4. Evidence Register (${dossier.evidence.length} total, incl. immutable history)`, margin, y);
  y += 14;
  dossier.evidence.forEach((item) => {
    const hashTag = item.contentSha256 ? ` | SHA-256: ${item.contentSha256.slice(0, 12)}` : '';
    const lines = doc.splitTextToSize(
      `${item.id} [${item.requirementId}] ${item.filename} — ${item.isActive ? 'ACTIVE' : `SUPERSEDED by ${item.supersededById}`}${hashTag} | Blur: ${item.qualityAssessment.blurStatus}, Visibility: ${item.qualityAssessment.visibility}, Lighting: ${item.qualityAssessment.lighting} | ${item.aiDescription}`,
      maxWidth
    );
    ensureSpace(lines.length * 11 + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(47, 53, 61);
    doc.text(lines, margin, y);
    y += lines.length * 11 + 6;
  });

  // Challenges & Contradictions
  y += 8;
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(28, 33, 39);
  doc.text('5. Evidence Challenges & Cross-Modal Contradictions', margin, y);
  y += 14;
  if (dossier.challenges.length === 0 && dossier.contradictions.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(99, 108, 120);
    doc.text('No evidence challenges or contradictions recorded.', margin, y);
    y += 16;
  } else {
    dossier.challenges.forEach((ch) => {
      const lines = doc.splitTextToSize(
        `Challenge ${ch.id} (${ch.requirementId} · ${ch.category} · ${ch.status}): ${ch.reason} Action: ${ch.requestedAction}`,
        maxWidth
      );
      ensureSpace(lines.length * 11 + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(154, 52, 18);
      doc.text(lines, margin, y);
      y += lines.length * 11 + 6;
    });
    dossier.contradictions.forEach((ct) => {
      const lines = doc.splitTextToSize(
        `Conflict ${ct.id} (${ct.requirementId} · ${ct.status}): ${ct.statementA} vs. ${ct.statementB}. ${ct.explanation}`,
        maxWidth
      );
      ensureSpace(lines.length * 11 + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(153, 27, 27);
      doc.text(lines, margin, y);
      y += lines.length * 11 + 6;
    });
  }

  // Reviewer Comments
  if (dossier.reviewerComments.length > 0) {
    y += 8;
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(28, 33, 39);
    doc.text('6. Authorized Reviewer Notes', margin, y);
    y += 14;
    dossier.reviewerComments.forEach((rc) => {
      const lines = doc.splitTextToSize(
        `${rc.authorName} (${rc.authorRole}, ${rc.action}) · ${new Date(rc.timestamp).toLocaleString()}: ${rc.comment}`,
        maxWidth
      );
      ensureSpace(lines.length * 11 + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(47, 53, 61);
      doc.text(lines, margin, y);
      y += lines.length * 11 + 6;
    });
  }

  // Footer across all pages
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 229, 233);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(140, 149, 162);
    const digestFooter = dossier.provenanceDigest ? ` · SHA256:${dossier.provenanceDigest.slice(0, 10)}` : '';
    doc.text(
      `FIELDWISE AI · Non-certifying Evidence Assessment Dossier · ${dossier.dossierNumber}${digestFooter}`,
      margin,
      pageHeight - 22
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 22, { align: 'right' });
  }

  doc.save(`${dossier.dossierNumber}_Quality_Dossier.pdf`);
}
