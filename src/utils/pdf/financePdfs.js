// Financial PDF generators: Expenses, Expense Voucher, Financial Report, Debts, Personal Expenses
import {
  COLORS,
  STATUS_STYLES,
  EPS,
  sanitizePdfText,
  toNumber,
  formatNumber,
  formatMoney,
  parseAnyDate,
  formatPdfDate,
  formatPdfDateTime,
  slugifyFilename,
  getDateTag,
  generateRefCode,
  normalizeOutputOptions,
  resolveMemberDisplayName,
} from './pdfTheme.js';
import {
  createPdfContext,
  drawDocumentHeader,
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
import {
  getExpenseTotalAmount,
  roundUpSharedAmount,
  calculateBalances,
} from '../calculations.js';
import { getDisplayName } from '../displayName.js';

const CHART_PALETTE = [
  [16, 185, 129],
  [14, 165, 233],
  [99, 102, 241],
  [245, 158, 11],
  [236, 72, 153],
  [20, 184, 166],
  [249, 115, 22],
  [139, 92, 246],
];

const getExpenseItemsList = (expense) => {
  if (Array.isArray(expense?.items) && expense.items.length > 0) {
    return expense.items;
  }
  return [
    {
      name: expense?.item || 'Expense Item',
      amount: expense?.amount ?? expense?.totalAmount ?? 0,
      buyer: expense?.buyer || '',
    },
  ];
};

const getStatusBadgeProps = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'approved' || s === 'paid') return { label: s === 'paid' ? 'Paid' : 'Approved', variant: 'success' };
  if (s === 'pending') return { label: 'Pending', variant: 'warning' };
  if (s === 'rejected') return { label: 'Rejected', variant: 'danger' };
  return { label: sanitizePdfText(status, 'Unknown'), variant: 'neutral' };
};

const formatCategoryName = (cat) => {
  const clean = sanitizePdfText(cat, 'Other');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};

