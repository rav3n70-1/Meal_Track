// WhatsApp Business API & Direct Click-to-Chat Service Utility
import { getDisplayName } from './displayName.js';

// Feature flag: keep Meta Cloud API code intact but hidden/disabled until implemented later
export const ENABLE_WHATSAPP_CLOUD_API = false;

/**
 * Format phone number to WhatsApp format (with country code, no + or spaces)
 * @param {string} phoneNumber - Phone number to format
 * @returns {string | null} - Formatted phone number (e.g., 8801712345678)
 */
export const formatPhoneNumber = (phoneNumber) => {
  if (!phoneNumber) return null;

  // Remove all non-digit characters
  let cleaned = String(phoneNumber).replace(/\D/g, '');
  if (!cleaned) return null;

  // If number starts with 0, replace with country code (default: 880 for Bangladesh)
  if (cleaned.startsWith('0')) {
    cleaned = '880' + cleaned.substring(1);
  }

  // If doesn't start with country code, add it (default: 880 for Bangladesh)
  if (!cleaned.startsWith('880') && cleaned.length === 10) {
    cleaned = '880' + cleaned;
  }

  return cleaned;
};

/**
 * Validate phone number format
 * @param {string} phoneNumber - Phone number to validate
 * @returns {boolean} - True if valid
 */
export const isValidPhoneNumber = (phoneNumber) => {
  if (!phoneNumber) return false;
  const cleaned = String(phoneNumber).replace(/\D/g, '');
  return cleaned.length >= 10 && cleaned.length <= 15;
};

/**
 * Check whether Meta WhatsApp Cloud API env credentials are configured.
 * @returns {boolean}
 */
export const hasWhatsAppCloudConfig = () => {
  if (!ENABLE_WHATSAPP_CLOUD_API) return false;
  return Boolean(
    import.meta.env?.VITE_WHATSAPP_PHONE_NUMBER_ID &&
    import.meta.env?.VITE_WHATSAPP_ACCESS_TOKEN
  );
};

/**
 * Build a direct wa.me click-to-chat URL with pre-filled encoded text.
 * Works free without Meta Business API credentials.
 * @param {string} phoneNumber
 * @param {string} message
 * @returns {string | null}
 */
export const buildWhatsAppDirectUrl = (phoneNumber, message = '') => {
  if (!isValidPhoneNumber(phoneNumber)) return null;
  const formatted = formatPhoneNumber(phoneNumber);
  if (!formatted) return null;
  const encoded = encodeURIComponent(String(message || '').trim());
  return `https://wa.me/${formatted}?text=${encoded}`;
};

const formatDateReadable = (dateVal) => {
  if (!dateVal) return 'N/A';
  try {
    const dt = typeof dateVal?.toDate === 'function' ? dateVal.toDate() : new Date(dateVal);
    if (Number.isNaN(dt.getTime())) return 'N/A';
    return dt.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'N/A';
  }
};

/**
 * Extract rich bill allocation & payment summary for a specific member.
 */
