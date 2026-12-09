// Core vector-graphics & auto-pagination layout engine built on jsPDF
import jsPDFModule from 'jspdf';
const JsPDF = jsPDFModule?.jsPDF || jsPDFModule;
import {
  COLORS,
  STATUS_STYLES,
  LAYOUT,
  sanitizePdfText,
  formatNumber,
  toNumber,
} from './pdfTheme.js';

/**
 * Initialize a new PDF layout context.
 */
export const createPdfContext = ({
  orientation = 'portrait',
  title = 'Document',
  subject = '',
  docType = 'STATEMENT',
  subtitle = '',
} = {}) => {
  const doc = new JsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const safeTitle = sanitizePdfText(title, 'Document');
  const safeSubject = sanitizePdfText(subject || docType, 'Household Document');

  doc.setProperties({
    title: safeTitle,
    subject: safeSubject,
    author: 'Meal Expense Tracker',
    creator: 'Meal Expense Tracker - Developed by Mehedi Hasan Rohan',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin =
    orientation === 'landscape' ? LAYOUT.landscapeMargin : LAYOUT.portraitMargin;

  return {
    doc,
    orientation,
    pageWidth,
    pageHeight,
    margin,
    contentWidth: pageWidth - margin * 2,
    footerHeight: LAYOUT.footerHeight,
    y: margin,
    docType: sanitizePdfText(docType, 'REPORT').toUpperCase(),
    headerTitle: safeTitle,
    headerSubtitle: sanitizePdfText(subtitle, ''),
    skipContinuationOnPages: new Set([1]),
  };
};

/**
 * Draw crisp geometric brand icon (amber Taka coin rising from ceramic meal bowl) in vector primitives.
 */
export const drawBrandMark = (doc, x, y, size = 10) => {
  const cx = x + size / 2;

  // Emerald squircle tile
  doc.setFillColor(...COLORS.brandAccent);
  doc.roundedRect(x, y, size, size, size * 0.22, size * 0.22, 'F');

  // Subtle dual steam accents flanking the coin
  doc.setDrawColor(...COLORS.white);
  doc.setLineWidth(Math.max(0.35, size * 0.045));
  doc.line(x + size * 0.28, y + size * 0.27, x + size * 0.30, y + size * 0.40);
  doc.line(x + size * 0.72, y + size * 0.27, x + size * 0.70, y + size * 0.40);

  // Rising warm amber-gold coin behind the bowl rim
  doc.setFillColor(245, 158, 11);
  doc.circle(cx, y + size * 0.37, size * 0.17, 'F');
  doc.setDrawColor(253, 230, 138);
  doc.setLineWidth(Math.max(0.2, size * 0.025));
  doc.circle(cx, y + size * 0.37, size * 0.135, 'S');

  // Crisp deep-emerald Taka glyph lines inside coin
  doc.setDrawColor(6, 78, 59);
  doc.setLineWidth(Math.max(0.3, size * 0.04));
  doc.line(cx - size * 0.07, y + size * 0.35, cx + size * 0.07, y + size * 0.35);
  doc.line(cx - size * 0.015, y + size * 0.28, cx - size * 0.015, y + size * 0.44);

  // Sculpted white ceramic bowl foreground
  doc.setFillColor(...COLORS.white);
  doc.roundedRect(
    x + size * 0.23,
    y + size * 0.50,
    size * 0.54,
    size * 0.26,
    size * 0.13,
    size * 0.13,
    'F'
  );
  // Bowl rim bar overlapping top edge
  doc.roundedRect(
    x + size * 0.18,
    y + size * 0.49,
    size * 0.64,
    size * 0.075,
    size * 0.035,
    size * 0.035,
    'F'
  );
  // Bowl base stand bar
  doc.roundedRect(
    x + size * 0.36,
    y + size * 0.79,
    size * 0.28,
    size * 0.055,
    size * 0.025,
    size * 0.025,
    'F'
  );
};

/**
 * Draw full-bleed dark emerald executive header banner.
 */
export const drawDocumentHeader = (
  ctx,
  {
    docType = ctx.docType,
    title = ctx.headerTitle,
    subtitle = ctx.headerSubtitle,
    statusBadge = null,
    refId = '',
    metaLines = [],
  } = {}
) => {
  const { doc, pageWidth, margin, orientation } = ctx;
  const isLandscape = orientation === 'landscape';
  const bannerHeight = isLandscape ? 24 : 28;
  const safeDocType = sanitizePdfText(docType, 'STATEMENT').toUpperCase();
  const safeTitle = sanitizePdfText(title, 'Document');
  const safeSubtitle = sanitizePdfText(subtitle, '');

  ctx.docType = safeDocType;
  ctx.headerTitle = safeTitle;
  ctx.headerSubtitle = safeSubtitle;

  // Dark banner + emerald accent rule
  doc.setFillColor(...COLORS.brandDark);
  doc.rect(0, 0, pageWidth, bannerHeight, 'F');
  doc.setFillColor(...COLORS.brandAccent);
  doc.rect(0, bannerHeight, pageWidth, 1.3, 'F');

  // Brand mark
  const markSize = isLandscape ? 9.5 : 10.5;
  const markY = (bannerHeight - markSize) / 2;
  drawBrandMark(doc, margin, markY, markSize);

  // Right column reserved width
  const rightColWidth = isLandscape ? 66 : 58;
  const leftTextX = margin + markSize + 4;
  const maxLeftWidth = pageWidth - margin * 2 - markSize - 4 - rightColWidth - 4;

  // Eyebrow
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLORS.brandMint);
  doc.text(`MEAL EXPENSE TRACKER  |  ${safeDocType}`, leftTextX, isLandscape ? 6.8 : 7.8);

  // Main Title (up to 2 lines max)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isLandscape ? 13.5 : 14.5);
  doc.setTextColor(...COLORS.white);
  const titleLines = doc.splitTextToSize(safeTitle, maxLeftWidth).slice(0, 2);
  const titleStartY = isLandscape ? 12.8 : 14.2;
  doc.text(titleLines, leftTextX, titleStartY);

  // Subtitle
  if (safeSubtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLORS.headerSubtleText);
    const subtitleY = titleStartY + (titleLines.length > 1 ? 9.2 : 5.5);
    const subLine = doc.splitTextToSize(safeSubtitle, maxLeftWidth)[0] || '';
    doc.text(subLine, leftTextX, Math.min(bannerHeight - 2.6, subtitleY));
  }

  // Right side: status pill + reference + meta lines
  const rightX = pageWidth - margin;
  let rightY = isLandscape ? 5.2 : 5.8;

  if (statusBadge?.label) {
    drawPillBadge(doc, statusBadge.label, rightX, rightY, statusBadge.variant || 'neutral', {
      align: 'right',
      fontSize: 7.2,
      height: 5.4,
      padX: 2.8,
    });
    rightY += 8.6;
  } else {
    rightY += 2.2;
  }

  const linesToRender = [];
  if (refId) linesToRender.push(`Ref: ${sanitizePdfText(refId)}`);
  (metaLines || []).forEach((line) => {
    const clean = sanitizePdfText(line);
    if (clean) linesToRender.push(clean);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...COLORS.headerSubtleText);
  linesToRender.slice(0, 3).forEach((line) => {
    doc.text(line, rightX, rightY, { align: 'right', maxWidth: rightColWidth });
    rightY += 4.1;
  });

  ctx.y = bannerHeight + 6.5;
};

/**
 * Draw slim continuation header on overflow pages.
 */
export const drawContinuationHeader = (ctx) => {
  const { doc, pageWidth, margin, headerTitle, docType } = ctx;
  doc.setFillColor(...COLORS.brandAccent);
  doc.rect(0, 0, pageWidth, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.inkPrimary);
  doc.text(
    doc.splitTextToSize(headerTitle, ctx.contentWidth * 0.65)[0] || headerTitle,
    margin,
    7.2
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text(docType, pageWidth - margin, 7.2, { align: 'right' });

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.25);
  doc.line(margin, 10, pageWidth - margin, 10);

  ctx.y = 15;
};

/**
 * Add a fresh page, optionally suppressing continuation header so caller can render a full header.
 */
export const startFreshPage = (ctx, { fullHeader = false } = {}) => {
  ctx.doc.addPage();
  const pageNum = ctx.doc.getNumberOfPages();
  if (fullHeader) {
    ctx.skipContinuationOnPages.add(pageNum);
    ctx.y = ctx.margin;
  } else {
    drawContinuationHeader(ctx);
  }
};

/**
 * Ensure vertical space remains on current page; otherwise trigger page break & optional callback.
 */
export const ensureSpace = (ctx, neededHeight, onNewPage = null) => {
  const limit = ctx.pageHeight - ctx.footerHeight - 4;
  if (ctx.y + neededHeight > limit) {
    startFreshPage(ctx);
    if (typeof onNewPage === 'function') {
      onNewPage(ctx);
    }
    return true;
  }
  return false;
};

/**
 * Draw a crisp rounded status pill badge.
 */
export const drawPillBadge = (
  doc,
  label,
  x,
  y,
  variant = 'neutral',
  { align = 'left', fontSize = 7.0, padX = 2.5, height = 5.0 } = {}
) => {
  const style = STATUS_STYLES[variant] || STATUS_STYLES.neutral;
  const safeLabel = sanitizePdfText(label, '').toUpperCase();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  const textWidth = doc.getTextWidth(safeLabel);
  const width = Math.max(11, textWidth + padX * 2);

  let boxX = x;
  if (align === 'right') boxX = x - width;
  else if (align === 'center') boxX = x - width / 2;

  doc.setFillColor(...style.bg);
  doc.setDrawColor(...style.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(boxX, y, width, height, height / 2, height / 2, 'FD');

  doc.setTextColor(...style.text);
  doc.text(safeLabel, boxX + width / 2, y + height / 2 + 0.25, {
    align: 'center',
    baseline: 'middle',
  });

  return { width, height };
};

/**
 * Draw a clean multi-column metadata card with automatic text wrapping.
 */
export const drawMetaCard = (ctx, items = [], { columns = 2, title = null } = {}) => {
  if (!Array.isArray(items) || items.length === 0) return;

  const { doc, margin, contentWidth } = ctx;
  const colCount = Math.max(1, columns);
  const padX = 4;
  const padTop = title ? 7.5 : 3.8;
  const padBottom = 3.2;
  const colGap = 4;
  const colWidth = (contentWidth - padX * 2 - colGap * (colCount - 1)) / colCount;

  // Pre-measure rows
  const rowCount = Math.ceil(items.length / colCount);
  const measuredRows = [];
  let totalHeight = padTop + padBottom;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);

  for (let r = 0; r < rowCount; r++) {
    let maxLinesInRow = 1;
    const rowItems = [];
    for (let c = 0; c < colCount; c++) {
      const idx = r * colCount + c;
      const item = items[idx] || null;
      if (item) {
        const valText = sanitizePdfText(item.value, 'N/A');
        const availW = item.badge ? colWidth - 20 : colWidth;
        const lines = doc.splitTextToSize(valText, Math.max(18, availW));
        maxLinesInRow = Math.max(maxLinesInRow, Math.min(lines.length, 3));
        rowItems.push({ ...item, lines: lines.slice(0, 3) });
      } else {
        rowItems.push(null);
      }
    }
    const rowH = 3.4 + maxLinesInRow * 3.9 + 2.0;
    measuredRows.push({ rowItems, rowH });
    totalHeight += rowH;
  }

  ensureSpace(ctx, totalHeight + 3);
  const cardY = ctx.y;

  // Card background
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, cardY, contentWidth, totalHeight, 2.2, 2.2, 'FD');

  if (title) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.brandMid);
    doc.text(sanitizePdfText(title).toUpperCase(), margin + padX, cardY + 4.8);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.2);
    doc.line(margin + padX, cardY + 6.2, margin + contentWidth - padX, cardY + 6.2);
  }

  let cursorY = cardY + padTop;
  measuredRows.forEach(({ rowItems, rowH }) => {
    rowItems.forEach((item, colIdx) => {
      if (!item) return;
      const cellX = margin + padX + colIdx * (colWidth + colGap);

      // Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...COLORS.inkMuted);
      doc.text(sanitizePdfText(item.label).toUpperCase(), cellX, cursorY + 2.2);

      // Value
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.6);
      doc.setTextColor(...(item.valueColor || COLORS.inkPrimary));
      doc.text(item.lines, cellX, cursorY + 6.0);

      // Optional inline badge next to first value line
      if (item.badge?.label) {
        const lineW = doc.getTextWidth(item.lines[0] || '');
        const badgeX = Math.min(cellX + colWidth - 18, cellX + lineW + 2.5);
        drawPillBadge(doc, item.badge.label, badgeX, cursorY + 2.5, item.badge.variant || 'neutral', {
          align: 'left',
          fontSize: 6.2,
          height: 4.2,
          padX: 1.8,
        });
      }
    });
    cursorY += rowH;
  });

  ctx.y = cardY + totalHeight + 5;
};

