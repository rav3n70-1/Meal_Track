// Design tokens, typography scale, sanitization, and shared helpers for MealTracker PDFs
import { getDisplayName } from '../displayName.js';

export const EPS = 0.009;

export const COLORS = {
  brandDark: [15, 39, 36],       // #0F2724 - deep slate-emerald header
  brandMid: [6, 95, 70],         // #065F46 - rich emerald
  brandAccent: [16, 185, 129],   // #10B981 - primary emerald accent
  brandMint: [110, 231, 183],    // #6EE7B7 - soft mint highlight on dark
  brandSoft: [236, 253, 245],    // #ECFDF5 - soft emerald tint
  brandSoftBorder: [167, 243, 208], // #A7F3D0

  inkPrimary: [15, 23, 42],      // #0F172A - Slate 900
  inkBody: [51, 65, 85],         // #334155 - Slate 700
  inkMuted: [100, 116, 139],     // #64748B - Slate 500
  inkSubtle: [148, 163, 184],    // #94A3B8 - Slate 400

  white: [255, 255, 255],
  surface: [248, 250, 252],      // #F8FAFC - Slate 50
  tableHeaderBg: [241, 245, 249],// #F1F5F9 - Slate 100
  tableTotalBg: [236, 253, 245], // #ECFDF5
  trackBg: [226, 232, 240],      // #E2E8F0

  border: [226, 232, 240],       // #E2E8F0
  borderStrong: [203, 213, 225], // #CBD5E1
  headerSubtleText: [203, 213, 225],
};

export const STATUS_STYLES = {
  success: {
    bg: [220, 252, 231],
    tint: [240, 253, 244],
    text: [21, 128, 61],
    border: [134, 239, 172],
    dot: [16, 185, 129],
  },
  warning: {
    bg: [254, 243, 199],
    tint: [255, 251, 235],
    text: [180, 83, 9],
    border: [252, 211, 77],
    dot: [245, 158, 11],
  },
  danger: {
    bg: [254, 226, 226],
    tint: [254, 242, 242],
    text: [185, 28, 28],
    border: [252, 165, 165],
    dot: [239, 68, 68],
  },
  neutral: {
    bg: [241, 245, 249],
    tint: [248, 250, 252],
    text: [71, 85, 105],
    border: [203, 213, 225],
    dot: [148, 163, 184],
  },
  info: {
    bg: [224, 242, 254],
    tint: [240, 249, 255],
    text: [3, 105, 161],
    border: [125, 211, 252],
    dot: [14, 165, 233],
  },
  brand: {
    bg: [236, 253, 245],
    tint: [240, 253, 244],
    text: [6, 95, 70],
    border: [167, 243, 208],
    dot: [16, 185, 129],
  },
};

export const LAYOUT = {
  portraitMargin: 14,
  landscapeMargin: 12,
  footerHeight: 14,
  continuationHeaderHeight: 11,
};

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Sanitize text for jsPDF standard WinAnsi Helvetica font.
 * Replaces Taka sign with 'BDT ', normalizes typographic punctuation,
 * and strips emojis / non-ASCII glyphs to prevent mojibake.
 */
export const sanitizePdfText = (value, fallback = '') => {
  if (value === null || typeof value === 'undefined') return fallback;
  let str = String(value);
  if (!str) return fallback;

  str = str
    .replace(/\r\n?/g, '\n')
    .replace(/\u09F3/g, 'BDT ')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2015]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF\u25AA]/g, '-')
    .replace(/\u00F7/g, '/')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00A0/g, ' ')
    // Remove surrogate pairs (emojis etc.) and characters outside printable ASCII + \n
    .replace(/[\uD800-\uDFFF]/g, '')
    .replace(/[^\x20-\x7E\n]/g, '');

  const cleaned = str
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .trim();

  return cleaned || fallback;
};

/**
 * Safely parse numeric value; returns 0 on null/NaN/Infinity.
 */
