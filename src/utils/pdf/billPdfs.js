// Rent & Bills PDF generators (Receipts, Batch Pack, Landscape Bill Summary, Bills Register)
import {
  COLORS,
  STATUS_STYLES,
  EPS,
  sanitizePdfText,
  toNumber,
  formatNumber,
  formatMoney,
  formatPdfDate,
  isDateOverdue,
  slugifyFilename,
  getDateTag,
  generateRefCode,
  normalizeOutputOptions,
  resolveMemberDisplayName,
} from './pdfTheme.js';
import {
  createPdfContext,
  drawDocumentHeader,
  startFreshPage,
  drawMetaCard,
  drawKpiGrid,
  drawProgressBar,
  drawSectionHeader,
  drawHorizontalBarChart,
  drawTable,
  drawCalloutBox,
  drawSignatureRow,
  finalizePdf,
} from './pdfEngine.js';
import { getDisplayName } from '../displayName.js';

const CATEGORY_PALETTE = [
  [16, 185, 129],  // Emerald
  [14, 165, 233],  // Sky
  [245, 158, 11],  // Amber
  [99, 102, 241],  // Indigo
  [236, 72, 153],  // Pink
  [20, 184, 166],  // Teal
  [249, 115, 22],  // Orange
  [139, 92, 246],  // Violet
];

const formatMatrixAmt = (val) => {
  const n = Math.round(toNumber(val) * 100) / 100;
  return Number.isInteger(n) ? formatNumber(n, 0) : formatNumber(n, 2);
};

const getBillCategoriesForMember = (bill, memberAmounts, memberPayments) => {
  const ordered = [];
  const seen = new Set();
  const push = (cat) => {
    const clean = String(cat || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      ordered.push(clean);
    }
  };
  if (Array.isArray(bill?.categories)) bill.categories.forEach(push);
  Object.keys(memberAmounts || {}).forEach(push);
  Object.keys(memberPayments || {}).forEach(push);

  const nonZero = ordered.filter(
    (cat) => toNumber(memberAmounts?.[cat]) > EPS || toNumber(memberPayments?.[cat]) > EPS
  );
  return nonZero.length > 0 ? nonZero : ordered;
};

/**
 * Render a single member's bill statement/receipt onto the current PDF page(s).
 */