/**
 * Draw a row of equal-width KPI summary cards with colored top accent strips.
 */
export const drawKpiGrid = (ctx, cards = []) => {
  if (!Array.isArray(cards) || cards.length === 0) return;

  const { doc, margin, contentWidth } = ctx;
  const gap = 3.5;
  const count = cards.length;
  const cardWidth = (contentWidth - gap * (count - 1)) / count;
  const cardHeight = 19.5;

  ensureSpace(ctx, cardHeight + 4);
  const startY = ctx.y;

  cards.forEach((card, idx) => {
    const variant = card.variant || 'neutral';
    const style = STATUS_STYLES[variant] || STATUS_STYLES.neutral;
    const x = margin + idx * (cardWidth + gap);

    // Card surface
    doc.setFillColor(...(variant === 'brand' ? COLORS.brandSoft : COLORS.white));
    doc.setDrawColor(...(variant === 'brand' ? COLORS.brandSoftBorder : COLORS.border));
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 2, 2, 'FD');

    // Top accent strip (drawn cleanly inside card top)
    doc.setFillColor(...style.dot);
    doc.roundedRect(x, startY, cardWidth, 1.3, 0.8, 0.8, 'F');

    // Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(
      sanitizePdfText(card.label).toUpperCase(),
      x + 3.2,
      startY + 5.6,
      { maxWidth: cardWidth - 6.4 }
    );

    // Primary figure (auto-fit font size so large numbers never overflow)
    const valStr = sanitizePdfText(card.value, '0');
    let fontSize = 12.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fontSize);
    while (fontSize > 8.5 && doc.getTextWidth(valStr) > cardWidth - 6.4) {
      fontSize -= 0.7;
      doc.setFontSize(fontSize);
    }
    const valColor =
      variant === 'neutral' ? COLORS.inkPrimary : style.text;
    doc.setTextColor(...valColor);
    doc.text(valStr, x + 3.2, startY + 12.4, { maxWidth: cardWidth - 6.4 });

    // Optional subtext
    if (card.subtext) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLORS.inkMuted);
      const subLine = doc.splitTextToSize(sanitizePdfText(card.subtext), cardWidth - 6.4)[0] || '';
      doc.text(subLine, x + 3.2, startY + 16.8);
    }
  });

  ctx.y = startY + cardHeight + 5.5;
};

