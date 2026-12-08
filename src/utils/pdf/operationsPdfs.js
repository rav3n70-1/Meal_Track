// Household Operations PDF generators: Meal Plan, Shopping List Checklist, Pantry Inventory
import { format, addDays, startOfToday, differenceInDays, isBefore } from 'date-fns';
import {
  COLORS,
  STATUS_STYLES,
  sanitizePdfText,
  toNumber,
  parseAnyDate,
  formatPdfDate,
  slugifyFilename,
  getDateTag,
  generateRefCode,
  normalizeOutputOptions,
  resolveMemberDisplayName,
} from './pdfTheme.js';
import {
  createPdfContext,
  drawDocumentHeader,
  drawKpiGrid,
  drawSectionHeader,
  drawTable,
  finalizePdf,
} from './pdfEngine.js';

const MEAL_ORDER = {
  Breakfast: 1,
  Lunch: 2,
  Snack: 3,
  Dinner: 4,
};

const MEAL_BADGE_VARIANT = {
  Breakfast: 'warning',
  Lunch: 'success',
  Snack: 'info',
  Dinner: 'brand',
};

// -----------------------------------------------------------------------------
// 1. Weekly Meal Plan PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generateMealPlanPdf = (
  meals = [],
  days = [],
  members = [],
  householdName = '',
  filenameOrOptions = null
) => {
  const safeMeals = Array.isArray(meals) ? meals : [];
  const safeDays =
    Array.isArray(days) && days.length > 0
      ? days
      : Array.from({ length: 7 }, (_, i) => addDays(startOfToday(), i));

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = `meal-plan-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const dayStrings = safeDays.map((d) => format(parseAnyDate(d) || new Date(), 'yyyy-MM-dd'));
  const scheduledMeals = safeMeals.filter((m) => dayStrings.includes(m?.date));
  const daysCovered = new Set(scheduledMeals.map((m) => m.date)).size;
  const uniqueCooks = new Set(scheduledMeals.map((m) => m?.cookedBy).filter(Boolean)).size;

  const firstDay = safeDays[0];
  const lastDay = safeDays[safeDays.length - 1];
  const spanLabel = `${formatPdfDate(firstDay)} - ${formatPdfDate(lastDay)}`;

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${safeHousehold} - Weekly Meal Plan`,
    subject: 'Weekly Household Meal Plan Schedule',
    docType: 'WEEKLY MEAL PLAN',
  });

  drawDocumentHeader(ctx, {
    docType: 'WEEKLY MEAL PLAN',
    title: 'Weekly Meal Plan Schedule',
    subtitle: `Household: ${safeHousehold}  |  ${spanLabel}`,
    statusBadge: { label: `${scheduledMeals.length} MEALS`, variant: 'brand' },
    refId: generateRefCode('MEAL', `${safeHousehold}-${dayStrings[0] || ''}`),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Planned Meals',
      value: String(scheduledMeals.length),
      subtext: 'Across the 7-day schedule',
      variant: 'brand',
    },
    {
      label: 'Days Covered',
      value: `${daysCovered} / ${safeDays.length}`,
      subtext: 'Days with planned dishes',
      variant: daysCovered === safeDays.length ? 'success' : 'info',
    },
    {
      label: 'Assigned Cooks',
      value: String(uniqueCooks),
      subtext: 'Household cooks scheduled',
      variant: 'neutral',
    },
  ]);

  drawSectionHeader(ctx, '7-Day Kitchen Schedule', {
    rightText: spanLabel,
  });

  const rows = [];
  safeDays.forEach((dayObj) => {
    const dt = parseAnyDate(dayObj) || new Date();
    const dateKey = format(dt, 'yyyy-MM-dd');
    const dayLabel = `${format(dt, 'EEE')}, ${formatPdfDate(dt)}`;

    const dayMeals = safeMeals
      .filter((m) => m?.date === dateKey)
      .sort((a, b) => (MEAL_ORDER[a?.mealType] || 99) - (MEAL_ORDER[b?.mealType] || 99));

    if (dayMeals.length === 0) {
      rows.push([
        { text: dayLabel, bold: true },
        { type: 'badge', label: 'Open', variant: 'neutral' },
        { text: 'No meals planned', color: COLORS.inkSubtle },
        { text: '-', color: COLORS.inkSubtle },
        { text: '-', color: COLORS.inkSubtle },
      ]);
    } else {
      dayMeals.forEach((meal, idx) => {
        const type = sanitizePdfText(meal?.mealType, 'Meal');
        const cookName = meal?.cookedBy
          ? resolveMemberDisplayName(meal.cookedBy, members)
          : 'Unassigned';
        rows.push([
          { text: idx === 0 ? dayLabel : '', bold: idx === 0 },
          {
            type: 'badge',
            label: type,
            variant: MEAL_BADGE_VARIANT[type] || 'neutral',
          },
          { text: sanitizePdfText(meal?.title, 'Dish'), bold: true },
          { text: cookName, color: meal?.cookedBy ? COLORS.inkBody : COLORS.inkMuted },
          { text: sanitizePdfText(meal?.notes, '-'), color: COLORS.inkMuted },
        ]);
      });
    }
  });

  drawTable(ctx, {
    columns: [
      { header: 'Day & Date', fixedWidth: 34, align: 'left' },
      { header: 'Meal', fixedWidth: 23, align: 'center', type: 'badge' },
      { header: 'Menu / Dish', weight: 1.8, align: 'left' },
      { header: 'Cook', weight: 1.1, align: 'left' },
      { header: 'Notes', weight: 1.3, align: 'left' },
    ],
    rows,
    fontSize: 7.9,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: `Weekly Meal Plan (${spanLabel})`,
    output,
  });
};