export const renderMemberReceiptContent = (
  ctx,
  bill = {},
  member = {},
  memberAmounts = {},
  memberPayments = {},
  { householdName = '' } = {}
) => {
  const safeHousehold = sanitizePdfText(
    householdName || bill?.householdName,
    'Household'
  );
  const displayName = sanitizePdfText(getDisplayName(member), member?.name || 'Member');
  const fullName =
    member?.nickname && member?.name && member.nickname !== member.name
      ? `${displayName} (${sanitizePdfText(member.name)})`
      : displayName;

  const categories = getBillCategoriesForMember(bill, memberAmounts, memberPayments);

  let totalDue = 0;
  let totalPaid = 0;
  const rows = categories.map((cat) => {
    const due = toNumber(memberAmounts?.[cat]);
    const paid = toNumber(memberPayments?.[cat]);
    const rem = Math.max(0, due - paid);
    const cleanRem = rem < 0.01 ? 0 : rem;

    totalDue += due;
    totalPaid += paid;

    let statusBadge = { type: 'badge', label: 'No Due', variant: 'neutral' };
    if (due > EPS) {
      if (paid >= due - EPS) {
        statusBadge = { type: 'badge', label: 'Paid', variant: 'success' };
      } else if (paid > EPS) {
        statusBadge = { type: 'badge', label: 'Partial', variant: 'warning' };
      } else {
        statusBadge = { type: 'badge', label: 'Unpaid', variant: 'danger' };
      }
    }

    return [
      { text: sanitizePdfText(cat, 'Category'), bold: true },
      { text: formatMoney(due) },
      {
        text: formatMoney(paid),
        color: paid > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted,
      },
      {
        text: formatMoney(cleanRem),
        bold: cleanRem > EPS,
        color: cleanRem > EPS ? STATUS_STYLES.danger.text : COLORS.inkMuted,
      },
      statusBadge,
    ];
  });

  const remaining = Math.max(0, totalDue - totalPaid);
  const cleanRemaining = remaining < 0.01 ? 0 : remaining;
  const isPaid = totalPaid >= totalDue - EPS && totalDue > 0;
  const isOverdue = isDateOverdue(bill?.dueDate, isPaid);
  const pct = totalDue > EPS ? Math.min(100, (totalPaid / totalDue) * 100) : 100;

  let headerBadge = { label: 'UNPAID', variant: 'danger' };
  if (totalDue <= EPS) {
    headerBadge = { label: 'NO DUES', variant: 'neutral' };
  } else if (isPaid) {
    headerBadge = { label: 'FULLY PAID', variant: 'success' };
  } else if (totalPaid > EPS) {
    headerBadge = {
      label: isOverdue ? 'PARTIAL (OVERDUE)' : 'PARTIALLY PAID',
      variant: 'warning',
    };
  } else if (isOverdue) {
    headerBadge = { label: 'OVERDUE', variant: 'danger' };
  }

  const refId = generateRefCode(
    'RCP',
    `${bill?.id || bill?.description || 'bill'}-${member?.uid || displayName}`
  );

  drawDocumentHeader(ctx, {
    docType: 'BILL STATEMENT & RECEIPT',
    title: bill?.description || 'Rent & Utility Bill',
    subtitle: `Household: ${safeHousehold}`,
    statusBadge: headerBadge,
    refId,
    metaLines: [
      `Issued: ${formatPdfDate(new Date())}`,
      `Due: ${formatPdfDate(bill?.dueDate)}`,
    ],
  });

  const contactParts = [];
  if (member?.mobileNumber) contactParts.push(sanitizePdfText(member.mobileNumber));
  if (member?.email) contactParts.push(sanitizePdfText(member.email));
  const contactStr = contactParts.join('  |  ') || 'N/A';

  drawMetaCard(
    ctx,
    [
      { label: 'Bill To (Member)', value: fullName },
      {
        label: 'Member Type',
        value: member?.isRentOnly ? 'Rent-Only Member' : 'Household Member',
      },
      { label: 'Contact', value: contactStr },
      {
        label: 'Due Date',
        value: formatPdfDate(bill?.dueDate),
        valueColor: isOverdue ? STATUS_STYLES.danger.text : COLORS.inkPrimary,
        badge: isOverdue ? { label: 'OVERDUE', variant: 'danger' } : null,
      },
      { label: 'Managed By', value: bill?.createdByName || 'Household Manager' },
      { label: 'Statement Date', value: formatPdfDate(new Date()) },
    ],
    { columns: 2, title: 'Statement Details' }
  );

  drawKpiGrid(ctx, [
    {
      label: 'Total Billed',
      value: formatMoney(totalDue),
      subtext: `${categories.length} bill ${categories.length === 1 ? 'category' : 'categories'}`,
      variant: 'brand',
    },
    {
      label: 'Amount Paid',
      value: formatMoney(totalPaid),
      subtext: `${pct.toFixed(1)}% settled`,
      variant: totalPaid > EPS ? 'success' : 'neutral',
    },
    {
      label: 'Balance Due',
      value: formatMoney(cleanRemaining),
      subtext: cleanRemaining > EPS ? (isOverdue ? 'Payment overdue' : 'Remaining payable') : 'Account settled',
      variant: cleanRemaining > EPS ? 'danger' : 'success',
    },
  ]);

  drawProgressBar(ctx, {
    label: 'Payment Settlement Progress',
    percent: pct,
    rightText: `${pct.toFixed(1)}%  (${formatMoney(totalPaid)} / ${formatMoney(totalDue)})`,
    variant: isPaid ? 'success' : totalPaid > EPS ? 'warning' : 'danger',
  });

  drawSectionHeader(ctx, 'Itemized Bill Breakdown', {
    rightText: 'Currency: BDT',
  });

  drawTable(ctx, {
    columns: [
      { header: 'Category', weight: 2.3, align: 'left' },
      { header: 'Billed (BDT)', weight: 1.2, align: 'right', type: 'money' },
      { header: 'Paid (BDT)', weight: 1.2, align: 'right', type: 'money' },
      { header: 'Balance (BDT)', weight: 1.2, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 26, align: 'center', type: 'badge' },
    ],
    rows,
    footerRow: [
      { text: 'Total', bold: true },
      { text: formatMoney(totalDue), bold: true },
      { text: formatMoney(totalPaid), bold: true, color: STATUS_STYLES.success.text },
      {
        text: formatMoney(cleanRemaining),
        bold: true,
        color: cleanRemaining > EPS ? STATUS_STYLES.danger.text : STATUS_STYLES.success.text,
      },
      headerBadge.label === 'NO DUES'
        ? { type: 'badge', label: 'Settled', variant: 'neutral' }
        : {
            type: 'badge',
            label: isPaid ? 'Paid' : totalPaid > EPS ? 'Partial' : 'Unpaid',
            variant: isPaid ? 'success' : totalPaid > EPS ? 'warning' : 'danger',
          },
    ],
    emptyText: 'No itemized bill categories recorded for this member.',
  });

  if (bill?.notes) {
    drawCalloutBox(ctx, {
      title: 'Bill Notes',
      text: bill.notes,
      variant: 'info',
    });
  }

  if (bill?.paymentNotes) {
    drawCalloutBox(ctx, {
      title: 'Payment Notes',
      text: bill.paymentNotes,
      variant: 'success',
    });
  }

  const footerReminder = isPaid
    ? 'Thank you! This bill statement is settled in full.'
    : isOverdue
    ? `Reminder: Payment of ${formatMoney(cleanRemaining)} is overdue. Please settle promptly.`
    : `Please settle the remaining balance of ${formatMoney(cleanRemaining)} on or before ${formatPdfDate(bill?.dueDate)}.`;

  drawSignatureRow(ctx, {
    leftTitle: 'Issued By',
    leftName: bill?.createdByName || 'Household Manager',
    rightTitle: 'Billed Member',
    rightName: displayName,
    note: footerReminder,
  });
};