/**
 * Draw a sleek collection/settlement progress bar.
 */
export const drawProgressBar = (
  ctx,
  { label = 'Progress', percent = 0, rightText = '', variant = 'success' } = {}
) => {
  const { doc, margin, contentWidth } = ctx;
  const clamped = Math.max(0, Math.min(100, toNumber(percent)));
  const style = STATUS_STYLES[variant] || STATUS_STYLES.success;

  ensureSpace(ctx, 11);
  const y = ctx.y;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...COLORS.inkBody);
  doc.text(sanitizePdfText(label), margin, y + 2.8);

  if (rightText) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(sanitizePdfText(rightText), margin + contentWidth, y + 2.8, { align: 'right' });
  }

  const barY = y + 4.4;
  const barH = 2.6;
  doc.setFillColor(...COLORS.trackBg);
  doc.roundedRect(margin, barY, contentWidth, barH, barH / 2, barH / 2, 'F');

  if (clamped > 0) {
    const fillW = Math.max(barH, (contentWidth * clamped) / 100);
    doc.setFillColor(...style.dot);
    doc.roundedRect(margin, barY, Math.min(contentWidth, fillW), barH, barH / 2, barH / 2, 'F');
  }

  ctx.y = barY + barH + 5;
};

/**
 * Draw section title with left emerald accent pill, optional right text or inline swatch legend.
 */