export const toNumber = (val) => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const parsed = parseFloat(val.replace(/,/g, '').trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const numberFormatters = new Map();
const getFormatter = (decimals) => {
  if (!numberFormatters.has(decimals)) {
    numberFormatters.set(
      decimals,
      new Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    );
  }
  return numberFormatters.get(decimals);
};

/**
 * Format numeric value with thousand separators, clamping -0.00 to 0.00.
 */
export const formatNumber = (val, decimals = 2) => {
  let num = toNumber(val);
  if (Math.abs(num) < 0.005) num = 0;
  return getFormatter(decimals).format(num);
};

/**
 * Format money cleanly for PDFs using BDT prefix.
 */
export const formatMoney = (
  val,
  { prefix = 'BDT ', signed = false, showZero = true, decimals = 2 } = {}
) => {
  let num = toNumber(val);
  if (Math.abs(num) < 0.005) num = 0;
  if (!showZero && num === 0) return '-';

  const absFormatted = formatNumber(Math.abs(num), decimals);
  if (num < 0) {
    return `-${prefix}${absFormatted}`;
  }
  if (signed && num > 0) {
    return `+${prefix}${absFormatted}`;
  }
  return `${prefix}${absFormatted}`;
};

/**
 * Parse Date, ISO string, numeric timestamp, or Firestore Timestamp safely.
 */
export const parseAnyDate = (d) => {
  if (!d) return null;
  try {
    if (d instanceof Date) {
      return isNaN(d.getTime()) ? null : d;
    }
    if (typeof d?.toDate === 'function') {
      const dt = d.toDate();
      return dt instanceof Date && !isNaN(dt.getTime()) ? dt : null;
    }
    if (typeof d === 'object' && typeof d.seconds === 'number') {
      const ms = d.seconds * 1000 + Math.floor((d.nanoseconds || 0) / 1e6);
      const dt = new Date(ms);
      return isNaN(dt.getTime()) ? null : dt;
    }
    if (typeof d === 'number') {
      const dt = new Date(d);
      return isNaN(dt.getTime()) ? null : dt;
    }
    if (typeof d === 'string') {
      const trimmed = d.trim();
      if (!trimmed) return null;
      // Handle YYYY-MM-DD as local date to avoid UTC off-by-one shifts
      const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
      if (ymd) {
        const dt = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
        return isNaN(dt.getTime()) ? null : dt;
      }
      const dt = new Date(trimmed);
      return isNaN(dt.getTime()) ? null : dt;
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Format date deterministically as "08 Dec 2026".
 */
export const formatPdfDate = (d) => {
  const dt = parseAnyDate(d);
  if (!dt) return 'N/A';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mon = MONTHS_SHORT[dt.getMonth()];
  const yyyy = dt.getFullYear();
  return `${dd} ${mon} ${yyyy}`;
};

/**
 * Format datetime deterministically as "08 Dec 2026, 09:45 PM".
 */
export const formatPdfDateTime = (d) => {
  const dt = parseAnyDate(d);
  if (!dt) return 'N/A';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mon = MONTHS_SHORT[dt.getMonth()];
  const yyyy = dt.getFullYear();
  let hours = dt.getHours();
  const mins = String(dt.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${dd} ${mon} ${yyyy}, ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
};

/**
 * Check if a dueDate is strictly in the past (before today) and not paid.
 */
export const isDateOverdue = (dueDate, isPaid = false) => {
  if (isPaid || !dueDate) return false;
  const due = parseAnyDate(dueDate);
  if (!due) return false;
  const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return dueMidnight < todayMidnight;
};

/**
 * Create a clean filename-safe slug.
 */
export const slugifyFilename = (text, fallback = 'document') => {
  const safe = sanitizePdfText(text, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return safe || fallback;
};

/**
 * Date tag YYYY-MM-DD for default filenames.
 */
export const getDateTag = (d = new Date()) => {
  const dt = parseAnyDate(d) || new Date();
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

/**
 * Deterministic short reference code: e.g. RCP-20261208-4F9A.
 */
export const generateRefCode = (prefix = 'DOC', seed = '') => {
  const dateTag = getDateTag().replace(/-/g, '');
  const str = String(seed || prefix);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(4, '0').slice(0, 4);
  return `${sanitizePdfText(prefix, 'DOC')}-${dateTag}-${hex}`;
};

/**
 * Normalize optional trailing filenameOrOptions argument.
 * Supports legacy string filename or options object { filename, output }.
 */
export const normalizeOutputOptions = (filenameOrOptions, defaultFilename) => {
  if (typeof filenameOrOptions === 'string' && filenameOrOptions.trim()) {
    return { filename: filenameOrOptions.trim(), output: 'save' };
  }
  if (filenameOrOptions && typeof filenameOrOptions === 'object') {
    return {
      filename:
        typeof filenameOrOptions.filename === 'string' && filenameOrOptions.filename.trim()
          ? filenameOrOptions.filename.trim()
          : defaultFilename,
      output: filenameOrOptions.output || 'save',
    };
  }
  return { filename: defaultFilename, output: 'save' };
};

/**
 * Resolve a member display name safely across household members, rent-only members,
 * and optional bill.memberBreakdown fallback.
 */
export const resolveMemberDisplayName = (
  memberId,
  membersList = [],
  fallbackBreakdown = []
) => {
  if (!memberId) return 'Unknown';
  const found = Array.isArray(membersList)
    ? membersList.find((m) => m && (m.uid === memberId || m.id === memberId))
    : null;
  if (found) {
    return sanitizePdfText(getDisplayName(found), String(memberId));
  }
  if (Array.isArray(fallbackBreakdown)) {
    const fb = fallbackBreakdown.find((m) => m && m.memberId === memberId);
    if (fb?.memberName) return sanitizePdfText(fb.memberName, String(memberId));
  }
  return sanitizePdfText(String(memberId), 'Unknown');
};