/**
 * Generate a polished Portrait A4 PDF receipt/statement for one member.
 * Maintains signature compatibility with legacy callers.
 */
export const generateRentBillReceipt = (
  bill = {},
  member = {},
  memberAmounts = {},
  memberPayments = {},
  filenameOrOptions = null
) => {
  const defaultName = `receipt-${slugifyFilename(bill?.description, 'bill')}-${slugifyFilename(
    getDisplayName(member),
    'member'
  )}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${bill?.description || 'Bill'} - ${getDisplayName(member)}`,
    subject: 'Member Rent & Bill Statement',
    docType: 'BILL STATEMENT & RECEIPT',
  });

  renderMemberReceiptContent(ctx, bill, member, memberAmounts, memberPayments, {
    householdName: bill?.householdName,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Official Household Bill Statement',
    output,
  });
};

/**
 * Generate a multi-page PDF pack containing individual receipt pages for every
 * member with billable amounts on this bill.
 */
export const generateAllMemberReceiptsPdf = (
  bill = {},
  allMembers = [],
  householdName = '',
  filenameOrOptions = null
) => {
  const mca = bill?.memberCategoryAmounts || {};
  const mcp = bill?.memberCategoryPayments || {};
  const breakdown = Array.isArray(bill?.memberBreakdown) ? bill.memberBreakdown : [];

  const candidateIds = new Set([
    ...Object.keys(mca),
    ...breakdown.map((b) => b?.memberId).filter(Boolean),
  ]);

  const billableMembers = Array.from(candidateIds)
    .map((memberId) => {
      const amounts = mca[memberId] || {};
      const payments = mcp[memberId] || {};
      const totalDue = Object.values(amounts).reduce((s, v) => s + toNumber(v), 0);
      const totalPaid = Object.values(payments).reduce((s, v) => s + toNumber(v), 0);
      const memberObj =
        allMembers.find((m) => m && (m.uid === memberId || m.id === memberId)) || {
          uid: memberId,
          name: resolveMemberDisplayName(memberId, allMembers, breakdown),
        };
      return {
        memberId,
        memberObj,
        amounts,
        payments,
        totalDue,
        totalPaid,
        sortName: resolveMemberDisplayName(memberId, allMembers, breakdown),
      };
    })
    .filter((entry) => entry.totalDue > EPS || entry.totalPaid > EPS)
    .sort((a, b) => a.sortName.localeCompare(b.sortName));

  if (billableMembers.length === 0) {
    throw new Error('No members with billable amounts found for this bill.');
  }

  const defaultName = `all-receipts-${slugifyFilename(bill?.description, 'bill')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${bill?.description || 'Bill'} - All Member Receipts`,
    subject: 'Consolidated Member Bill Receipts Pack',
    docType: 'MEMBER RECEIPTS PACK',
  });

  billableMembers.forEach((entry, idx) => {
    if (idx > 0) {
      startFreshPage(ctx, { fullHeader: true });
    }
    renderMemberReceiptContent(
      ctx,
      { ...bill, householdName: householdName || bill?.householdName },
      entry.memberObj,
      entry.amounts,
      entry.payments,
      { householdName: householdName || bill?.householdName }
    );
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: `Batch Member Receipts (${billableMembers.length} members)  |  Official Statement`,
    output,
  });
};

/**
 * Generate an executive Landscape A4 Summary PDF for a full bill
 * (KPIs, Category Distribution vector bar chart, Member Breakdown Matrix).
 */