export const drawSectionHeader = (
  ctx,
  title,
  { subtitle = '', rightText = '', legend = [], minFollowingSpace = 20 } = {}
) => {
  const { doc, margin, contentWidth } = ctx;
  ensureSpace(ctx, 10 + minFollowingSpace);

  const y = ctx.y;
  // Accent pill bar
  doc.setFillColor(...COLORS.brandAccent);
  doc.roundedRect(margin, y, 2.0, 4.6, 0.8, 0.8, 'F');

  // Section title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.inkPrimary);
  doc.text(sanitizePdfText(title), margin + 4.0, y + 3.6);

  let nextY = y + 5.8;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(sanitizePdfText(subtitle), margin + 4.0, y + 8.0);
    nextY = y + 9.4;
  }

  // Right-side legend swatches OR rightText
  if (Array.isArray(legend) && legend.length > 0) {
    let rx = margin + contentWidth;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    for (let i = legend.length - 1; i >= 0; i--) {
      const item = legend[i];
      const lbl = sanitizePdfText(item.label);
      const lblW = doc.getTextWidth(lbl);
      const style = STATUS_STYLES[item.variant] || STATUS_STYLES.neutral;
      rx -= lblW;
      doc.setTextColor(...COLORS.inkMuted);
      doc.text(lbl, rx, y + 3.4);
      rx -= 3.4;
      doc.setFillColor(...style.dot);
      doc.roundedRect(rx, y + 1.0, 2.4, 2.4, 0.5, 0.5, 'F');
      rx -= 4.2;
    }
  } else if (rightText) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(sanitizePdfText(rightText), margin + contentWidth, y + 3.4, { align: 'right' });
  }

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.25);
  doc.line(margin, nextY, margin + contentWidth, nextY);

  ctx.y = nextY + 3.8;
};

/**
 * Draw crisp vector horizontal bar chart for categorical / member breakdown.
 */