export const getMemberBillSummary = (member, bill) => {
  const memberId = member?.uid || member?.id;
  if (!bill || !memberId) return null;

  const memberAmounts = bill.memberCategoryAmounts?.[memberId];
  if (!memberAmounts) return null;

  const totalAmount = Object.values(memberAmounts).reduce(
    (sum, amt) => sum + (parseFloat(amt) || 0),
    0
  );
  if (totalAmount <= 0) return null;

  const memberPayments = bill.memberCategoryPayments?.[memberId] || {};
  const paidAmount = Object.values(memberPayments).reduce(
    (sum, amt) => sum + (parseFloat(amt) || 0),
    0
  );
  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  const paymentStatus =
    paidAmount >= totalAmount - 0.01 ? 'paid' : paidAmount > 0.01 ? 'partial' : 'unpaid';

  let isOverdue = false;
  if (bill.dueDate && paymentStatus !== 'paid') {
    const due = new Date(bill.dueDate);
    const today = new Date();
    due.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    isOverdue = !Number.isNaN(due.getTime()) && due < today;
  }

  const orderedCategories = Array.isArray(bill.categories)
    ? bill.categories
    : Object.keys(memberAmounts);

  const lines = [];
  orderedCategories.forEach((category) => {
    const amt = parseFloat(memberAmounts[category]) || 0;
    if (amt <= 0) return;
    const paid = parseFloat(memberPayments[category]) || 0;
    const rem = Math.max(0, amt - paid);

    if (paid >= amt - 0.01) {
      lines.push(`• ${category}: ৳${amt.toFixed(2)} (Paid)`);
    } else if (paid > 0.01) {
      lines.push(`• ${category}: ৳${amt.toFixed(2)} (Paid ৳${paid.toFixed(2)}, Due ৳${rem.toFixed(2)})`);
    } else {
      lines.push(`• ${category}: ৳${amt.toFixed(2)} (Due)`);
    }
  });

  const categoryBreakdown = lines.length > 0 ? lines.join('\n') : '• No category breakdown';

  return {
    memberId,
    totalAmount,
    paidAmount,
    remainingAmount,
    paymentStatus,
    isOverdue,
    dueDate: formatDateReadable(bill.dueDate),
    categoryBreakdown,
    billDescription: bill.description || 'Bill',
  };
};

/**
 * Safely personalize a WhatsApp template for a member with bill/debt context.
 */
export const personalizeWhatsAppMessage = (
  template = '',
  { member = {}, bill = null, debtInfo = null, householdName = '' } = {}
) => {
  let text = String(template || '');
  const memberName = getDisplayName(member);
  const safeHousehold = householdName || bill?.householdName || 'Household';

  text = text
    .replace(/\{memberName\}/g, memberName)
    .replace(/\{householdName\}/g, safeHousehold);

  if (bill) {
    const summary = getMemberBillSummary(member, bill);
    const fallbackDue = formatDateReadable(bill.dueDate);
    const statusLabel = summary
      ? summary.paymentStatus === 'paid'
        ? 'Paid'
        : summary.paymentStatus === 'partial'
        ? summary.isOverdue
          ? 'Partially Paid (Overdue)'
          : 'Partially Paid'
        : summary.isOverdue
        ? 'Overdue'
        : 'Unpaid'
      : 'Pending';

    text = text
      .replace(/\{billDescription\}/g, summary?.billDescription || bill.description || 'Bill')
      .replace(/\{dueDate\}/g, summary?.dueDate || fallbackDue)
      .replace(/\{totalAmount\}/g, `৳${(summary?.totalAmount || 0).toFixed(2)}`)
      .replace(/\{paidAmount\}/g, `৳${(summary?.paidAmount || 0).toFixed(2)}`)
      .replace(/\{remainingAmount\}/g, `৳${(summary?.remainingAmount || 0).toFixed(2)}`)
      .replace(/\{paymentStatus\}/g, statusLabel)
      .replace(/\{categoryBreakdown\}/g, summary?.categoryBreakdown || '');
  }

  if (debtInfo) {
    const resolvedDebt =
      typeof debtInfo === 'function'
        ? debtInfo(member)
        : debtInfo[member?.uid || member?.id] || debtInfo;
    if (resolvedDebt) {
      const amt = parseFloat(resolvedDebt.debtAmount || 0);
      text = text
        .replace(/\{debtAmount\}/g, `৳${amt.toFixed(2)}`)
        .replace(/\{creditorName\}/g, resolvedDebt.creditorName || 'Household Member')
        .replace(/\{debtDetails\}/g, resolvedDebt.debtDetails || 'Shared household balance');
    }
  }

  // Clean up accidental 3+ consecutive newlines
  return text.replace(/\n{3,}/g, '\n\n').trim();
};