// -----------------------------------------------------------------------------
// 1. Household Expenses Report (Landscape A4)
// -----------------------------------------------------------------------------
export const generateExpensesReportPdf = (
  expenses = [],
  members = [],
  householdName = '',
  options = {}
) => {
  const safeExpenses = Array.isArray(expenses) ? expenses : [];
  if (safeExpenses.length === 0) {
    throw new Error('No expenses available to export.');
  }

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = `expenses-report-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(options, defaultName);

  const approved = safeExpenses.filter((e) => e?.status === 'approved');
  const pendingCount = safeExpenses.filter((e) => e?.status === 'pending').length;
  const rejectedCount = safeExpenses.filter((e) => e?.status === 'rejected').length;

  const approvedTotal = approved.reduce((s, e) => s + getExpenseTotalAmount(e), 0);
  const avgApproved = approved.length > 0 ? approvedTotal / approved.length : 0;

  // Buyer spending breakdown (approved only)
  const buyerTotals = {};
  approved.forEach((exp) => {
    const items = getExpenseItemsList(exp);
    items.forEach((item) => {
      const buyerId = item?.buyer || 'unknown';
      const amt = toNumber(item?.amount);
      if (amt <= EPS) return;
      buyerTotals[buyerId] = (buyerTotals[buyerId] || 0) + amt;
    });
  });

  const buyerBars = Object.entries(buyerTotals)
    .map(([uid, total], idx) => ({
      label: resolveMemberDisplayName(uid, members),
      value: total,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }))
    .sort((a, b) => b.value - a.value);

  const sortedExpenses = [...safeExpenses].sort((a, b) => {
    const da = parseAnyDate(a?.date)?.getTime() || 0;
    const db = parseAnyDate(b?.date)?.getTime() || 0;
    return db - da;
  });

  const ctx = createPdfContext({
    orientation: 'landscape',
    title: `${safeHousehold} - Household Expenses Report`,
    subject: 'Household Expenses Ledger',
    docType: 'EXPENSES REPORT',
  });

  drawDocumentHeader(ctx, {
    docType: 'EXPENSES REPORT',
    title: 'Household Expenses Ledger',
    subtitle: `Household: ${safeHousehold}  |  ${safeExpenses.length} Total Entries`,
    statusBadge:
      pendingCount > 0
        ? { label: `${pendingCount} PENDING`, variant: 'warning' }
        : { label: 'ALL REVIEWED', variant: 'success' },
    refId: generateRefCode('EXP-RPT', `${safeHousehold}-${safeExpenses.length}`),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Approved Spend',
      value: formatMoney(approvedTotal),
      subtext: `${approved.length} approved expense(s)`,
      variant: 'brand',
    },
    {
      label: 'Average Approved',
      value: formatMoney(avgApproved),
      subtext: 'Per approved expense entry',
      variant: 'info',
    },
    {
      label: 'Pending Approval',
      value: String(pendingCount),
      subtext: pendingCount > 0 ? 'Awaiting manager review' : 'No pending items',
      variant: pendingCount > 0 ? 'warning' : 'success',
    },
    {
      label: 'Rejected Entries',
      value: String(rejectedCount),
      subtext: `Out of ${safeExpenses.length} total records`,
      variant: rejectedCount > 0 ? 'danger' : 'neutral',
    },
  ]);

  if (buyerBars.length > 0) {
    drawSectionHeader(ctx, 'Approved Spending by Buyer', {
      rightText: 'Amounts in BDT',
    });
    drawHorizontalBarChart(ctx, buyerBars, {
      valueFormatter: (v) => formatMoney(v),
      maxItems: 10,
    });
  }

  drawSectionHeader(ctx, 'Detailed Expenses Ledger', {
    rightText: `Sorted newest first  |  ${sortedExpenses.length} records`,
  });

  const rows = sortedExpenses.map((exp) => {
    const items = getExpenseItemsList(exp);
    const itemsText = items
      .map((item) => {
        const buyerName = resolveMemberDisplayName(item?.buyer, members);
        const name = sanitizePdfText(item?.name, 'Item');
        return `${name} (${buyerName}: ${formatNumber(item?.amount)})`;
      })
      .join('\n');

    const sharedIds = Array.isArray(exp?.sharedAmong) ? exp.sharedAmong : [];
    const sharedText =
      sharedIds.length === 0
        ? 'None'
        : sharedIds.length <= 4
        ? sharedIds.map((uid) => resolveMemberDisplayName(uid, members)).join(', ')
        : `${sharedIds.length} members (${sharedIds
            .slice(0, 2)
            .map((uid) => resolveMemberDisplayName(uid, members))
            .join(', ')}...)`;

    const total = getExpenseTotalAmount(exp);
    const badge = getStatusBadgeProps(exp?.status);

    return [
      { text: formatPdfDate(exp?.date) },
      { text: itemsText },
      { text: sharedText, color: COLORS.inkBody },
      { text: formatNumber(total), bold: true },
      { type: 'badge', ...badge },
      { text: sanitizePdfText(exp?.notes, '-'), color: COLORS.inkMuted },
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: 'Date', fixedWidth: 26, align: 'left' },
      { header: 'Items & Buyers (BDT)', weight: 2.3, align: 'left' },
      { header: 'Shared Among', weight: 1.6, align: 'left' },
      { header: 'Total (BDT)', fixedWidth: 28, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 24, align: 'center', type: 'badge' },
      { header: 'Notes', weight: 1.3, align: 'left' },
    ],
    rows,
    footerRow: [
      '',
      { text: `Approved Total (${approved.length} approved entries)`, bold: true },
      '',
      { text: formatNumber(approvedTotal), bold: true },
      { type: 'badge', label: 'Approved', variant: 'success' },
      '',
    ],
    fontSize: 7.8,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Household Expenses Ledger  |  Amounts in BDT',
    output,
  });
};

// -----------------------------------------------------------------------------
// 2. Single Expense Voucher PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generateExpenseReceiptPdf = (
  expense,
  members = [],
  householdName = '',
  filenameOrOptions = null
) => {
  if (!expense) {
    throw new Error('Expense details are missing.');
  }

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const items = getExpenseItemsList(expense);
  const totalAmount = getExpenseTotalAmount(expense);
  const sharedIds = Array.isArray(expense?.sharedAmong) ? expense.sharedAmong : [];
  const shareCalc =
    sharedIds.length > 0
      ? roundUpSharedAmount(totalAmount, sharedIds.length)
      : { exact: 0, rounded: 0, difference: 0, calculation: '' };

  const defaultName = `expense-voucher-${slugifyFilename(
    items[0]?.name || 'expense',
    'expense'
  )}-${getDateTag(expense?.date)}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const badge = getStatusBadgeProps(expense?.status);
  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `Expense Voucher - ${items[0]?.name || 'Expense'}`,
    subject: 'Household Expense Voucher',
    docType: 'EXPENSE VOUCHER',
  });

  drawDocumentHeader(ctx, {
    docType: 'EXPENSE VOUCHER',
    title: items.length === 1 ? sanitizePdfText(items[0]?.name, 'Expense Voucher') : `Multi-Item Expense (${items.length} Items)`,
    subtitle: `Household: ${safeHousehold}  |  Date: ${formatPdfDate(expense?.date)}`,
    statusBadge: { label: badge.label.toUpperCase(), variant: badge.variant },
    refId: generateRefCode('EXP', expense?.id || expense?.date),
    metaLines: [`Issued: ${formatPdfDate(new Date())}`],
  });

  drawMetaCard(
    ctx,
    [
      { label: 'Household', value: safeHousehold },
      { label: 'Expense Date', value: formatPdfDate(expense?.date) },
      { label: 'Items Included', value: `${items.length} item${items.length === 1 ? '' : 's'}` },
      { label: 'Shared Among', value: `${sharedIds.length} member${sharedIds.length === 1 ? '' : 's'}` },
      { label: 'Created At', value: formatPdfDateTime(expense?.createdAt) },
      {
        label: expense?.status === 'rejected' ? 'Rejected At' : 'Approved At',
        value: expense?.approvedAt ? formatPdfDateTime(expense.approvedAt) : 'Pending Review',
      },
    ],
    { columns: 2, title: 'Voucher Metadata' }
  );

  drawKpiGrid(ctx, [
    {
      label: 'Total Amount',
      value: formatMoney(totalAmount),
      subtext: `${items.length} line item(s)`,
      variant: 'brand',
    },
    {
      label: 'Exact Share / Person',
      value: formatMoney(shareCalc.exact),
      subtext: sharedIds.length > 0 ? `Split across ${sharedIds.length} members` : 'Not shared',
      variant: 'neutral',
    },
    {
      label: 'Rounded Share (Nearest 10)',
      value: formatMoney(shareCalc.rounded),
      subtext: 'Used for pairwise debt ledger',
      variant: 'info',
    },
  ]);

  drawSectionHeader(ctx, 'Itemized Purchases', { rightText: 'Currency: BDT' });

  const itemRows = items.map((item, idx) => [
    { text: String(idx + 1), align: 'center', color: COLORS.inkMuted },
    { text: sanitizePdfText(item?.name, 'Item'), bold: true },
    { text: resolveMemberDisplayName(item?.buyer, members) },
    { text: formatMoney(item?.amount), bold: true },
  ]);

  drawTable(ctx, {
    columns: [
      { header: '#', fixedWidth: 10, align: 'center' },
      { header: 'Item Description', weight: 2.2, align: 'left' },
      { header: 'Paid By', weight: 1.4, align: 'left' },
      { header: 'Amount (BDT)', fixedWidth: 34, align: 'right', type: 'money' },
    ],
    rows: itemRows,
    footerRow: [
      '',
      { text: 'Total Expense Amount', bold: true },
      '',
      { text: formatMoney(totalAmount), bold: true },
    ],
  });

  if (sharedIds.length > 0) {
    drawSectionHeader(ctx, 'Shared Member Allocation', {
      rightText: `Rounded Share: ${formatMoney(shareCalc.rounded)} / member`,
    });

    const shareRows = sharedIds.map((uid) => {
      const mObj = members.find((m) => m?.uid === uid);
      return [
        { text: resolveMemberDisplayName(uid, members), bold: true },
        {
          text: mObj?.role ? formatCategoryName(mObj.role) : 'Member',
          color: COLORS.inkMuted,
        },
        { text: formatMoney(shareCalc.rounded), bold: true },
      ];
    });

    drawTable(ctx, {
      columns: [
        { header: 'Member', weight: 2.2, align: 'left' },
        { header: 'Role', weight: 1.0, align: 'left' },
        { header: 'Share (BDT)', fixedWidth: 36, align: 'right', type: 'money' },
      ],
      rows: shareRows,
    });
  }

  if (sharedIds.length > 0 && Math.abs(shareCalc.difference || 0) > EPS) {
    const diffSign = shareCalc.difference > 0 ? '+' : '-';
    drawCalloutBox(ctx, {
      title: 'Rounding Calculation Note',
      text: `${formatMoney(totalAmount)} / ${sharedIds.length} = ${formatMoney(
        shareCalc.exact
      )} exact share (${diffSign}${formatMoney(
        Math.abs(shareCalc.difference)
      )} = ${formatMoney(
        shareCalc.rounded
      )} rounded to nearest 10 for simplified debt settlements).`,
      variant: 'info',
    });
  }

  if (expense?.notes) {
    drawCalloutBox(ctx, {
      title: 'Expense Notes',
      text: expense.notes,
      variant: 'neutral',
    });
  }

  drawSignatureRow(ctx, {
    leftTitle: 'Expense Voucher',
    leftName: safeHousehold,
    rightTitle: 'Status',
    rightName: badge.label,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Household Expense Voucher',
    output,
  });
};

