import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function inr(value) {
  const num = Number(value || 0);
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function downloadPaymentReceiptPdf({ payment, company }) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const isReversed = payment.status === 'reversed';

  // Header bar
  doc.setFillColor(isReversed ? 190 : 217, isReversed ? 18 : 119, isReversed ? 60 : 6);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(company?.name || 'ShramSetu', 14, 12);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Salary Payment Receipt · ${payment.salaryMonth || '—'} · ${
      isReversed ? 'REVERSED' : 'COMPLETED'
    }`,
    14,
    20
  );
  if (company?.code) {
    doc.text(`Company Code: ${company.code}`, pageWidth - 14, 16, {
      align: 'right',
    });
  }

  // Receipt metadata
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Payment Receipt Details', 14, 38);

  const receiptNo = `RCP-${String(payment.id || '').slice(-8).toUpperCase()}`;

  autoTable(doc, {
    startY: 42,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3 },
    body: [
      ['Receipt Number', receiptNo, 'Payment Date', fmtDate(payment.transactionDate)],
      [
        'Worker Name',
        payment.worker?.name || '—',
        'Worker Code',
        payment.worker?.workerCode || '—',
      ],
      [
        'Designation',
        payment.worker?.designation || '—',
        'Salary Month',
        payment.salaryMonth || '—',
      ],
      [
        'Payment Method',
        payment.paymentMethod || '—',
        'Reference / UTR',
        payment.referenceNumber || '—',
      ],
      [
        'Recorded By',
        payment.recordedBy?.name || 'Company Admin',
        'Status',
        isReversed ? 'REVERSED' : 'PAID / COMPLETED',
      ],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
    },
  });

  let nextY = doc.lastAutoTable.finalY + 8;

  // Amount box
  const payrollInfo = payment.payroll || {};
  const rows = [['Salary Payment Amount', inr(payment.amount)]];
  if (payrollInfo.finalPayableSalary !== undefined) {
    rows.push(['Month Final Payable Salary', inr(payrollInfo.finalPayableSalary)]);
    rows.push(['Total Paid So Far (Month)', inr(payrollInfo.amountPaid || 0)]);
    rows.push(['Remaining Balance Due', inr(payrollInfo.balanceDue || 0)]);
  }

  autoTable(doc, {
    startY: nextY,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 3 },
    body: rows.map((r, idx) =>
      idx === 0
        ? [
            {
              content: r[0],
              styles: {
                fontStyle: 'bold',
                fontSize: 11.5,
                fillColor: isReversed ? [255, 228, 230] : [254, 243, 199],
              },
            },
            {
              content: r[1],
              styles: {
                fontStyle: 'bold',
                fontSize: 11.5,
                halign: 'right',
                fillColor: isReversed ? [255, 228, 230] : [254, 243, 199],
              },
            },
          ]
        : [r[0], { content: r[1], styles: { halign: 'right' } }]
    ),
  });

  if (payment.notes) {
    nextY = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Notes:', 14, nextY);
    doc.setFont('helvetica', 'normal');
    doc.text(String(payment.notes), 30, nextY);
  }

  if (isReversed) {
    nextY = doc.lastAutoTable.finalY + (payment.notes ? 16 : 8);
    doc.setTextColor(190, 18, 60);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `REVERSAL NOTICE (${fmtDate(payment.reversedAt)}): ${payment.reversalReason || 'Payment reversed by admin.'}`,
      14,
      nextY
    );
  }

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 14;
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'This is a system-generated salary payment receipt from ShramSetu. All figures are verified on the backend.',
    14,
    footerY
  );

  const safeCode = (payment.worker?.workerCode || 'worker').replace(/[^a-zA-Z0-9_-]/g, '');
  doc.save(`ShramSetu_Receipt_${safeCode}_${payment.salaryMonth || 'salary'}_${receiptNo}.pdf`);
}