// -----------------------------------------------------------------------------
// 2. Printable Shopping List Checklist PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generateShoppingListPdf = (
  items = [],
  householdName = '',
  filenameOrOptions = null
) => {
  const safeItems = Array.isArray(items) ? items : [];
  if (safeItems.length === 0) {
    throw new Error('No shopping list items available to export.');
  }

  const pending = safeItems.filter((i) => !i?.completed);
  const completed = safeItems.filter((i) => !!i?.completed);

  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = `shopping-list-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output } = normalizeOutputOptions(filenameOrOptions, defaultName);

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${safeHousehold} - Shopping Checklist`,
    subject: 'Printable Household Shopping Checklist',
    docType: 'SHOPPING CHECKLIST',
  });

  drawDocumentHeader(ctx, {
    docType: 'SHOPPING CHECKLIST',
    title: 'Household Shopping Checklist',
    subtitle: `Household: ${safeHousehold}  |  Printable Store Checklist`,
    statusBadge:
      pending.length === 0
        ? { label: 'ALL PURCHASED', variant: 'success' }
        : { label: `${pending.length} TO BUY`, variant: 'warning' },
    refId: generateRefCode('SHOP', `${safeHousehold}-${safeItems.length}`),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Items To Buy',
      value: String(pending.length),
      subtext: 'Pending purchase',
      variant: pending.length > 0 ? 'warning' : 'success',
    },
    {
      label: 'Completed',
      value: String(completed.length),
      subtext: 'Marked purchased',
      variant: 'success',
    },
    {
      label: 'Total Items',
      value: String(safeItems.length),
      subtext: 'Active shopping list',
      variant: 'brand',
    },
  ]);

  const formatDetails = (item) => {
    const parts = [];
    if (item?.quantity) {
      parts.push(`${sanitizePdfText(item.quantity)}${item?.unit ? ` ${sanitizePdfText(item.unit)}` : ''}`);
    }
    if (item?.notes) parts.push(sanitizePdfText(item.notes));
    return parts.join(' - ') || '-';
  };

  drawSectionHeader(ctx, `To Buy (${pending.length})`, {
    rightText: 'Check boxes as you shop',
  });

  drawTable(ctx, {
    columns: [
      { header: 'Done', fixedWidth: 14, align: 'center', type: 'checkbox' },
      { header: '#', fixedWidth: 10, align: 'center' },
      { header: 'Item Name', weight: 2.2, align: 'left' },
      { header: 'Quantity / Notes', weight: 1.5, align: 'left' },
      { header: 'Added', fixedWidth: 26, align: 'left' },
    ],
    rows: pending.map((item, idx) => [
      { type: 'checkbox', checked: false },
      { text: String(idx + 1), align: 'center', color: COLORS.inkMuted },
      { text: sanitizePdfText(item?.name, 'Item'), bold: true },
      { text: formatDetails(item), color: COLORS.inkMuted },
      { text: formatPdfDate(item?.createdAt), color: COLORS.inkMuted },
    ]),
    emptyText: 'No pending items to buy.',
  });

  if (completed.length > 0) {
    drawSectionHeader(ctx, `Completed (${completed.length})`, {
      rightText: 'Already checked off',
    });

    drawTable(ctx, {
      columns: [
        { header: 'Done', fixedWidth: 14, align: 'center', type: 'checkbox' },
        { header: '#', fixedWidth: 10, align: 'center' },
        { header: 'Item Name', weight: 2.2, align: 'left' },
        { header: 'Quantity / Notes', weight: 1.5, align: 'left' },
        { header: 'Added', fixedWidth: 26, align: 'left' },
      ],
      rows: completed.map((item, idx) => [
        { type: 'checkbox', checked: true },
        { text: String(idx + 1), align: 'center', color: COLORS.inkMuted },
        { text: sanitizePdfText(item?.name, 'Item'), color: COLORS.inkMuted },
        { text: formatDetails(item), color: COLORS.inkMuted },
        { text: formatPdfDate(item?.createdAt), color: COLORS.inkMuted },
      ]),
    });
  }

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Household Shopping Checklist',
    output,
  });
};