// -----------------------------------------------------------------------------
// 3. Comprehensive Financial Report (/reports) (Portrait A4)
// -----------------------------------------------------------------------------
export const generateFinancialReportPdf = (
  reportData = {},
  filenameOrOptions = null
) => {
  const {
    householdName = 'Household',
    dateRangeLabel = 'All Time',
    stats = {},
    grandTotal = 0,
    filteredExpenses = [],
    memberBalances = {},
    contributions = {},
    rentSummary = { totalAmount: 0, paidAmount: 0, unpaidAmount: 0, perMember: {} },
    debts = [],
    members = [],
    allRentMembers = [],
  } = reportData || {};

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const safeRange = sanitizePdfText(dateRangeLabel, 'All Time');
  const defaultName = `financial-report-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const combinedMembers = [...(Array.isArray(members) ? members : []), ...(Array.isArray(allRentMembers) ? allRentMembers : [])];

  // Compute approved expense count per member directly from filteredExpenses
  const expenseCounts = {};
  (Array.isArray(filteredExpenses) ? filteredExpenses : []).forEach((exp) => {
    if (exp?.status !== 'approved') return;
    const involved = new Set();
    getExpenseItemsList(exp).forEach((item) => {
      if (item?.buyer) involved.add(item.buyer);
    });
    if (Array.isArray(exp?.sharedAmong)) {
      exp.sharedAmong.forEach((uid) => involved.add(uid));
    }
    involved.forEach((uid) => {
      expenseCounts[uid] = (expenseCounts[uid] || 0) + 1;
    });
  });

  const approvedDebts = (Array.isArray(debts) ? debts : []).filter((d) => d?.status === 'approved');
  const activeDebts = approvedDebts.filter((d) => toNumber(d?.remainingAmount) > EPS);
  const totalDebtsRemaining = approvedDebts.reduce((s, d) => s + toNumber(d?.remainingAmount), 0);

  const rentTotal = toNumber(rentSummary?.totalAmount);
  const rentPaid = toNumber(rentSummary?.paidAmount);
  const rentUnpaid = Math.max(0, rentTotal - rentPaid);
  const rentPct = rentTotal > EPS ? Math.min(100, (rentPaid / rentTotal) * 100) : 100;

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${safeHousehold} - Financial Report (${safeRange})`,
    subject: 'Household Comprehensive Financial Report',
    docType: 'FINANCIAL REPORT',
  });

  drawDocumentHeader(ctx, {
    docType: 'FINANCIAL REPORT',
    title: 'Household Financial Report',
    subtitle: `Household: ${safeHousehold}  |  Period: ${safeRange}`,
    statusBadge: { label: safeRange.toUpperCase(), variant: 'info' },
    refId: generateRefCode('RPT', `${safeHousehold}-${safeRange}`),
    metaLines: [
      `Generated: ${formatPdfDate(new Date())}`,
      `Members: ${members.length}`,
    ],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Approved Meal Spend',
      value: formatMoney(grandTotal),
      subtext: `${stats?.totalApproved || 0} approved  |  ${stats?.totalPending || 0} pending`,
      variant: 'brand',
    },
    {
      label: 'Rent & Bills Total',
      value: formatMoney(rentTotal),
      subtext: `Avg expense: ${formatMoney(stats?.averageAmount || 0)}`,
      variant: 'info',
    },
    {
      label: 'Rent Collected',
      value: formatMoney(rentPaid),
      subtext: `${rentPct.toFixed(1)}% (${formatMoney(rentUnpaid)} unpaid)`,
      variant: rentUnpaid <= EPS ? 'success' : 'warning',
    },
    {
      label: 'Active Debts Due',
      value: formatMoney(totalDebtsRemaining),
      subtext: `${activeDebts.length} active IOU record(s)`,
      variant: totalDebtsRemaining > EPS ? 'danger' : 'success',
    },
  ]);

  // 1. Contributions Bar Chart
  const contribBars = Object.values(contributions || {})
    .filter((c) => toNumber(c?.totalPaid) > EPS)
    .map((c, idx) => ({
      label: sanitizePdfText(c?.name, 'Member'),
      value: toNumber(c?.totalPaid),
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }))
    .sort((a, b) => b.value - a.value);

  if (contribBars.length > 0) {
    drawSectionHeader(ctx, 'Member Contributions (Meal Spend + Debt Repayments)', {
      rightText: 'Amounts in BDT',
    });
    drawHorizontalBarChart(ctx, contribBars, {
      valueFormatter: (v) => formatMoney(v),
      maxItems: 12,
    });
  }

  // 2. Meal Expenses Member Balances Table
  drawSectionHeader(ctx, 'Meal Expenses - Member Balances', {
    rightText: `Period: ${safeRange}`,
  });

  const balanceEntries = Object.entries(memberBalances || {});
  let sumPaid = 0;
  let sumShare = 0;
  const balanceRows = balanceEntries.map(([uid, mb]) => {
    const paid = toNumber(mb?.totalPaid);
    const share = toNumber(mb?.totalShare);
    const bal = toNumber(mb?.balance);
    sumPaid += paid;
    sumShare += share;
    const settled = Math.abs(bal) < 0.01;
    const statusBadge = settled
      ? { type: 'badge', label: 'Settled', variant: 'neutral' }
      : bal > 0
      ? { type: 'badge', label: 'Creditor', variant: 'success' }
      : { type: 'badge', label: 'Debtor', variant: 'danger' };

    return [
      { text: sanitizePdfText(mb?.name, resolveMemberDisplayName(uid, combinedMembers)), bold: true },
      { text: String(expenseCounts[uid] || 0), align: 'center' },
      { text: formatMoney(paid) },
      { text: formatMoney(share) },
      {
        text: formatMoney(bal, { signed: true }),
        bold: true,
        color: settled
          ? COLORS.inkMuted
          : bal > 0
          ? STATUS_STYLES.success.text
          : STATUS_STYLES.danger.text,
      },
      statusBadge,
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: 'Member', weight: 2.0, align: 'left' },
      { header: 'Exp.', fixedWidth: 14, align: 'center' },
      { header: 'Total Paid', weight: 1.3, align: 'right', type: 'money' },
      { header: 'Total Share', weight: 1.3, align: 'right', type: 'money' },
      { header: 'Net Balance', weight: 1.4, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 23, align: 'center', type: 'badge' },
    ],
    rows: balanceRows,
    footerRow:
      balanceRows.length > 0
        ? [
            { text: 'Total', bold: true },
            '',
            { text: formatMoney(sumPaid), bold: true },
            { text: formatMoney(sumShare), bold: true },
            '',
            '',
          ]
        : null,
    emptyText: 'No member balance records available.',
  });

  // 3. Rent & Bills Breakdown
  drawSectionHeader(ctx, 'Rent & Bills Summary (Excludes Personal Expenses)', {
    rightText: `Total: ${formatMoney(rentTotal)}`,
  });

  drawProgressBar(ctx, {
    label: 'Rent & Bills Collection',
    percent: rentPct,
    rightText: `${rentPct.toFixed(1)}%  (${formatMoney(rentPaid)} / ${formatMoney(rentTotal)})`,
    variant: rentUnpaid <= EPS ? 'success' : rentPaid > EPS ? 'warning' : 'danger',
  });

  const perMemberEntries = Object.entries(rentSummary?.perMember || {})
    .filter(([, d]) => toNumber(d?.total) > EPS || toNumber(d?.paid) > EPS)
    .sort((a, b) => (toNumber(b[1]?.total) - toNumber(b[1]?.paid)) - (toNumber(a[1]?.total) - toNumber(a[1]?.paid)));

  const rentRows = perMemberEntries.map(([uid, data]) => {
    const t = toNumber(data?.total);
    const p = toNumber(data?.paid);
    const r = Math.max(0, t - p);
    const cleanR = r < 0.01 ? 0 : r;
    const isPaid = cleanR <= EPS && t > 0;
    const isPart = !isPaid && p > EPS;
    const resolvedName =
      data?.name && data.name !== uid
        ? sanitizePdfText(data.name)
        : resolveMemberDisplayName(uid, combinedMembers);

    return [
      { text: resolvedName, bold: true },
      { text: formatMoney(t) },
      { text: formatMoney(p), color: p > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted },
      { text: formatMoney(cleanR), bold: !isPaid, color: !isPaid ? STATUS_STYLES.danger.text : COLORS.inkMuted },
      {
        type: 'badge',
        label: isPaid ? 'Paid' : isPart ? 'Partial' : 'Unpaid',
        variant: isPaid ? 'success' : isPart ? 'warning' : 'danger',
      },
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: 'Member', weight: 2.2, align: 'left' },
      { header: 'Billed (BDT)', weight: 1.3, align: 'right', type: 'money' },
      { header: 'Paid (BDT)', weight: 1.3, align: 'right', type: 'money' },
      { header: 'Remaining (BDT)', weight: 1.3, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 23, align: 'center', type: 'badge' },
    ],
    rows: rentRows,
    footerRow:
      rentRows.length > 0
        ? [
            { text: 'Total Rent & Bills', bold: true },
            { text: formatMoney(rentTotal), bold: true },
            { text: formatMoney(rentPaid), bold: true, color: STATUS_STYLES.success.text },
            {
              text: formatMoney(rentUnpaid),
              bold: true,
              color: rentUnpaid > EPS ? STATUS_STYLES.danger.text : STATUS_STYLES.success.text,
            },
            '',
          ]
        : null,
    emptyText: 'No rent & bill records found.',
  });

  // 4. Debts Ledger
  drawSectionHeader(ctx, 'Debts Ledger', {
    rightText: `${activeDebts.length} active  |  ${formatMoney(totalDebtsRemaining)} remaining`,
  });

  const debtRows = (Array.isArray(debts) ? debts : []).map((d) => {
    const debtorName = sanitizePdfText(
      d?.debtorName || resolveMemberDisplayName(d?.debtor, combinedMembers),
      'Member'
    );
    const creditorName = sanitizePdfText(
      d?.creditorName || resolveMemberDisplayName(d?.creditor, combinedMembers),
      'Member'
    );
    const orig = toNumber(d?.originalAmount ?? d?.amount);
    const rem = toNumber(d?.remainingAmount);
    const status = String(d?.status || 'approved').toLowerCase();
    const badge =
      status === 'paid' || (status === 'approved' && rem <= EPS)
        ? { type: 'badge', label: 'Paid', variant: 'success' }
        : status === 'pending'
        ? { type: 'badge', label: 'Pending', variant: 'warning' }
        : status === 'rejected'
        ? { type: 'badge', label: 'Rejected', variant: 'danger' }
        : { type: 'badge', label: 'Active', variant: 'info' };

    return [
      { text: debtorName, bold: true },
      { text: creditorName, bold: true },
      { text: d?.type === 'auto' ? 'Auto' : 'Manual', align: 'center', color: COLORS.inkMuted },
      { text: formatMoney(orig) },
      {
        text: formatMoney(rem),
        bold: rem > EPS,
        color: rem > EPS ? STATUS_STYLES.danger.text : COLORS.inkMuted,
      },
      badge,
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: 'Debtor', weight: 1.6, align: 'left' },
      { header: 'Creditor', weight: 1.6, align: 'left' },
      { header: 'Type', fixedWidth: 18, align: 'center' },
      { header: 'Original', weight: 1.2, align: 'right', type: 'money' },
      { header: 'Remaining', weight: 1.2, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 23, align: 'center', type: 'badge' },
    ],
    rows: debtRows,
    emptyText: 'No debt records recorded.',
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: `Financial Report (${safeRange})`,
    output,
  });
};

