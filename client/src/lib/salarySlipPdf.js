import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function inr(value) {
  const num = Number(value || 0);
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadSalarySlipPdf({ payroll, company }) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(217, 119, 6); // ShramSetu amber-600
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(company?.name || 'ShramSetu', 14, 12);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Salary Slip · ${payroll.month} · Status: ${payroll.status.toUpperCase()}`,
    14,
    20
  );
  if (company?.code) {
    doc.text(`Company Code: ${company.code}`, pageWidth - 14, 16, {
      align: 'right',
    });
  }

  // Worker snapshot box
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Employee Details', 14, 37);

  autoTable(doc, {
    startY: 40,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.8 },
    body: [
      ['Name', payroll.workerSnapshot?.name || '—', 'Worker Code', payroll.workerSnapshot?.workerCode || '—'],
      ['Designation', payroll.workerSnapshot?.designation || '—', 'Pay Type', String(payroll.wageTypeSnapshot).toUpperCase()],
      ['Site', payroll.workerSnapshot?.siteName || '—', 'Project', payroll.workerSnapshot?.projectName || '—'],
      [
        'Pay Month',
        payroll.month,
        'Approved On',
        payroll.approvedAt
          ? new Date(payroll.approvedAt).toLocaleDateString('en-IN')
          : 'Draft (Not approved)',
      ],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 32 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 32 },
    },
  });

  // Rates used & day counts
  let nextY = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.text('Attendance & Rate Summary', 14, nextY);

  const ratesText = (payroll.ratesUsed || [])
    .map(
      (r) =>
        `${inr(r.amount)} (${r.workerType}, from ${r.effectiveFrom})`
    )
    .join('; ') || `${inr(payroll.wageRateSnapshot)} (${payroll.wageTypeSnapshot})`;

  autoTable(doc, {
    startY: nextY + 3,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.8 },
    body: [
      ['Working Days (Month)', String(payroll.workingDaysInMonth), 'Present Days', String(payroll.presentDays)],
      ['Half Days', String(payroll.halfDays), 'Paid Leave', String(payroll.paidLeaveDays)],
      ['Absent / Unmarked', `${payroll.absentDays} / ${payroll.unmarkedDays}`, 'Total Payable Days', String(payroll.payableDays)],
      ['Weekly Off / Holidays', `${payroll.weeklyOffCount} / ${payroll.holidayCount}`, 'Not Joined Days', String(payroll.notJoinedDays)],
      ['Rate(s) Applied', { content: ratesText, colSpan: 3 }],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 42 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 42 },
    },
  });

  // Earnings & Deductions table
  nextY = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.text('Earnings & Deductions', 14, nextY);

  const rows = [
    [
      'Gross Pay (based on attendance & rate history)',
      'Earning',
      inr(payroll.grossPay),
    ],
  ];

  for (const adj of payroll.adjustments || []) {
    rows.push([
      adj.reason,
      adj.type === 'bonus' ? 'Bonus' : 'Deduction',
      adj.type === 'bonus' ? `+ ${inr(adj.amount)}` : `- ${inr(adj.amount)}`,
    ]);
  }

  autoTable(doc, {
    startY: nextY + 3,
    head: [['Description', 'Type', 'Amount']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 2: { halign: 'right' } },
  });

  // Advance payment details table (if any paid advances were deducted)
  const advanceDetails = payroll.advanceDeductionDetails || [];
  if (advanceDetails.length > 0) {
    nextY = doc.lastAutoTable.finalY + 8;
    doc.setFont('helvetica', 'bold');
    doc.text('Advance Payment Details', 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      head: [['Request Date', 'Approved', 'Paid Date', 'Method / Ref', 'Paid Amount']],
      body: advanceDetails.map((a) => [
        a.requestDate ? new Date(a.requestDate).toLocaleDateString('en-IN') : '—',
        inr(a.amountApproved ?? a.amountRequested),
        a.paymentDate ? new Date(a.paymentDate).toLocaleDateString('en-IN') : '—',
        `${a.paymentMethod || '—'}${a.transactionReference ? ` (${a.transactionReference})` : ''}${
          a.carriedForwardFromMonth ? ` [Carried from ${a.carriedForwardFromMonth}]` : ''
        }`,
        `- ${inr(a.amountPaid)}`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [180, 83, 9], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: { 4: { halign: 'right' } },
    });
  }

  // Totals box
  nextY = doc.lastAutoTable.finalY + 6;
  const finalPayable = payroll.finalPayableSalary ?? payroll.netPay;
  const totalRows = [
    ['Gross Earned Salary', inr(payroll.grossPay)],
    ['Bonus', `+ ${inr(payroll.bonusTotal)}`],
    ['Other Deductions', `- ${inr(payroll.deductionTotal)}`],
    ['Advance Deduction (Applied)', `- ${inr(payroll.totalAdvancePaid || 0)}`],
  ];
  if ((payroll.advanceExcessCarryForward || 0) > 0) {
    totalRows.push([
      'Excess Advance Carried Forward to Next Month',
      inr(payroll.advanceExcessCarryForward),
    ]);
  }
  totalRows.push([
    { content: 'FINAL PAYABLE SALARY', styles: { fontStyle: 'bold', fontSize: 12, fillColor: [254, 243, 199] } },
    { content: inr(finalPayable), styles: { fontStyle: 'bold', fontSize: 12, halign: 'right', fillColor: [254, 243, 199] } },
  ]);
  if (payroll.status === 'approved') {
    totalRows.push(['Salary Paid', inr(payroll.amountPaid || 0)]);
    totalRows.push(['Balance Due', inr(payroll.balanceDue ?? Math.max(0, finalPayable - (payroll.amountPaid || 0)))]);
  }
  autoTable(doc, {
    startY: nextY,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 2.5 },
    body: totalRows,
    columnStyles: { 1: { halign: 'right' } },
  });

  // Footer note
  const footerY = doc.internal.pageSize.getHeight() - 14;
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'This is a system-generated salary slip from ShramSetu. All figures are calculated on the backend.',
    14,
    footerY
  );

  const safeCode = (payroll.workerSnapshot?.workerCode || 'worker').replace(/[^a-zA-Z0-9_-]/g, '');
  doc.save(`ShramSetu_Slip_${safeCode}_${payroll.month}.pdf`);
}