export const drawHorizontalBarChart = (
  ctx,
  items = [],
  {
    valueFormatter = (v) => `BDT ${formatNumber(v)}`,
    maxItems = 12,
    emptyText = 'No data available.',
  } = {}
) => {
  const { doc, margin, contentWidth } = ctx;
  const cleanItems = (Array.isArray(items) ? items : [])
    .filter((i) => toNumber(i?.value) > 0)
    .slice(0, maxItems);

  if (cleanItems.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(sanitizePdfText(emptyText), margin, ctx.y + 3);
    ctx.y += 8;
    return;
  }

  const total = cleanItems.reduce((s, i) => s + toNumber(i.value), 0) || 1;
  const maxVal = Math.max(...cleanItems.map((i) => toNumber(i.value)), 1);

  const labelW = contentWidth * 0.30;
  const valueW = contentWidth * 0.28;
  const barW = contentWidth - labelW - valueW - 6;
  const barX = margin + labelW + 3;
  const rowH = 7.4;

  cleanItems.forEach((item) => {
    ensureSpace(ctx, rowH + 2);
    const y = ctx.y;
    const val = toNumber(item.value);
    const sharePct = ((val / total) * 100).toFixed(1);
    const fillW = Math.max(2.0, (val / maxVal) * barW);
    const barColor = item.color || COLORS.brandAccent;

    // Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLORS.inkBody);
    const labelStr = doc.splitTextToSize(sanitizePdfText(item.label, 'Item'), labelW - 2)[0] || '';
    doc.text(labelStr, margin, y + 3.4);

    // Track + fill
    doc.setFillColor(...COLORS.tableHeaderBg);
    doc.roundedRect(barX, y + 1.0, barW, 3.0, 1.2, 1.2, 'F');
    doc.setFillColor(...barColor);
    doc.roundedRect(barX, y + 1.0, Math.min(barW, fillW), 3.0, 1.2, 1.2, 'F');

    // Value + share
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLORS.inkPrimary);
    const valStr = `${sanitizePdfText(valueFormatter(val))} (${sharePct}%)`;
    doc.text(valStr, margin + contentWidth, y + 3.4, { align: 'right', maxWidth: valueW });

    if (item.subLabel) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...COLORS.inkMuted);
      doc.text(sanitizePdfText(item.subLabel), barX, y + 6.2, { maxWidth: barW });
    }

    ctx.y += item.subLabel ? rowH + 1.2 : rowH - 0.8;
  });

  ctx.y += 3;
};

/**
 * Resolve table column widths from absolute mm or proportional weights.
 */
const resolveColumnWidths = (columns, totalWidth) => {
  const fixedSum = columns.reduce((s, c) => s + (c.fixedWidth || 0), 0);
  const flexCols = columns.filter((c) => !c.fixedWidth);
  const weightSum = flexCols.reduce((s, c) => s + (c.weight || 1), 0) || 1;
  const remainingWidth = Math.max(20, totalWidth - fixedSum);

  return columns.map((c) =>
    c.fixedWidth ? c.fixedWidth : (remainingWidth * (c.weight || 1)) / weightSum
  );
};

/**
 * Draw an auto-paginating, repeating-header, multi-line table.
 * Supports cell types: text, money, badge, matrixCell, checkbox.
 */