// -----------------------------------------------------------------------------
// 4. Household Debts Report PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generateDebtsReportPdf = (
  debts = [],
  members = [],
  expenses = [],
  householdName = '',
  options = {}
) => {
  const safeDebts = Array.isArray(debts) ? debts : [];
  if (safeDebts.length === 0) {
    throw new Error('No debts available to export.');
  }

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = `debts-report-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(options, defaultName);

  const approved = safeDebts.filter((d) => d?.status === 'approved');
  const active = approved.filter((d) => toNumber(d?.remainingAmount) > EPS);
  const pending = safeDebts.filter((d) => d?.status === 'pending');
  const paid = safeDebts.filter(
    (d) => d?.status === 'paid' || (d?.status === 'approved' && toNumber(d?.remainingAmount) <= EPS)
  );
  const totalActiveAmount = active.reduce((s, d) => s + toNumber(d?.remainingAmount), 0);

  const { memberBalances } = calculateBalances(
    Array.isArray(expenses) ? expenses : [],
    Array.isArray(members) ? members : [],
    safeDebts
  );

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${safeHousehold} - Debts & Settlements Report`,
    subject: 'Household Debts & IOU Ledger',
    docType: 'DEBTS & IOUS REPORT',
  });

  drawDocumentHeader(ctx, {
    docType: 'DEBTS & IOUS REPORT',
    title: 'Household Debts & Settlements',
    subtitle: `Household: ${safeHousehold}  |  ${safeDebts.length} Total Debt Records`,
    statusBadge:
      active.length === 0
        ? { label: 'ALL SETTLED', variant: 'success' }
        : { label: `${active.length} ACTIVE`, variant: 'warning' },
    refId: generateRefCode('DEBT', `${safeHousehold}-${safeDebts.length}`),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Total Active Debt',
      value: formatMoney(totalActiveAmount),
      subtext: `${active.length} unsettled record(s)`,
      variant: totalActiveAmount > EPS ? 'danger' : 'success',
    },
    {
      label: 'Auto vs Manual',
      value: `${active.filter((d) => d?.type === 'auto').length} / ${active.filter((d) => d?.type !== 'auto').length}`,
      subtext: 'Active auto / manual IOUs',
      variant: 'brand',
    },
    {
      label: 'Pending Approval',
      value: String(pending.length),
      subtext: pending.length > 0 ? 'Requires approval' : 'None pending',
      variant: pending.length > 0 ? 'warning' : 'neutral',
    },
    {
      label: 'Fully Settled',
      value: String(paid.length),
      subtext: 'Completed settlements',
      variant: 'success',
    },
  ]);

  // Member Net Positions
  drawSectionHeader(ctx, 'Member Net Debt Positions', { rightText: 'Amounts in BDT' });

  const posRows = Object.entries(memberBalances || {}).map(([uid, mb]) => {
    const owed = toNumber(mb?.totalDebtOwed);
    const credit = toNumber(mb?.totalDebtCredit);
    const net = credit - owed;
    const settled = Math.abs(net) < 0.01 && owed < 0.01 && credit < 0.01;
    const badge =
      Math.abs(net) < 0.01
        ? { type: 'badge', label: settled ? 'Settled' : 'Balanced', variant: 'neutral' }
        : net > 0
        ? { type: 'badge', label: 'Owed +', variant: 'success' }
        : { type: 'badge', label: 'Owes -', variant: 'danger' };

    return [
      { text: sanitizePdfText(mb?.name, resolveMemberDisplayName(uid, members)), bold: true },
      { text: formatMoney(owed), color: owed > EPS ? STATUS_STYLES.danger.text : COLORS.inkMuted },
      { text: formatMoney(credit), color: credit > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted },
      {
        text: formatMoney(net, { signed: true }),
        bold: true,
        color:
          Math.abs(net) < 0.01
            ? COLORS.inkMuted
            : net > 0
            ? STATUS_STYLES.success.text
            : STATUS_STYLES.danger.text,
      },
      badge,
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: 'Member', weight: 2.0, align: 'left' },
      { header: 'To Pay', weight: 1.3, align: 'right', type: 'money' },
      { header: 'To Receive', weight: 1.3, align: 'right', type: 'money' },
      { header: 'Net Position', weight: 1.4, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 23, align: 'center', type: 'badge' },
    ],
    rows: posRows,
    emptyText: 'No member balance positions available.',
  });

  // Active Debts Ledger
  drawSectionHeader(ctx, 'Active Debts Ledger', {
    rightText: `${active.length} active record(s)`,
  });

  const mapDebtRow = (d) => {
    const debtorName = sanitizePdfText(
      d?.debtorName || d?.fromName || resolveMemberDisplayName(d?.debtor, members)
    );
    const creditorName = sanitizePdfText(
      d?.creditorName || d?.toName || resolveMemberDisplayName(d?.creditor, members)
    );
    const orig = toNumber(d?.originalAmount ?? d?.amount);
    const rem = toNumber(d?.remainingAmount);
    const paidAmt = Math.max(0, orig - rem);
    const status = String(d?.status || 'approved').toLowerCase();
    const badge =
      status === 'paid' || (status === 'approved' && rem <= EPS)
        ? { type: 'badge', label: 'Paid', variant: 'success' }
        : status === 'pending'
        ? { type: 'badge', label: 'Pending', variant: 'warning' }
        : status === 'rejected'
        ? { type: 'badge', label: 'Rejected', variant: 'danger' }
        : { type: 'badge', label: 'Active', variant: 'info' };

    return [
      { text: debtorName, bold: true },
      { text: creditorName, bold: true },
      { text: d?.type === 'auto' ? 'Auto' : 'Manual', align: 'center' },
      { text: formatPdfDate(d?.date || d?.createdAt), color: COLORS.inkMuted },
      { text: formatNumber(orig) },
      { text: formatNumber(paidAmt), color: paidAmt > EPS ? STATUS_STYLES.success.text : COLORS.inkMuted },
      {
        text: formatNumber(rem),
        bold: rem > EPS,
        color: rem > EPS ? STATUS_STYLES.danger.text : COLORS.inkMuted,
      },
      badge,
    ];
  };

  drawTable(ctx, {
    columns: [
      { header: 'Debtor', weight: 1.4, align: 'left' },
      { header: 'Creditor', weight: 1.4, align: 'left' },
      { header: 'Type', fixedWidth: 15, align: 'center' },
      { header: 'Date', fixedWidth: 23, align: 'left' },
      { header: 'Orig.', fixedWidth: 22, align: 'right', type: 'money' },
      { header: 'Paid', fixedWidth: 22, align: 'right', type: 'money' },
      { header: 'Rem.', fixedWidth: 22, align: 'right', type: 'money' },
      { header: 'Status', fixedWidth: 20, align: 'center', type: 'badge' },
    ],
    rows: active.map(mapDebtRow),
    footerRow:
      active.length > 0
        ? [
            { text: `Total Active (${active.length})`, bold: true },
            '',
            '',
            '',
            '',
            '',
            { text: formatNumber(totalActiveAmount), bold: true, color: STATUS_STYLES.danger.text },
            '',
          ]
        : null,
    fontSize: 7.6,
    emptyText: 'No active debts remaining.',
  });

  const nonActive = safeDebts.filter(
    (d) => !(d?.status === 'approved' && toNumber(d?.remainingAmount) > EPS)
  );
  if (nonActive.length > 0) {
    drawSectionHeader(ctx, 'Settled & Pending Debts', {
      rightText: `${nonActive.length} record(s)`,
    });
    drawTable(ctx, {
      columns: [
        { header: 'Debtor', weight: 1.4, align: 'left' },
        { header: 'Creditor', weight: 1.4, align: 'left' },
        { header: 'Type', fixedWidth: 15, align: 'center' },
        { header: 'Date', fixedWidth: 23, align: 'left' },
        { header: 'Orig.', fixedWidth: 22, align: 'right', type: 'money' },
        { header: 'Paid', fixedWidth: 22, align: 'right', type: 'money' },
        { header: 'Rem.', fixedWidth: 22, align: 'right', type: 'money' },
        { header: 'Status', fixedWidth: 20, align: 'center', type: 'badge' },
      ],
      rows: nonActive.map(mapDebtRow),
      fontSize: 7.6,
    });
  }

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Household Debts Report (BDT)',
    output,
  });
};