export const generateBillSummaryPdf = (
  bill = {},
  allMembers = [],
  householdName = '',
  filenameOrOptions = null
) => {
  const defaultName = `bill-summary-${slugifyFilename(bill?.description, 'bill')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const mca = bill?.memberCategoryAmounts || {};
  const mcp = bill?.memberCategoryPayments || {};
  const breakdown = Array.isArray(bill?.memberBreakdown) ? bill.memberBreakdown : [];

  // Collect ordered categories
  const categorySet = new Set(Array.isArray(bill?.categories) ? bill.categories : []);
  Object.values(mca).forEach((catMap) => {
    Object.keys(catMap || {}).forEach((cat) => categorySet.add(cat));
  });
  const categories = Array.from(categorySet);

  // Collect unique member IDs
  const memberIdSet = new Set([
    ...Object.keys(mca),
    ...breakdown.map((b) => b?.memberId).filter(Boolean),
  ]);

  let allMemberIds = Array.from(memberIdSet);
  const activeMemberIds = allMemberIds.filter((id) => {
    const due = Object.values(mca[id] || {}).reduce((s, v) => s + toNumber(v), 0);
    const paid = Object.values(mcp[id] || {}).reduce((s, v) => s + toNumber(v), 0);
    return due > EPS || paid > EPS;
  });
  const memberIds = (activeMemberIds.length > 0 ? activeMemberIds : allMemberIds).sort((a, b) =>
    resolveMemberDisplayName(a, allMembers, breakdown).localeCompare(
      resolveMemberDisplayName(b, allMembers, breakdown)
    )
  );

  // Compute category totals & collected totals
  const categoryTotals = {};
  const categoryCollected = {};
  categories.forEach((cat) => {
    categoryTotals[cat] = 0;
    categoryCollected[cat] = 0;
  });

  memberIds.forEach((memberId) => {
    categories.forEach((cat) => {
      categoryTotals[cat] += toNumber(mca?.[memberId]?.[cat]);
      categoryCollected[cat] += toNumber(mcp?.[memberId]?.[cat]);
    });
  });

  const computedTotal = Object.values(categoryTotals).reduce((s, v) => s + v, 0);
  const totalBill = computedTotal > EPS ? computedTotal : toNumber(bill?.totalAmount);
  const computedPaid = Object.values(categoryCollected).reduce((s, v) => s + v, 0);
  const totalPaid =
    computedPaid > EPS || Object.keys(mcp).length > 0
      ? computedPaid
      : toNumber(bill?.paidAmount);
  const totalDue = Math.max(0, totalBill - totalPaid);
  const cleanTotalDue = totalDue < 0.01 ? 0 : totalDue;
  const pct = totalBill > EPS ? Math.min(100, (totalPaid / totalBill) * 100) : 100;
  const isFullyPaid = totalPaid >= totalBill - EPS && totalBill > 0;
  const isOverdue = isDateOverdue(bill?.dueDate, isFullyPaid);

  let paidMembersCount = 0;
  memberIds.forEach((memberId) => {
    const mDue = categories.reduce((s, cat) => s + toNumber(mca?.[memberId]?.[cat]), 0);
    const mPaid = categories.reduce((s, cat) => s + toNumber(mcp?.[memberId]?.[cat]), 0);
    if (mDue > EPS && mPaid >= mDue - EPS) paidMembersCount++;
  });

  let statusBadge = { label: 'UNPAID', variant: 'danger' };
  if (totalBill <= EPS) statusBadge = { label: 'NO DUES', variant: 'neutral' };
  else if (isFullyPaid) statusBadge = { label: 'FULLY COLLECTED', variant: 'success' };
  else if (totalPaid > EPS) {
    statusBadge = {
      label: isOverdue ? 'PARTIAL (OVERDUE)' : 'PARTIAL',
      variant: 'warning',
    };
  } else if (isOverdue) {
    statusBadge = { label: 'OVERDUE', variant: 'danger' };
  }

  const safeHousehold = sanitizePdfText(householdName || bill?.householdName, 'Household');
  const ctx = createPdfContext({
    orientation: 'landscape',
    title: bill?.description || 'Rent & Bills Summary',
    subject: 'Consolidated Rent & Bills Summary',
    docType: 'RENT & BILLS SUMMARY',
    subtitle: `Household: ${safeHousehold}`,
  });

  drawDocumentHeader(ctx, {
    docType: 'RENT & BILLS SUMMARY',
    title: bill?.description || 'Rent & Utility Bill',
    subtitle: `Household: ${safeHousehold}`,
    statusBadge,
    refId: generateRefCode('BILL', bill?.id || bill?.description),
    metaLines: [
      `Generated: ${formatPdfDate(new Date())}`,
      `Due Date: ${formatPdfDate(bill?.dueDate)}`,
    ],
  });

  drawMetaCard(
    ctx,
    [
      { label: 'Household', value: safeHousehold },
      {
        label: 'Due Date',
        value: formatPdfDate(bill?.dueDate),
        valueColor: isOverdue ? STATUS_STYLES.danger.text : COLORS.inkPrimary,
        badge: isOverdue ? { label: 'OVERDUE', variant: 'danger' } : null,
      },
      { label: 'Managed By', value: bill?.createdByName || 'Household Manager' },
      {
        label: 'Bill Scope',
        value: `${memberIds.length} Members  |  ${categories.length} Categories`,
      },
    ],
    { columns: 4 }
  );

  drawKpiGrid(ctx, [
    {
      label: 'Total Bill Amount',
      value: formatMoney(totalBill),
      subtext: `${categories.length} categories included`,
      variant: 'brand',
    },
    {
      label: 'Collected (Paid)',
      value: formatMoney(totalPaid),
      subtext: `${paidMembersCount} of ${memberIds.length} members settled`,
      variant: totalPaid > EPS ? 'success' : 'neutral',
    },
    {
      label: 'Outstanding (Due)',
      value: formatMoney(cleanTotalDue),
      subtext: cleanTotalDue > EPS ? (isOverdue ? 'Past due date' : 'Pending collection') : 'Fully settled',
      variant: cleanTotalDue > EPS ? 'danger' : 'success',
    },
    {
      label: 'Collection Rate',
      value: `${pct.toFixed(1)}%`,
      subtext: `${memberIds.length - paidMembersCount} members with balance`,
      variant: isFullyPaid ? 'success' : totalPaid > EPS ? 'warning' : 'danger',
    },
  ]);

  drawProgressBar(ctx, {
    label: 'Overall Collection Progress',
    percent: pct,
    rightText: `${pct.toFixed(1)}% Collected  (${formatMoney(totalPaid)} / ${formatMoney(totalBill)})`,
    variant: isFullyPaid ? 'success' : totalPaid > EPS ? 'warning' : 'danger',
  });

  // Category Distribution Bar Chart
  drawSectionHeader(ctx, 'Category Distribution', {
    rightText: 'Billed vs Collected (BDT)',
  });

  const barItems = categories.map((cat, idx) => {
    const billed = categoryTotals[cat] || 0;
    const col = categoryCollected[cat] || 0;
    const catPct = billed > EPS ? Math.min(100, (col / billed) * 100).toFixed(0) : '0';
    return {
      label: cat,
      value: billed,
      subLabel: `Collected: ${formatMoney(col)} (${catPct}%)`,
      color: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
    };
  });

  drawHorizontalBarChart(ctx, barItems, {
    valueFormatter: (v) => formatMoney(v),
    maxItems: 12,
    emptyText: 'No category totals available.',
  });

  // Member Breakdown Matrix
  drawSectionHeader(ctx, 'Member Breakdown Matrix', {
    legend: [
      { label: 'Paid', variant: 'success' },
      { label: 'Partial (Paid/Total + Due)', variant: 'warning' },
      { label: 'Unpaid', variant: 'danger' },
      { label: 'Currency: BDT', variant: 'neutral' },
    ],
  });

  const numCats = categories.length;
  const memberColW = numCats > 6 ? 34 : 42;
  const summaryTotalW = numCats > 6 ? 20 : 23;
  const summaryPaidW = numCats > 6 ? 20 : 23;
  const summaryDueW = numCats > 6 ? 20 : 23;
  const statusColW = numCats > 6 ? 19 : 21;
  const matrixFontSize = numCats > 6 ? 6.8 : numCats > 4 ? 7.4 : 8.0;
  const matrixHeaderSize = numCats > 6 ? 6.6 : 7.2;

  const matrixColumns = [
    { header: 'Member', fixedWidth: memberColW, align: 'left' },
    ...categories.map((cat) => ({
      header: sanitizePdfText(cat, 'Category'),
      weight: 1,
      align: 'center',
      type: 'matrixCell',
    })),
    { header: 'Total', fixedWidth: summaryTotalW, align: 'right', type: 'money' },
    { header: 'Paid', fixedWidth: summaryPaidW, align: 'right', type: 'money' },
    { header: 'Due', fixedWidth: summaryDueW, align: 'right', type: 'money' },
    { header: 'Status', fixedWidth: statusColW, align: 'center', type: 'badge' },
  ];

  const matrixRows = memberIds.map((memberId) => {
    const memberName = resolveMemberDisplayName(memberId, allMembers, breakdown);
    let mTotal = 0;
    let mPaid = 0;

    const catCells = categories.map((cat) => {
      const amt = toNumber(mca?.[memberId]?.[cat]);
      const paid = toNumber(mcp?.[memberId]?.[cat]);
      mTotal += amt;
      mPaid += paid;

      if (amt <= EPS) {
        return { type: 'matrixCell', status: 'zero', primaryText: '-' };
      }
      if (paid >= amt - EPS) {
        return {
          type: 'matrixCell',
          status: 'paid',
          primaryText: formatNumber(amt),
        };
      }
      if (paid > EPS) {
        const pctPaid = Math.min(100, Math.max(0, (paid / amt) * 100));
        const remCat = Math.max(0, amt - paid);
        return {
          type: 'matrixCell',
          status: 'partial',
          primaryText: `${formatMatrixAmt(paid)} / ${formatMatrixAmt(amt)}`,
          secondaryText: `Due: ${formatMatrixAmt(remCat)}`,
          progress: pctPaid,
        };
      }
      return {
        type: 'matrixCell',
        status: 'unpaid',
        primaryText: formatNumber(amt),
      };
    });

    const mDue = Math.max(0, mTotal - mPaid);
    const cleanMDue = mDue < 0.01 ? 0 : mDue;
    const mStatus =
      mTotal <= EPS
        ? { type: 'badge', label: 'None', variant: 'neutral' }
        : mPaid >= mTotal - EPS
        ? { type: 'badge', label: 'Paid', variant: 'success' }
        : mPaid > EPS
        ? { type: 'badge', label: 'Partial', variant: 'warning' }
        : { type: 'badge', label: 'Unpaid', variant: 'danger' };

    return [
      { text: memberName, bold: true },
      ...catCells,
      { text: formatNumber(mTotal), bold: true },
      {
        text: formatNumber(mPaid),
        color: mPaid > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted,
      },
      {
        text: formatNumber(cleanMDue),
        bold: cleanMDue > EPS,
        color: cleanMDue > EPS ? STATUS_STYLES.danger.text : COLORS.inkMuted,
      },
      mStatus,
    ];
  });

  const matrixFooter = [
    { text: 'Grand Total', bold: true },
    ...categories.map((cat) => ({
      type: 'text',
      text: formatNumber(categoryTotals[cat] || 0),
      align: 'center',
      bold: true,
    })),
    { text: formatNumber(totalBill), bold: true },
    { text: formatNumber(totalPaid), bold: true, color: STATUS_STYLES.success.text },
    {
      text: formatNumber(cleanTotalDue),
      bold: true,
      color: cleanTotalDue > EPS ? STATUS_STYLES.danger.text : STATUS_STYLES.success.text,
    },
    {
      type: 'badge',
      label: isFullyPaid ? 'Paid' : totalPaid > EPS ? 'Partial' : 'Unpaid',
      variant: isFullyPaid ? 'success' : totalPaid > EPS ? 'warning' : 'danger',
    },
  ];

  drawTable(ctx, {
    columns: matrixColumns,
    rows: matrixRows,
    footerRow: matrixFooter,
    fontSize: matrixFontSize,
    headerFontSize: matrixHeaderSize,
    cellPadX: 1.4,
    cellPadY: 1.6,
    emptyText: 'No member allocations recorded for this bill.',
  });

  if (bill?.notes) {
    drawCalloutBox(ctx, { title: 'Bill Notes', text: bill.notes, variant: 'info' });
  }
  if (bill?.paymentNotes) {
    drawCalloutBox(ctx, { title: 'Payment Notes', text: bill.paymentNotes, variant: 'success' });
  }

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Consolidated Rent & Bills Summary  |  Amounts in BDT',
    output,
  });
};

/**
 * Generate a Consolidated Rent & Bills Register Report across all bills
 * (or filtered to a specific member for non-manager view).
 */
export const generateRentBillsReportPdf = (
  rentBills = [],
  allMembers = [],
  householdName = '',
  options = {}
) => {
  const {
    isManager = true,
    memberId = null,
    memberName = '',
    filename: customFilename = null,
    output = 'save',
  } = options || {};

  const sourceBills = Array.isArray(rentBills) ? rentBills : [];
  const memberScoped = !isManager && !!memberId;

  const processedBills = sourceBills
    .map((bill) => {
      if (memberScoped) {
        const mca = bill?.memberCategoryAmounts?.[memberId];
        const mcp = bill?.memberCategoryPayments?.[memberId];
        const inBreakdown = Array.isArray(bill?.memberBreakdown)
          ? bill.memberBreakdown.some((m) => m?.memberId === memberId)
          : false;
        const legacyMatch = bill?.memberId === memberId;

        if (!mca && !inBreakdown && !legacyMatch) return null;

        let billed = 0;
        let paid = 0;
        if (mca) {
          billed = Object.values(mca).reduce((s, v) => s + toNumber(v), 0);
          paid = Object.values(mcp || {}).reduce((s, v) => s + toNumber(v), 0);
        } else if (inBreakdown) {
          const entry = bill.memberBreakdown.find((m) => m.memberId === memberId);
          billed = toNumber(entry?.amount);
        } else {
          billed = toNumber(bill?.amount || bill?.totalAmount);
          paid = toNumber(bill?.paidAmount);
        }

        if (billed <= EPS && paid <= EPS) return null;
        const rem = Math.max(0, billed - paid);
        const cleanRem = rem < 0.01 ? 0 : rem;
        const isPaid = paid >= billed - EPS && billed > 0;
        const overdue = isDateOverdue(bill?.dueDate, isPaid);
        const statusKey = isPaid
          ? 'paid'
          : paid > EPS
          ? 'partial'
          : overdue
          ? 'overdue'
          : 'unpaid';

        return { bill, billed, paid, remaining: cleanRem, isPaid, overdue, statusKey };
      }

      const billed = toNumber(bill?.totalAmount);
      const paid = toNumber(bill?.paidAmount);
      const rem = Math.max(0, billed - paid);
      const cleanRem = rem < 0.01 ? 0 : rem;
      const isPaid = (bill?.status === 'paid' || paid >= billed - EPS) && billed > 0;
      const overdue = isDateOverdue(bill?.dueDate, isPaid);
      const statusKey = isPaid
        ? 'paid'
        : paid > EPS || bill?.status === 'partial'
        ? 'partial'
        : overdue
        ? 'overdue'
        : 'unpaid';

      return { bill, billed, paid, remaining: cleanRem, isPaid, overdue, statusKey };
    })
    .filter(Boolean);

  if (processedBills.length === 0) {
    throw new Error('No bills available to export.');
  }

  const grandBilled = processedBills.reduce((s, x) => s + x.billed, 0);
  const grandPaid = processedBills.reduce((s, x) => s + x.paid, 0);
  const grandRemaining = Math.max(0, grandBilled - grandPaid);
  const cleanGrandRem = grandRemaining < 0.01 ? 0 : grandRemaining;
  const pct = grandBilled > EPS ? Math.min(100, (grandPaid / grandBilled) * 100) : 100;

  const paidCount = processedBills.filter((x) => x.statusKey === 'paid').length;
  const partialCount = processedBills.filter((x) => x.statusKey === 'partial').length;
  const unpaidCount = processedBills.filter(
    (x) => x.statusKey === 'unpaid' || x.statusKey === 'overdue'
  ).length;
  const overdueCount = processedBills.filter((x) => x.overdue).length;

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = memberScoped
    ? `my-bills-${slugifyFilename(memberName, 'member')}-${getDateTag()}.pdf`
    : `rent-bills-register-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output: finalOutput } = normalizeOutputOptions(
    customFilename ? { filename: customFilename, output } : { output },
    defaultName
  );

  const ctx = createPdfContext({
    orientation: 'landscape',
    title: memberScoped ? `Personal Bills Statement - ${memberName || 'Member'}` : `${safeHousehold} - Rent & Bills Register`,
    subject: 'Consolidated Rent & Bills Report',
    docType: memberScoped ? 'PERSONAL BILLS STATEMENT' : 'RENT & BILLS REGISTER',
  });

  drawDocumentHeader(ctx, {
    docType: memberScoped ? 'PERSONAL BILLS STATEMENT' : 'RENT & BILLS REGISTER',
    title: memberScoped ? `Bills Statement: ${sanitizePdfText(memberName, 'Member')}` : 'Rent & Bills Register',
    subtitle: `Household: ${safeHousehold}  |  ${processedBills.length} Bill${processedBills.length === 1 ? '' : 's'}`,
    statusBadge:
      cleanGrandRem <= EPS
        ? { label: 'ALL SETTLED', variant: 'success' }
        : overdueCount > 0
        ? { label: `${overdueCount} OVERDUE`, variant: 'danger' }
        : { label: 'BALANCE DUE', variant: 'warning' },
    refId: generateRefCode('REG', `${safeHousehold}-${processedBills.length}`),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Total Billed',
      value: formatMoney(grandBilled),
      subtext: `Across ${processedBills.length} bill${processedBills.length === 1 ? '' : 's'}`,
      variant: 'brand',
    },
    {
      label: 'Total Paid',
      value: formatMoney(grandPaid),
      subtext: `${pct.toFixed(1)}% collected`,
      variant: grandPaid > EPS ? 'success' : 'neutral',
    },
    {
      label: 'Outstanding Balance',
      value: formatMoney(cleanGrandRem),
      subtext: overdueCount > 0 ? `${overdueCount} overdue bill(s)` : 'Remaining payable',
      variant: cleanGrandRem > EPS ? 'danger' : 'success',
    },
    {
      label: 'Bills Breakdown',
      value: `${paidCount} Paid`,
      subtext: `${partialCount} Partial  |  ${unpaidCount} Unpaid`,
      variant: unpaidCount > 0 ? 'warning' : 'success',
    },
  ]);

  drawProgressBar(ctx, {
    label: 'Cumulative Settlement Rate',
    percent: pct,
    rightText: `${pct.toFixed(1)}%  (${formatMoney(grandPaid)} / ${formatMoney(grandBilled)})`,
    variant: cleanGrandRem <= EPS ? 'success' : grandPaid > EPS ? 'warning' : 'danger',
  });

  drawSectionHeader(ctx, 'Bills Register', {
    rightText: 'Amounts in BDT',
  });

  const billRows = processedBills.map((entry, idx) => {
    const { bill, billed, paid, remaining, overdue, statusKey } = entry;
    const catsText =
      Array.isArray(bill?.categories) && bill.categories.length > 0
        ? bill.categories.join(', ')
        : 'General';
    const badge =
      statusKey === 'paid'
        ? { type: 'badge', label: 'Paid', variant: 'success' }
        : statusKey === 'partial'
        ? { type: 'badge', label: overdue ? 'Partial*' : 'Partial', variant: 'warning' }
        : statusKey === 'overdue'
        ? { type: 'badge', label: 'Overdue', variant: 'danger' }
        : { type: 'badge', label: 'Unpaid', variant: 'danger' };

    return [
      { text: String(idx + 1), align: 'center', color: COLORS.inkMuted },
      { text: sanitizePdfText(bill?.description, 'Bill'), bold: true },
      {
        text: formatPdfDate(bill?.dueDate),
        color: overdue ? STATUS_STYLES.danger.text : COLORS.inkBody,
      },
      { text: sanitizePdfText(catsText), color: COLORS.inkMuted },
      { text: formatNumber(billed), bold: true },
      {
        text: formatNumber(paid),
        color: paid > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted,
      },
      {
        text: formatNumber(remaining),
        bold: remaining > EPS,
        color: remaining > EPS ? STATUS_STYLES.danger.text : COLORS.inkMuted,
      },
      badge,
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: '#', fixedWidth: 10, align: 'center' },
      { header: 'Bill Description', weight: 2.0, align: 'left' },
      { header: 'Due Date', fixedWidth: 27, align: 'left' },
      { header: 'Categories', weight: 1.8, align: 'left' },
      { header: 'Billed (BDT)', fixedWidth: 28, align: 'right', type: 'money' },
      { header: 'Paid (BDT)', fixedWidth: 28, align: 'right', type: 'money' },
      { header: 'Remaining (BDT)', fixedWidth: 30, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 24, align: 'center', type: 'badge' },
    ],
    rows: billRows,
    footerRow: [
      '',
      { text: `Total (${processedBills.length} Bills)`, bold: true },
      '',
      '',
      { text: formatNumber(grandBilled), bold: true },
      { text: formatNumber(grandPaid), bold: true, color: STATUS_STYLES.success.text },
      {
        text: formatNumber(cleanGrandRem),
        bold: true,
        color: cleanGrandRem > EPS ? STATUS_STYLES.danger.text : STATUS_STYLES.success.text,
      },
      {
        type: 'badge',
        label: cleanGrandRem <= EPS ? 'Paid' : grandPaid > EPS ? 'Partial' : 'Unpaid',
        variant: cleanGrandRem <= EPS ? 'success' : grandPaid > EPS ? 'warning' : 'danger',
      },
    ],
    fontSize: 8.0,
  });

  // Manager mode: Cumulative Member Ledger across all bills
  if (!memberScoped) {
    const memberAgg = {};
    processedBills.forEach(({ bill }) => {
      const mca = bill?.memberCategoryAmounts || {};
      const mcp = bill?.memberCategoryPayments || {};
      const breakdown = Array.isArray(bill?.memberBreakdown) ? bill.memberBreakdown : [];
      const ids = new Set([
        ...Object.keys(mca),
        ...breakdown.map((b) => b?.memberId).filter(Boolean),
      ]);

      ids.forEach((id) => {
        const billed = Object.values(mca[id] || {}).reduce((s, v) => s + toNumber(v), 0);
        const paid = Object.values(mcp[id] || {}).reduce((s, v) => s + toNumber(v), 0);
        if (billed <= EPS && paid <= EPS) return;
        if (!memberAgg[id]) {
          memberAgg[id] = {
            name: resolveMemberDisplayName(id, allMembers, breakdown),
            bills: 0,
            billed: 0,
            paid: 0,
          };
        }
        memberAgg[id].bills += 1;
        memberAgg[id].billed += billed;
        memberAgg[id].paid += paid;
      });
    });

    const ledgerEntries = Object.values(memberAgg).sort(
      (a, b) => (b.billed - b.paid) - (a.billed - a.paid) || a.name.localeCompare(b.name)
    );

    if (ledgerEntries.length > 0) {
      drawSectionHeader(ctx, 'Member-Wise Cumulative Ledger', {
        rightText: 'Sorted by highest balance due',
      });

      const ledgerRows = ledgerEntries.map((m) => {
        const rem = Math.max(0, m.billed - m.paid);
        const cleanRem = rem < 0.01 ? 0 : rem;
        const mPct = m.billed > EPS ? Math.min(100, (m.paid / m.billed) * 100) : 100;
        const settled = cleanRem <= EPS;
        const partial = !settled && m.paid > EPS;

        return [
          { text: m.name, bold: true },
          { text: String(m.bills), align: 'center' },
          { text: formatMoney(m.billed) },
          {
            text: formatMoney(m.paid),
            color: m.paid > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted,
          },
          {
            text: formatMoney(cleanRem),
            bold: !settled,
            color: !settled ? STATUS_STYLES.danger.text : COLORS.inkMuted,
          },
          { text: `${mPct.toFixed(1)}%`, align: 'right', color: COLORS.inkMuted },
          {
            type: 'badge',
            label: settled ? 'Settled' : partial ? 'Partial' : 'Unpaid',
            variant: settled ? 'success' : partial ? 'warning' : 'danger',
          },
        ];
      });

      drawTable(ctx, {
        columns: [
          { header: 'Member', weight: 2.2, align: 'left' },
          { header: 'Bills', fixedWidth: 16, align: 'center' },
          { header: 'Total Billed', weight: 1.3, align: 'right', type: 'money' },
          { header: 'Total Paid', weight: 1.3, align: 'right', type: 'money' },
          { header: 'Remaining', weight: 1.3, align: 'right', type: 'money' },
          { header: 'Paid %', fixedWidth: 20, align: 'right' },
          { header: 'Status', fixedWidth: 26, align: 'center', type: 'badge' },
        ],
        rows: ledgerRows,
      });
    }
  }

  return finalizePdf(ctx, {
    filename,
    footerNote: memberScoped
      ? 'Personal Rent & Bills Statement  |  Amounts in BDT'
      : 'Household Rent & Bills Register  |  Amounts in BDT',
    output: finalOutput,
  });
};