export const drawTable = (
  ctx,
  {
    columns = [],
    rows = [],
    footerRow = null,
    emptyText = 'No records found.',
    fontSize = 8.0,
    headerFontSize = 7.3,
    cellPadX = 2.0,
    cellPadY = 1.8,
    striped = true,
  } = {}
) => {
  const { doc, margin, contentWidth } = ctx;
  if (!columns.length) return;

  const colWidths = resolveColumnWidths(columns, contentWidth);

  // Measure multi-line header height
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(headerFontSize);
  const wrappedHeaders = columns.map((col, idx) =>
    doc.splitTextToSize(sanitizePdfText(col.header, ''), Math.max(8, colWidths[idx] - cellPadX * 2)).slice(0, 2)
  );
  const maxHeaderLines = Math.max(1, ...wrappedHeaders.map((l) => l.length));
  const headerHeight = maxHeaderLines * 3.4 + cellPadY * 2 + 0.5;

  const drawHeaderBar = () => {
    const hy = ctx.y;
    doc.setFillColor(...COLORS.tableHeaderBg);
    doc.rect(margin, hy, contentWidth, headerHeight, 'F');
    doc.setDrawColor(...COLORS.borderStrong);
    doc.setLineWidth(0.4);
    doc.line(margin, hy + headerHeight, margin + contentWidth, hy + headerHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(headerFontSize);
    doc.setTextColor(...COLORS.inkBody);

    let cx = margin;
    columns.forEach((col, idx) => {
      const w = colWidths[idx];
      const align = col.align || 'left';
      const lines = wrappedHeaders[idx];
      const tx =
        align === 'right'
          ? cx + w - cellPadX
          : align === 'center'
          ? cx + w / 2
          : cx + cellPadX;

      const startTextY = hy + cellPadY + 2.4;
      lines.forEach((line, lIdx) => {
        doc.text(line, tx, startTextY + lIdx * 3.4, { align });
      });
      cx += w;
    });

    ctx.y = hy + headerHeight;
  };

  if (rows.length === 0) {
    ensureSpace(ctx, headerHeight + 12);
    drawHeaderBar();
    doc.setFillColor(...COLORS.surface);
    doc.rect(margin, ctx.y, contentWidth, 10, 'F');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(sanitizePdfText(emptyText), margin + contentWidth / 2, ctx.y + 6.2, { align: 'center' });
    ctx.y += 13;
    return;
  }

  ensureSpace(ctx, headerHeight + 10);
  drawHeaderBar();

  const renderCell = (cell, col, cx, ry, colW, rowH, isFooter = false) => {
    const rawType = cell?.type || col.type || 'text';
    const type = isFooter && !cell?.type && rawType === 'matrixCell' ? 'text' : rawType;
    const align = cell?.align || col.align || (type === 'money' ? 'right' : 'left');
    const tx =
      align === 'right'
        ? cx + colW - cellPadX
        : align === 'center'
        ? cx + colW / 2
        : cx + cellPadX;

    if (type === 'badge' && cell && typeof cell === 'object' && cell.label) {
      const badgeW = Math.min(colW - 2, doc.getTextWidth(sanitizePdfText(cell.label).toUpperCase()) + 4.4);
      let bx = cx + cellPadX;
      if (align === 'center') bx = cx + colW / 2;
      else if (align === 'right') bx = cx + colW - cellPadX;
      drawPillBadge(doc, cell.label, bx, ry + (rowH - 4.4) / 2, cell.variant || 'neutral', {
        align,
        fontSize: Math.max(6.0, fontSize - 1.5),
        height: 4.4,
        padX: Math.min(2.0, Math.max(1.2, (colW - badgeW) / 2 + 1.5)),
      });
      return;
    }

    if (type === 'checkbox') {
      const checked = !!(cell && typeof cell === 'object' ? cell.checked : cell);
      const boxSize = 3.4;
      const bx = cx + (colW - boxSize) / 2;
      const by = ry + (rowH - boxSize) / 2;
      doc.setDrawColor(...(checked ? COLORS.brandAccent : COLORS.inkMuted));
      doc.setFillColor(...(checked ? COLORS.brandSoft : COLORS.white));
      doc.setLineWidth(0.35);
      doc.roundedRect(bx, by, boxSize, boxSize, 0.6, 0.6, 'FD');
      if (checked) {
        doc.setDrawColor(...COLORS.brandMid);
        doc.setLineWidth(0.5);
        doc.line(bx + 0.7, by + 1.8, bx + 1.4, by + 2.6);
        doc.line(bx + 1.4, by + 2.6, bx + 2.7, by + 0.9);
      }
      return;
    }

    if (type === 'matrixCell' && cell && typeof cell === 'object') {
      const status = cell.status || 'zero';
      if (status === 'paid' || status === 'partial' || status === 'unpaid') {
        const stKey = status === 'paid' ? 'success' : status === 'partial' ? 'warning' : 'danger';
        doc.setFillColor(...STATUS_STYLES[stKey].tint);
        doc.rect(cx + 0.3, ry + 0.25, colW - 0.6, rowH - 0.5, 'F');
      }

      const primaryColor =
        status === 'paid'
          ? STATUS_STYLES.success.text
          : status === 'partial'
          ? STATUS_STYLES.warning.text
          : status === 'unpaid'
          ? STATUS_STYLES.danger.text
          : COLORS.inkSubtle;

      const primaryText = sanitizePdfText(cell.primaryText, '-');
      const secondaryText = sanitizePdfText(cell.secondaryText, '');

      if (typeof cell.progress === 'number') {
        // Line 1: Paid / Total fraction
        let topFontSize = fontSize - 0.3;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(topFontSize);
        while (topFontSize > 5.4 && doc.getTextWidth(primaryText) > colW - 2.0) {
          topFontSize -= 0.4;
          doc.setFontSize(topFontSize);
        }
        doc.setTextColor(...STATUS_STYLES.warning.text);
        doc.text(primaryText, cx + colW / 2, ry + 3.2, {
          align: 'center',
          maxWidth: colW - 1.5,
        });

        // Line 2: Due remaining
        if (secondaryText) {
          let dueFontSize = Math.max(5.4, fontSize - 1.3);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(dueFontSize);
          doc.setTextColor(...STATUS_STYLES.danger.text);
          doc.text(secondaryText, cx + colW / 2, ry + 6.3, {
            align: 'center',
            maxWidth: colW - 1.5,
          });
        }

        // Bottom thin progress bar
        const barW = Math.max(6, colW - 4.4);
        const barH = 1.1;
        const barX = cx + (colW - barW) / 2;
        const barY = ry + rowH - 2.1;
        const clampedPct = Math.min(100, Math.max(0, cell.progress));
        doc.setFillColor(253, 230, 138);
        doc.roundedRect(barX, barY, barW, barH, 0.55, 0.55, 'F');
        if (clampedPct > 0) {
          const fillW = Math.max(barH, (barW * clampedPct) / 100);
          doc.setFillColor(...STATUS_STYLES.warning.dot);
          doc.roundedRect(barX, barY, Math.min(barW, fillW), barH, 0.55, 0.55, 'F');
        }
      } else {
        doc.setFont('helvetica', status === 'zero' ? 'normal' : 'bold');
        doc.setFontSize(fontSize - 0.3);
        doc.setTextColor(...primaryColor);

        if (secondaryText) {
          doc.text(primaryText, cx + colW / 2, ry + rowH / 2 - 0.9, {
            align: 'center',
            maxWidth: colW - 1.5,
          });
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(Math.max(5.6, fontSize - 1.7));
          doc.setTextColor(...COLORS.inkMuted);
          doc.text(secondaryText, cx + colW / 2, ry + rowH / 2 + 2.4, {
            align: 'center',
            maxWidth: colW - 1.5,
          });
        } else {
          doc.text(primaryText, cx + colW / 2, ry + rowH / 2 + 0.8, {
            align: 'center',
            maxWidth: colW - 1.5,
          });
        }
      }
      return;
    }

    // Standard text / money cell
    const rawVal = cell && typeof cell === 'object' ? cell.text ?? '' : cell;
    const textVal = sanitizePdfText(rawVal, '');
    const isBold = isFooter || (cell && typeof cell === 'object' && cell.bold) || col.bold;
    const color =
      (cell && typeof cell === 'object' && cell.color) ||
      col.color ||
      COLORS.inkPrimary;

    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);

    const lines =
      cell && typeof cell === 'object' && Array.isArray(cell._lines)
        ? cell._lines
        : doc.splitTextToSize(textVal, Math.max(6, colW - cellPadX * 2));

    const lineH = fontSize * 0.42 + 0.4;
    const blockH = lines.length * lineH;
    const startY = ry + (rowH - blockH) / 2 + lineH * 0.78;
    lines.forEach((line, lIdx) => {
      doc.text(line, tx, startY + lIdx * lineH, { align });
    });
  };

  // Render rows
  rows.forEach((row, rIdx) => {
    const cells = Array.isArray(row) ? row : columns.map((c) => row[c.key]);

    // Measure tallest cell in this row
    let maxLines = 1;
    let hasTwoLineMatrix = false;
    const preparedCells = cells.map((cell, cIdx) => {
      const col = columns[cIdx];
      const type = cell?.type || col.type || 'text';
      if (type === 'matrixCell' && (cell?.secondaryText || typeof cell?.progress === 'number')) {
        hasTwoLineMatrix = true;
        return cell;
      }
      if (type === 'badge' || type === 'checkbox' || type === 'matrixCell') {
        return cell;
      }
      const rawVal = cell && typeof cell === 'object' ? cell.text ?? '' : cell;
      const textVal = sanitizePdfText(rawVal, '');
      const isBold = (cell && typeof cell === 'object' && cell.bold) || col.bold;
      doc.setFont('helvetica', isBold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      const lines = doc.splitTextToSize(textVal, Math.max(6, colWidths[cIdx] - cellPadX * 2));
      maxLines = Math.max(maxLines, lines.length);
      return cell && typeof cell === 'object'
        ? { ...cell, _lines: lines }
        : { text: textVal, _lines: lines };
    });

    const lineH = fontSize * 0.42 + 0.4;
    const minRowH = hasTwoLineMatrix ? 10.6 : 6.6;
    const rowH = Math.max(minRowH, maxLines * lineH + cellPadY * 2);

    ensureSpace(ctx, rowH, () => drawHeaderBar());
    const ry = ctx.y;

    // Row zebra background
    if (striped && rIdx % 2 === 1) {
      doc.setFillColor(...COLORS.surface);
      doc.rect(margin, ry, contentWidth, rowH, 'F');
    }

    let cx = margin;
    preparedCells.forEach((cell, cIdx) => {
      renderCell(cell, columns[cIdx], cx, ry, colWidths[cIdx], rowH, false);
      cx += colWidths[cIdx];
    });

    // Subtle hairline bottom border
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.15);
    doc.line(margin, ry + rowH, margin + contentWidth, ry + rowH);

    ctx.y = ry + rowH;
  });

  // Optional Footer Row
  if (footerRow) {
    const fCells = Array.isArray(footerRow)
      ? footerRow
      : columns.map((c) => footerRow[c.key] ?? '');
    const footerH = 7.8;
    ensureSpace(ctx, footerH + 2, () => drawHeaderBar());
    const fy = ctx.y;

    doc.setFillColor(...COLORS.tableTotalBg);
    doc.rect(margin, fy, contentWidth, footerH, 'F');
    doc.setDrawColor(...COLORS.brandAccent);
    doc.setLineWidth(0.45);
    doc.line(margin, fy, margin + contentWidth, fy);
    doc.setDrawColor(...COLORS.brandSoftBorder);
    doc.setLineWidth(0.25);
    doc.line(margin, fy + footerH, margin + contentWidth, fy + footerH);

    let cx = margin;
    fCells.forEach((cell, cIdx) => {
      renderCell(cell, columns[cIdx], cx, fy, colWidths[cIdx], footerH, true);
      cx += colWidths[cIdx];
    });

    ctx.y = fy + footerH + 4.5;
  } else {
    ctx.y += 4.5;
  }
};