export const BILL_WHATSAPP_TEMPLATES = [
  {
    id: 'bill_reminder',
    label: 'Bill Reminder',
    build: () =>
      `🏠 *{householdName} — Bill Reminder*\n\n` +
      `Hello {memberName},\n\n` +
      `This is a friendly reminder for *{billDescription}*:\n` +
      `*Total Billed:* {totalAmount}\n` +
      `*Paid:* {paidAmount}\n` +
      `*Remaining Due:* {remainingAmount}\n` +
      `*Due Date:* {dueDate}\n` +
      `*Status:* {paymentStatus}\n\n` +
      `*Breakdown:*\n{categoryBreakdown}\n\n` +
      `Please settle the remaining balance on time. Thank you! 🙏`,
  },
  {
    id: 'partial_followup',
    label: 'Partial / Balance Due',
    build: () =>
      `📋 *{householdName} — Balance Update*\n\n` +
      `Hi {memberName},\n\n` +
      `Update on *{billDescription}*:\n` +
      `• Total: {totalAmount}\n` +
      `• Already Paid: {paidAmount}\n` +
      `• *Remaining Due:* {remainingAmount}\n` +
      `• Due Date: {dueDate}\n\n` +
      `*Category Status:*\n{categoryBreakdown}\n\n` +
      `Kindly clear the remaining balance at your earliest convenience. Thank you!`,
  },
  {
    id: 'overdue_alert',
    label: 'Overdue Notice',
    build: () =>
      `⚠️ *Payment Overdue — {billDescription}*\n\n` +
      `Hello {memberName},\n\n` +
      `Your payment for *{billDescription}* (Due: {dueDate}) is currently *{paymentStatus}*.\n\n` +
      `*Remaining Balance:* {remainingAmount}\n\n` +
      `*Breakdown:*\n{categoryBreakdown}\n\n` +
      `Please complete your payment today or let the manager know. Thank you!`,
  },
  {
    id: 'full_breakdown',
    label: 'Full Breakdown',
    build: () =>
      `📊 *{billDescription} — Statement*\n\n` +
      `Member: *{memberName}*\n` +
      `Status: *{paymentStatus}*\n` +
      `Due Date: {dueDate}\n\n` +
      `*Itemized Categories:*\n{categoryBreakdown}\n\n` +
      `*Summary:*\n` +
      `• Total: {totalAmount}\n` +
      `• Paid: {paidAmount}\n` +
      `• Balance Due: {remainingAmount}\n\n` +
      `Thank you!`,
  },
  {
    id: 'payment_thanks',
    label: 'Payment Thank You',
    build: () =>
      `✅ *Payment Confirmed — {billDescription}*\n\n` +
      `Hello {memberName},\n\n` +
      `Thank you for your payment! Here is your updated summary:\n` +
      `• Total: {totalAmount}\n` +
      `• Paid: {paidAmount}\n` +
      `• Remaining: {remainingAmount}\n` +
      `• Status: *{paymentStatus}*\n\n` +
      `Appreciate your prompt settlement! 🙏`,
  },
];

export const GENERAL_WHATSAPP_TEMPLATES = [
  {
    id: 'general_payment',
    label: 'Payment Reminder',
    build: () =>
      `📋 *{householdName} — Payment Reminder*\n\n` +
      `Hello {memberName},\n\n` +
      `This is a reminder regarding your pending household bills/balances.\n` +
      `Please check the MealTracker app and settle any outstanding amounts.\n\n` +
      `Thank you! 🙏`,
  },
  {
    id: 'general_account',
    label: 'Account Update',
    build: () =>
      `📊 *{householdName} — Account Update*\n\n` +
      `Hi {memberName},\n\n` +
      `Please check your account in the app for updated bill allocations and recent payments.\n` +
      `Let the manager know if you have any questions.\n\n` +
      `Thank you!`,
  },
  {
    id: 'general_notice',
    label: 'Quick Notice',
    build: () =>
      `🔔 *{householdName} — Notice*\n\n` +
      `Hello {memberName},\n\n` +
      `Please review your latest household updates in the app when you get a moment.\n\n` +
      `Thank you!`,
  },
];