// -----------------------------------------------------------------------------
// 3. Pantry & Inventory Report PDF (Portrait A4)
// -----------------------------------------------------------------------------
export const generatePantryInventoryPdf = (
  pantryItems = [],
  householdName = '',
  options = {}
) => {
  const safeItems = Array.isArray(pantryItems) ? pantryItems : [];
  if (safeItems.length === 0) {
    throw new Error('No pantry items available to export.');
  }

  const {
    activeTab = 'all',
    selectedCategory = 'All',
    searchTerm = '',
    filename: customFilename = null,
    output = 'save',
  } = options || {};

  const today = startOfToday();
  const safeHousehold = sanitizePdfText(householdName, 'Household');
  const defaultName = `pantry-inventory-${slugifyFilename(safeHousehold, 'household')}-${getDateTag()}.pdf`;
  const { filename, output: finalOutput } = normalizeOutputOptions(
    customFilename ? { filename: customFilename, output } : { output },
    defaultName
  );

  let lowStockCount = 0;
  let expiringCount = 0;
  const categorySet = new Set();

  const evaluated = safeItems
    .map((item) => {
      const qty = toNumber(item?.quantity);
      const minQty = typeof item?.minQuantity !== 'undefined' ? toNumber(item.minQuantity) : 1;
      const isLow = qty <= minQty;
      const cat = sanitizePdfText(item?.category, 'Other');
      categorySet.add(cat);

      const expDate = parseAnyDate(item?.expiryDate);
      let isExpired = false;
      let isExpiringSoon = false;
      if (expDate) {
        const daysLeft = differenceInDays(expDate, today);
        if (isBefore(expDate, today)) isExpired = true;
        else if (daysLeft <= 3) isExpiringSoon = true;
      }

      if (isLow) lowStockCount++;
      if (isExpired || isExpiringSoon) expiringCount++;

      let statusBadge = { type: 'badge', label: 'In Stock', variant: 'success' };
      if (isExpired) statusBadge = { type: 'badge', label: 'Expired', variant: 'danger' };
      else if (isExpiringSoon) statusBadge = { type: 'badge', label: 'Expiring', variant: 'warning' };
      else if (isLow) statusBadge = { type: 'badge', label: 'Low Stock', variant: 'warning' };

      return { item, qty, minQty, cat, expDate, statusBadge };
    })
    .sort((a, b) => a.cat.localeCompare(b.cat) || sanitizePdfText(a.item?.name).localeCompare(sanitizePdfText(b.item?.name)));

  const filterSummary = [
    activeTab === 'low_stock' ? 'Low Stock Only' : activeTab === 'expiring' ? 'Expiring Soon' : 'All Items',
    selectedCategory && selectedCategory !== 'All' ? `Category: ${sanitizePdfText(selectedCategory)}` : null,
    searchTerm ? `Search: "${sanitizePdfText(searchTerm)}"` : null,
  ]
    .filter(Boolean)
    .join('  |  ');

  const ctx = createPdfContext({
    orientation: 'portrait',
    title: `${safeHousehold} - Pantry & Inventory Sheet`,
    subject: 'Household Pantry & Inventory Report',
    docType: 'PANTRY & INVENTORY',
  });

  drawDocumentHeader(ctx, {
    docType: 'PANTRY & INVENTORY',
    title: 'Pantry & Inventory Sheet',
    subtitle: `Household: ${safeHousehold}  |  ${filterSummary}`,
    statusBadge:
      expiringCount > 0 || lowStockCount > 0
        ? { label: `${lowStockCount} LOW  |  ${expiringCount} EXP`, variant: 'warning' }
        : { label: 'STOCK HEALTHY', variant: 'success' },
    refId: generateRefCode('PANTRY', `${safeHousehold}-${safeItems.length}`),
    metaLines: [`Generated: ${formatPdfDate(new Date())}`],
  });

  drawKpiGrid(ctx, [
    {
      label: 'Total Items',
      value: String(safeItems.length),
      subtext: 'Tracked inventory entries',
      variant: 'brand',
    },
    {
      label: 'Low Stock',
      value: String(lowStockCount),
      subtext: 'At or below minimum level',
      variant: lowStockCount > 0 ? 'warning' : 'success',
    },
    {
      label: 'Expiring / Expired',
      value: String(expiringCount),
      subtext: 'Within 3 days or past expiry',
      variant: expiringCount > 0 ? 'danger' : 'success',
    },
    {
      label: 'Categories',
      value: String(categorySet.size),
      subtext: 'Distinct storage groups',
      variant: 'info',
    },
  ]);

  drawSectionHeader(ctx, 'Inventory Stock List', {
    rightText: `Sorted by category & name`,
  });

  const rows = evaluated.map(({ item, qty, minQty, cat, expDate, statusBadge }) => {
    const unit = sanitizePdfText(item?.unit, 'pcs');
    return [
      { text: sanitizePdfText(item?.name, 'Item'), bold: true },
      { text: cat, color: COLORS.inkBody },
      { text: `${qty} ${unit}`, align: 'right', bold: true },
      { text: `${minQty} ${unit}`, align: 'right', color: COLORS.inkMuted },
      { text: expDate ? formatPdfDate(expDate) : '-', color: COLORS.inkMuted },
      statusBadge,
      { text: sanitizePdfText(item?.notes, '-'), color: COLORS.inkMuted },
    ];
  });

  drawTable(ctx, {
    columns: [
      { header: 'Item Name', weight: 1.8, align: 'left' },
      { header: 'Category', fixedWidth: 24, align: 'left' },
      { header: 'Qty', fixedWidth: 20, align: 'right' },
      { header: 'Min', fixedWidth: 18, align: 'right' },
      { header: 'Expiry', fixedWidth: 24, align: 'left' },
      { header: 'Status', fixedWidth: 22, align: 'center', type: 'badge' },
      { header: 'Notes', weight: 1.2, align: 'left' },
    ],
    rows,
    fontSize: 7.7,
  });

  return finalizePdf(ctx, {
    filename,
    footerNote: 'Household Pantry & Inventory Sheet',
    output: finalOutput,
  });
};