/**
 * Draw a callout note box with left vertical accent bar.
 */
export const drawCalloutBox = (
  ctx,
  { title = 'Notes', text = '', variant = 'neutral' } = {}
) => {
  const cleanText = sanitizePdfText(text, '');
  if (!cleanText) return;

  const { doc, margin, contentWidth } = ctx;
  const style = STATUS_STYLES[variant] || STATUS_STYLES.neutral;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const lines = doc.splitTextToSize(cleanText, contentWidth - 11);
  const boxH = 7.5 + lines.length * 4.0 + 2.5;

  ensureSpace(ctx, boxH + 3);
  const by = ctx.y;

  doc.setFillColor(...style.tint);
  doc.setDrawColor(...style.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin, by, contentWidth, boxH, 1.8, 1.8, 'FD');

  // Left accent bar
  doc.setFillColor(...style.dot);
  doc.roundedRect(margin, by, 1.6, boxH, 0.8, 0.8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...style.text);
  doc.text(sanitizePdfText(title).toUpperCase(), margin + 4.5, by + 5.0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.inkBody);
  doc.text(lines, margin + 4.5, by + 9.2);

  ctx.y = by + boxH + 4.5;
};

/**
 * Draw a two-column verification / signature strip.
 */
export const drawSignatureRow = (
  ctx,
  {
    leftTitle = 'Issued By',
    leftName = 'Household Manager',
    rightTitle = 'Acknowledged By',
    rightName = 'Member',
    note = '',
  } = {}
) => {
  const { doc, margin, contentWidth } = ctx;
  ensureSpace(ctx, 24);

  if (note) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(sanitizePdfText(note), margin + contentWidth / 2, ctx.y + 2, { align: 'center' });
    ctx.y += 7;
  }

  const lineW = Math.min(62, contentWidth * 0.36);
  const leftX = margin;
  const rightX = margin + contentWidth - lineW;
  const lineY = ctx.y + 8;

  doc.setDrawColor(...COLORS.borderStrong);
  doc.setLineWidth(0.35);
  doc.line(leftX, lineY, leftX + lineW, lineY);
  doc.line(rightX, lineY, rightX + lineW, lineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.inkPrimary);
  doc.text(sanitizePdfText(leftName), leftX, lineY + 4.2);
  doc.text(sanitizePdfText(rightName), rightX, lineY + 4.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text(sanitizePdfText(leftTitle), leftX, lineY + 7.8);
  doc.text(sanitizePdfText(rightTitle), rightX, lineY + 7.8);

  ctx.y = lineY + 12;
};