export const buildDebtReminderTemplate = () =>
  `💸 *{householdName} — Debt Settlement Reminder*\n\n` +
  `Hello {memberName},\n\n` +
  `Friendly reminder regarding your household balance:\n` +
  `• *Amount Owed:* {debtAmount}\n` +
  `• *Owed To:* {creditorName}\n` +
  `• *Details:* {debtDetails}\n\n` +
  `Please settle at your convenience and record it in the app. Thank you! 🙏`;

/**
 * Test WhatsApp API credentials
 * @returns {Promise<{success: boolean, message: string, details?: any}>}
 */
export const testWhatsAppCredentials = async () => {
  const phoneNumberId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
  const apiVersion = import.meta.env.VITE_WHATSAPP_API_VERSION || 'v21.0';

  if (!phoneNumberId || !accessToken) {
    return {
      success: false,
      message: 'Cloud API credentials not configured in .env (Direct WhatsApp mode is still available)',
      details: {
        hasPhoneNumberId: !!phoneNumberId,
        hasAccessToken: !!accessToken,
      },
    };
  }

  try {
    const testUrl = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}`;
    const response = await fetch(testUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const data = await response.json();

    if (response.ok) {
      return {
        success: true,
        message: 'Credentials are valid',
        details: data,
      };
    }

    return {
      success: false,
      message: data.error?.message || 'Invalid credentials',
      details: data.error,
    };
  } catch (error) {
    return {
      success: false,
      message: error.message || 'Failed to test credentials',
      details: { error: error.message },
    };
  }
};

/**
 * Send WhatsApp message using Meta's WhatsApp Cloud API
 * @param {string} to - Recipient phone number
 * @param {string} message - Message content
 */
export const sendWhatsAppMessage = async (to, message) => {
  if (!to || !message) {
    throw new Error('Phone number and message are required');
  }

  if (!isValidPhoneNumber(to)) {
    throw new Error(`Invalid phone number format: ${to}`);
  }

  const phoneNumberId = import.meta.env.VITE_WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = import.meta.env.VITE_WHATSAPP_ACCESS_TOKEN;
  const apiVersion = import.meta.env.VITE_WHATSAPP_API_VERSION || 'v21.0';

  if (!phoneNumberId || !accessToken) {
    throw new Error('WhatsApp Cloud API credentials not configured. Use Direct WhatsApp mode instead.');
  }

  try {
    const formattedTo = formatPhoneNumber(to);
    if (!formattedTo) {
      throw new Error(`Invalid phone number: ${to}`);
    }

    const apiUrl = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

    const requestBody = {
      messaging_product: 'whatsapp',
      to: formattedTo,
      type: 'text',
      text: {
        preview_url: false,
        body: message,
      },
    };

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(requestBody),
    });

    let responseData;
    try {
      const responseText = await response.text();
      responseData = JSON.parse(responseText);
    } catch {
      throw new Error(`Invalid response from WhatsApp API: ${response.status} ${response.statusText}`);
    }

    if (!response.ok) {
      const errorMessage = responseData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
      const errorCode = responseData.error?.code;
      const errorType = responseData.error?.type;
      const errorDetails = responseData.error?.error_subcode || responseData.error?.error_user_msg;
      const fbtraceId = responseData.error?.fbtrace_id;

      let userFriendlyError = errorMessage;
      if (errorCode === 131047) {
        userFriendlyError = 'Recipient phone number is not registered on WhatsApp.';
      } else if (errorCode === 131026) {
        userFriendlyError = 'Recipient phone number is invalid.';
      } else if (errorCode === 190) {
        userFriendlyError = 'Access token is invalid or expired.';
      } else if (errorCode === 100) {
        userFriendlyError = `Invalid parameter: ${errorMessage}`;
      } else if (errorType === 'OAuthException') {
        userFriendlyError = `Authentication failed: ${errorMessage}`;
      } else if (errorCode === 131031) {
        userFriendlyError = 'Message template required (outside 24-hour customer care window).';
      } else if (errorCode === 131051) {
        userFriendlyError = 'Recipient phone number is not a valid WhatsApp number.';
      }

      const fullError = new Error(userFriendlyError);
      fullError.errorCode = errorCode;
      fullError.errorType = errorType;
      fullError.errorDetails = errorDetails;
      fullError.fbtraceId = fbtraceId;
      throw fullError;
    }

    return { success: true, data: responseData };
  } catch (error) {
    if (error.message?.includes('Failed to fetch') || error.message?.includes('NetworkError')) {
      throw new Error('Network error: Could not connect to WhatsApp API.');
    }
    throw error;
  }
};

/**
 * Send bill creation notification via WhatsApp Cloud API (when configured)
 */
export const sendBillCreationWhatsApp = async (member, bill, memberAmount) => {
  if (!member?.mobileNumber || !hasWhatsAppCloudConfig()) {
    return false;
  }

  const memberName = getDisplayName(member);
  const dueDate = formatDateReadable(bill.dueDate);
  const billDescription = bill.description || 'Bill';

  let categoryBreakdown = '';
  if (bill.categories && bill.memberCategoryAmounts?.[member.uid]) {
    const memberAmounts = bill.memberCategoryAmounts[member.uid];
    const categories = bill.categories.filter((cat) => parseFloat(memberAmounts[cat]) > 0);

    if (categories.length > 0) {
      categoryBreakdown = '\n\nBreakdown:\n';
      categories.forEach((category) => {
        const amount = parseFloat(memberAmounts[category]) || 0;
        if (amount > 0) {
          categoryBreakdown += `• ${category}: ৳${amount.toFixed(2)}\n`;
        }
      });
    }
  }

  const message =
    `🏠 *New Bill Created*\n\n` +
    `Hello ${memberName},\n\n` +
    `A new bill has been created for you:\n\n` +
    `*Description:* ${billDescription}\n` +
    `*Your Amount:* ৳${memberAmount.toFixed(2)}${categoryBreakdown}\n` +
    `*Due Date:* ${dueDate}\n\n` +
    `Please make your payment on time.\n\nThank you! 🙏`;

  try {
    const result = await sendWhatsAppMessage(member.mobileNumber, message);
    return result?.success || false;
  } catch (error) {
    console.error(`Failed to send bill creation WhatsApp to ${memberName}:`, error);
    return false;
  }
};

/**
 * Send payment received notification via WhatsApp Cloud API (when configured)
 */
export const sendPaymentReceivedWhatsApp = async (
  member,
  bill,
  paymentAmount,
  paymentStatus,
  remainingAmount = 0
) => {
  if (!member?.mobileNumber || !hasWhatsAppCloudConfig()) {
    return false;
  }

  const memberName = getDisplayName(member);
  const billDescription = bill.description || 'Bill';

  let message =
    `💰 *Payment Received*\n\n` +
    `Hello ${memberName},\n\n` +
    `Payment received for: *${billDescription}*\n\n` +
    `*Payment Amount:* ৳${paymentAmount.toFixed(2)}\n`;

  if (paymentStatus === 'full') {
    message += `\n✅ *Status:* Full Payment Received\n\nThank you for your payment! 🙏`;
  } else {
    message +=
      `\n⏳ *Status:* Partial Payment Received\n` +
      `*Remaining Amount:* ৳${remainingAmount.toFixed(2)}\n\n` +
      `Please pay the remaining amount at your earliest convenience.`;
  }

  try {
    const result = await sendWhatsAppMessage(member.mobileNumber, message);
    return result?.success || false;
  } catch (error) {
    console.error(`Failed to send payment received WhatsApp to ${memberName}:`, error);
    return false;
  }
};