// -----------------------------------------------------------------------------
// 5. Individual Member Debt Statement PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generateMemberDebtStatementPdf = (
  member,
  debts = [],
  expenses = [],
  members = [],
  householdName = '',
  filenameOrOptions = null
) => {
  if (!member?.uid) {
    throw new Error('Member information is required.');
  }

  const displayName = sanitizePdfText(getDisplayName(member), 'Member');
  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = `debt-statement-${slugifyFilename(displayName, 'member')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const memberDebts = (Array.isArray(debts) ? debts : []).filter(
    (d) =>
      (d?.debtor === member.uid || d?.creditor === member.uid) &&
      d?.status === 'approved' &&
      toNumber(d?.remainingAmount) > EPS
  );

  const toPay = memberDebts.filter((d) => d.debtor === member.uid);
  const toReceive = memberDebts.filter((d) => d.creditor === member.uid);

  const totalToPay = toPay.reduce((s, d) => s + toNumber(d?.remainingAmount), 0);
  const totalToReceive = toReceive.reduce((s, d) => s + toNumber(d?.remainingAmount), 0);
  const netBalance = totalToReceive - totalToPay;

  const statusBadge =
    Math.abs(netBalance) < 0.01
      ? { label: 'ALL SETTLED', variant: 'success' }
      : netBalance > 0
      ? { label: 'NET CREDITOR', variant: 'success' }
      : { label: 'NET DEBTOR', variant: 'danger' };

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `Debt Statement - ${displayName}`,
    subject: 'Individual Member Debt Statement',
    docType: 'MEMBER DEBT STATEMENT',
  });

  drawDocumentHeader(ctx, {
    docType: 'MEMBER DEBT STATEMENT',
    title: displayName,
    subtitle: `Household: ${safeHousehold}  |  Active Debts Statement`,
    statusBadge,
    refId: generateRefCode('MDEBT', member.uid),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawMetaCard(
    ctx,
    [
      { label: 'Member Name', value: displayName },
      { label: 'Email', value: member?.email || 'N/A' },
      { label: 'Household', value: safeHousehold },
      { label: 'Statement Date', value: formatPdfDate(new Date()) },
    ],
    { columns: 2 }
  );

  drawKpiGrid(ctx, [
    {
      label: 'Total To Pay',
      value: formatMoney(totalToPay),
      subtext: `${toPay.length} debt(s) owed by ${displayName}`,
      variant: totalToPay > EPS ? 'danger' : 'success',
    },
    {
      label: 'Total To Receive',
      value: formatMoney(totalToReceive),
      subtext: `${toReceive.length} debt(s) owed to ${displayName}`,
      variant: totalToReceive > EPS ? 'success' : 'neutral',
    },
    {
      label: 'Net Position',
      value: formatMoney(netBalance, { signed: true }),
      subtext: netBalance >= 0 ? 'Net receivable' : 'Net payable',
      variant: Math.abs(netBalance) < 0.01 ? 'neutral' : netBalance > 0 ? 'success' : 'danger',
    },
  ]);

  const describeDebt = (d) => {
    if (d?.type === 'auto') {
      const ids = Array.isArray(d?.expenseIds) ? d.expenseIds : [];
      const matching = (Array.isArray(expenses) ? expenses : []).filter((e) => ids.includes(e?.id));
      if (matching.length > 0) {
        return matching
          .slice(0, 4)
          .map((e) => sanitizePdfText(e?.item || e?.items?.[0]?.name || 'Expense'))
          .join(', ') + (matching.length > 4 ? ` (+${matching.length - 4} more)` : '');
      }
      return 'Auto-generated from shared expenses';
    }
    return sanitizePdfText(d?.notes || d?.reason, 'Personal IOU');
  };

  drawSectionHeader(ctx, `Debts To Pay (${toPay.length})`, { rightText: 'Amounts in BDT' });
  drawTable(ctx, {
    columns: [
      { header: 'Creditor', weight: 1.4, align: 'left' },
      { header: 'Type', fixedWidth: 16, align: 'center' },
      { header: 'Date', fixedWidth: 23, align: 'left' },
      { header: 'Details / Contributing Expenses', weight: 2.0, align: 'left' },
      { header: 'Original', fixedWidth: 24, align: 'right', type: 'money' },
      { header: 'Remaining', fixedWidth: 26, align: 'right', type: 'money' },
    ],
    rows: toPay.map((d) => [
      {
        text: sanitizePdfText(
          d?.toName || d?.creditorName || resolveMemberDisplayName(d?.creditor, members)
        ),
        bold: true,
      },
      { text: d?.type === 'auto' ? 'Auto' : 'Manual', align: 'center' },
      { text: formatPdfDate(d?.date || d?.createdAt), color: COLORS.inkMuted },
      { text: describeDebt(d), color: COLORS.inkBody },
      { text: formatNumber(d?.originalAmount ?? d?.amount) },
      { text: formatNumber(d?.remainingAmount), bold: true, color: STATUS_STYLES.danger.text },
    ]),
    footerRow:
      toPay.length > 0
        ? [
            { text: 'Total To Pay', bold: true },
            '',
            '',
            '',
            '',
            { text: formatMoney(totalToPay), bold: true, color: STATUS_STYLES.danger.text },
          ]
        : null,
    emptyText: 'No outstanding debts to pay.',
    fontSize: 7.8,
  });

  drawSectionHeader(ctx, `Debts To Receive (${toReceive.length})`, { rightText: 'Amounts in BDT' });
  drawTable(ctx, {
    columns: [
      { header: 'Debtor', weight: 1.4, align: 'left' },
      { header: 'Type', fixedWidth: 16, align: 'center' },
      { header: 'Date', fixedWidth: 23, align: 'left' },
      { header: 'Details / Contributing Expenses', weight: 2.0, align: 'left' },
      { header: 'Original', fixedWidth: 24, align: 'right', type: 'money' },
      { header: 'Remaining', fixedWidth: 26, align: 'right', type: 'money' },
    ],
    rows: toReceive.map((d) => [
      {
        text: sanitizePdfText(
          d?.fromName || d?.debtorName || resolveMemberDisplayName(d?.debtor, members)
        ),
        bold: true,
      },
      { text: d?.type === 'auto' ? 'Auto' : 'Manual', align: 'center' },
      { text: formatPdfDate(d?.date || d?.createdAt), color: COLORS.inkMuted },
      { text: describeDebt(d), color: COLORS.inkBody },
      { text: formatNumber(d?.originalAmount ?? d?.amount) },
      { text: formatNumber(d?.remainingAmount), bold: true, color: STATUS_STYLES.success.text },
    ]),
    footerRow:
      toReceive.length > 0
        ? [
            { text: 'Total To Receive', bold: true },
            '',
            '',
            '',
            '',
            { text: formatMoney(totalToReceive), bold: true, color: STATUS_STYLES.success.text },
          ]
        : null,
    emptyText: 'No pending debts to receive.',
    fontSize: 7.8,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: `Debt Statement: ${displayName}`,
    output,
  });
};

// -----------------------------------------------------------------------------
// 6. Personal Expenses Statement PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generatePersonalExpensesPdf = (
  expenses = [],
  user = {},
  filters = {},
  filenameOrOptions = null
) => {
  const safeExpenses = Array.isArray(expenses) ? expenses : [];
  if (safeExpenses.length === 0) {
    throw new Error('No personal expenses available to export.');
  }

  const userName = sanitizePdfText(getDisplayName(user), user?.email || 'User');
  const defaultName = `personal-expenses-${slugifyFilename(userName, 'user')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const totalSpend = safeExpenses.reduce((s, e) => s + toNumber(e?.amount), 0);
  const avgSpend = totalSpend / safeExpenses.length;

  const byCategory = {};
  safeExpenses.forEach((e) => {
    const cat = formatCategoryName(e?.category || 'other');
    byCategory[cat] = (byCategory[cat] || 0) + toNumber(e?.amount);
  });

  const categoryBars = Object.entries(byCategory)
    .map(([cat, total], idx) => ({
      label: cat,
      value: total,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }))
    .sort((a, b) => b.value - a.value);

  const topCategory = categoryBars[0]?.label || 'N/A';

  const sorted = [...safeExpenses].sort((a, b) => {
    const da = parseAnyDate(a?.date)?.getTime() || 0;
    const db = parseAnyDate(b?.date)?.getTime() || 0;
    return db - da;
  });

  const filterCat =
    filters?.category && filters.category !== 'all'
      ? formatCategoryName(filters.category)
      : 'All Categories';
  const filterRange =
    filters?.startDate || filters?.endDate
      ? `${filters?.startDate ? formatPdfDate(filters.startDate) : 'Start'} - ${
          filters?.endDate ? formatPdfDate(filters.endDate) : 'Present'
        }`
      : 'All Dates';

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `Personal Expenses - ${userName}`,
    subject: 'Private Personal Expense Statement',
    docType: 'PERSONAL EXPENSE STATEMENT',
  });

  drawDocumentHeader(ctx, {
    docType: 'PERSONAL EXPENSE STATEMENT',
    title: 'Personal Expenses Statement',
    subtitle: `Account: ${userName}${user?.email ? ` (${sanitizePdfText(user.email)})` : ''}`,
    statusBadge: { label: 'PRIVATE', variant: 'info' },
    refId: generateRefCode('PEXP', user?.uid || userName),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawMetaCard(
    ctx,
    [
      { label: 'Account Holder', value: userName },
      { label: 'Category Filter', value: filterCat },
      { label: 'Date Range', value: filterRange },
      { label: 'Total Transactions', value: String(safeExpenses.length) },
    ],
    { columns: 2 }
  );

  drawKpiGrid(ctx, [
    {
      label: 'Total Spend',
      value: formatMoney(totalSpend),
      subtext: `${safeExpenses.length} transaction(s)`,
      variant: 'brand',
    },
    {
      label: 'Average Expense',
      value: formatMoney(avgSpend),
      subtext: 'Per transaction',
      variant: 'info',
    },
    {
      label: 'Top Category',
      value: topCategory,
      subtext: categoryBars[0] ? formatMoney(categoryBars[0].value) : '-',
      variant: 'neutral',
    },
    {
      label: 'Categories Used',
      value: String(categoryBars.length),
      subtext: 'Active spend groups',
      variant: 'neutral',
    },
  ]);

  if (categoryBars.length > 0) {
    drawSectionHeader(ctx, 'Spending by Category', { rightText: 'Amounts in BDT' });
    drawHorizontalBarChart(ctx, categoryBars, {
      valueFormatter: (v) => formatMoney(v),
      maxItems: 10,
    });
  }

  drawSectionHeader(ctx, 'Itemized Transactions', {
    rightText: `${sorted.length} record(s)`,
  });

  const rows = sorted.map((exp) => [
    { text: formatPdfDate(exp?.date) },
    { text: sanitizePdfText(exp?.title, 'Expense'), bold: true },
    { text: formatCategoryName(exp?.category || 'other') },
    { text: sanitizePdfText(exp?.description, '-'), color: COLORS.inkMuted },
    { text: formatMoney(exp?.amount), bold: true },
  ]);

  drawTable(ctx, {
    columns: [
      { header: 'Date', fixedWidth: 25, align: 'left' },
      { header: 'Title', weight: 1.8, align: 'left' },
      { header: 'Category', fixedWidth: 26, align: 'left' },
      { header: 'Notes', weight: 1.5, align: 'left' },
      { header: 'Amount (BDT)', fixedWidth: 30, align: 'right', type: 'money' },
    ],
    rows,
    footerRow: [
      '',
      { text: `Total (${sorted.length} entries)`, bold: true },
      '',
      '',
      { text: formatMoney(totalSpend), bold: true },
    ],
    fontSize: 7.9,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Personal Expenses (BDT)',
    output,
  });
};