/**
 * Stamp unified multi-page footers ("Page X of Y") across every page and output the PDF.
 */
export const finalizePdf = (
  ctx,
  {
    filename = 'document.pdf',
    footerNote = 'Generated by Meal Expense Tracker',
    output = 'save',
  } = {}
) => {
  const { doc, margin, pageWidth, pageHeight } = ctx;
  const totalPages = doc.getNumberOfPages();
  const footerY = pageHeight - 10.5;
  const safeFooterNote = sanitizePdfText(footerNote, 'Meal Expense Tracker');

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Hairline divider with short emerald accent segment
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(margin, footerY - 3, pageWidth - margin, footerY - 3);
    doc.setDrawColor(...COLORS.brandAccent);
    doc.setLineWidth(0.6);
    doc.line(margin, footerY - 3, margin + 18, footerY - 3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.inkMuted);
    const maxLeftW = ctx.orientation === 'landscape' ? 86 : 54;
    const leftFooterLine = doc.splitTextToSize(safeFooterNote, maxLeftW)[0] || safeFooterNote;
    doc.text(leftFooterLine, margin, footerY + 1.2);

    doc.setTextColor(...COLORS.inkSubtle);
    doc.text(
      'Meal Expense Tracker  |  Developed by Mehedi Hasan Rohan',
      pageWidth / 2,
      footerY + 1.2,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, footerY + 1.2, {
      align: 'right',
    });
  }

  const safeFilename = sanitizePdfText(filename, 'document.pdf') || 'document.pdf';

  if (output === 'doc') return doc;
  if (output === 'arraybuffer') return doc.output('arraybuffer');
  if (output === 'blob') return doc.output('blob');

  doc.save(safeFilename);
  return safeFilename;
};
