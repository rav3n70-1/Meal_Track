// Upgraded Hybrid WhatsApp Modal (Direct wa.me Click-to-Chat + Meta Cloud API)
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  MessageSquare,
  Send,
  X,
  User,
  Phone,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Copy,
  Save,
  Eye,
  Sparkles,
} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import {
  ENABLE_WHATSAPP_CLOUD_API,
  sendWhatsAppMessage,
  testWhatsAppCredentials,
  hasWhatsAppCloudConfig,
  buildWhatsAppDirectUrl,
  isValidPhoneNumber,
  getMemberBillSummary,
  personalizeWhatsAppMessage,
  BILL_WHATSAPP_TEMPLATES,
  GENERAL_WHATSAPP_TEMPLATES,
  buildDebtReminderTemplate,
} from '../../utils/whatsappService';
import { useHousehold } from '../../context/HouseholdContext';
import { useRentBills } from '../../context/RentBillsContext';
import { getDisplayName } from '../../utils/displayName';
import toast from 'react-hot-toast';

const SendWhatsAppModal = ({
  isOpen,
  onClose,
  members = [],
  selectedMembers = [],
  initialMemberId = null,
  bill = null,
  debtContext = null,
  initialMessage = '',
  title = 'Send WhatsApp Message',
}) => {
  const { household, updateMember } = useHousehold();
  const { updateRentBillMember } = useRentBills();

  const cloudConfigured = ENABLE_WHATSAPP_CLOUD_API && hasWhatsAppCloudConfig();
  const [deliveryMode, setDeliveryMode] = useState(cloudConfigured ? 'api' : 'direct');
  const [recipientFilter, setRecipientFilter] = useState('unpaid_partial');
  const [message, setMessage] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [previewMemberId, setPreviewMemberId] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState({}); // { [id]: 'sent' | 'opened' | 'error' }
  const [sendErrors, setSendErrors] = useState({}); // { [id]: string }
  const [inlinePhones, setInlinePhones] = useState({}); // { [id]: string }
  const [savingPhoneId, setSavingPhoneId] = useState(null);

  const textareaRef = useRef(null);
  const initializedOpenRef = useRef(false);

  const getMemberId = (m) => m?.uid || m?.id;

  // Enrich members with bill summary when bill is present
  const enrichedMembers = useMemo(() => {
    return (Array.isArray(members) ? members : []).map((m) => {
      const id = getMemberId(m);
      const summary = bill ? getMemberBillSummary(m, bill) : null;
      return { member: m, id, summary };
    });
  }, [members, bill]);

  // Members relevant to current context (for bill: billed members; otherwise all members)
  const scopedMembers = useMemo(() => {
    if (!bill) return enrichedMembers;
    const billed = enrichedMembers.filter((e) => e.summary !== null);
    return billed.length > 0 ? billed : enrichedMembers;
  }, [bill, enrichedMembers]);

  // Apply smart recipient filter when bill exists
  const filteredMembers = useMemo(() => {
    if (!bill) return scopedMembers;
    if (recipientFilter === 'unpaid_partial') {
      return scopedMembers.filter(
        (e) => e.summary && (e.summary.paymentStatus === 'unpaid' || e.summary.paymentStatus === 'partial')
      );
    }
    if (recipientFilter === 'paid') {
      return scopedMembers.filter((e) => e.summary && e.summary.paymentStatus === 'paid');
    }
    return scopedMembers;
  }, [bill, scopedMembers, recipientFilter]);

  const membersWithPhone = useMemo(
    () => filteredMembers.filter((e) => Boolean(e.member?.mobileNumber)),
    [filteredMembers]
  );

  const missingPhoneMembers = useMemo(
    () => filteredMembers.filter((e) => !e.member?.mobileNumber),
    [filteredMembers]
  );

  // Initialize ONLY when modal transitions from closed -> open (prevents resetting selection while typing!)
  useEffect(() => {
    if (!isOpen) {
      initializedOpenRef.current = false;
      setMessage('');
      setSendStatus({});
      setSendErrors({});
      setSelectedMemberIds([]);
      setPreviewMemberId(null);
      setInlinePhones({});
      return;
    }

    if (initializedOpenRef.current) return;
    initializedOpenRef.current = true;

    setDeliveryMode(ENABLE_WHATSAPP_CLOUD_API && hasWhatsAppCloudConfig() ? 'api' : 'direct');
    setSendStatus({});
    setSendErrors({});

    if (initialMemberId) {
      setRecipientFilter('all_billed');
      const target = enrichedMembers.find((e) => e.id === initialMemberId);
      setSelectedMemberIds(target?.member?.mobileNumber ? [initialMemberId] : []);
      setPreviewMemberId(initialMemberId);
    } else if (bill) {
      const unpaidOrPartial = scopedMembers.filter(
        (e) => e.summary && e.summary.paymentStatus !== 'paid'
      );
      const useFilter = unpaidOrPartial.length > 0 ? 'unpaid_partial' : 'all_billed';
      setRecipientFilter(useFilter);

      const defaultPool = useFilter === 'unpaid_partial' ? unpaidOrPartial : scopedMembers;
      const defaultSelected = defaultPool
        .filter((e) => e.member?.mobileNumber)
        .map((e) => e.id);
      setSelectedMemberIds(defaultSelected);
      setPreviewMemberId(defaultSelected[0] || defaultPool[0]?.id || null);
    } else if (selectedMembers && selectedMembers.length > 0) {
      const validIds = selectedMembers.filter((m) => m?.mobileNumber).map(getMemberId);
      setSelectedMemberIds(validIds);
      setPreviewMemberId(validIds[0] || getMemberId(selectedMembers[0]) || null);
    } else {
      const validIds = scopedMembers.filter((e) => e.member?.mobileNumber).map((e) => e.id);
      setSelectedMemberIds(validIds);
      setPreviewMemberId(validIds[0] || scopedMembers[0]?.id || null);
    }

    if (initialMessage) {
      setMessage(initialMessage);
    } else if (debtContext) {
      setMessage(buildDebtReminderTemplate());
    } else if (bill) {
      setMessage(BILL_WHATSAPP_TEMPLATES[0].build());
    } else {
      setMessage(GENERAL_WHATSAPP_TEMPLATES[0].build());
    }
  }, [
    isOpen,
    bill,
    debtContext,
    initialMemberId,
    initialMessage,
    selectedMembers,
    enrichedMembers,
    scopedMembers,
  ]);

  // Keep previewMemberId valid as selection changes
  useEffect(() => {
    if (!isOpen) return;
    if (selectedMemberIds.length > 0 && !selectedMemberIds.includes(previewMemberId)) {
      setPreviewMemberId(selectedMemberIds[0]);
    } else if (selectedMemberIds.length === 0 && !previewMemberId && filteredMembers[0]) {
      setPreviewMemberId(filteredMembers[0].id);
    }
  }, [isOpen, selectedMemberIds, previewMemberId, filteredMembers]);

  const handleFilterChange = (nextFilter) => {
    setRecipientFilter(nextFilter);
    if (!bill) return;
    const pool = scopedMembers.filter((e) => {
      if (nextFilter === 'unpaid_partial') {
        return e.summary && e.summary.paymentStatus !== 'paid';
      }
      if (nextFilter === 'paid') {
        return e.summary && e.summary.paymentStatus === 'paid';
      }
      return true;
    });
    const nextIds = pool.filter((e) => e.member?.mobileNumber).map((e) => e.id);
    setSelectedMemberIds(nextIds);
    if (nextIds.length > 0) setPreviewMemberId(nextIds[0]);
  };

  const handleMemberToggle = (memberId) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleSelectAll = () => {
    const visibleIds = membersWithPhone.map((e) => e.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedMemberIds.includes(id));
    if (allSelected) {
      setSelectedMemberIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleSaveInlinePhone = async (entry) => {
    const phone = (inlinePhones[entry.id] || '').trim();
    if (!isValidPhoneNumber(phone)) {
      toast.error('Please enter a valid phone number (e.g., 017XXXXXXXX)');
      return;
    }

    setSavingPhoneId(entry.id);
    try {
      if (entry.member?.isRentOnly) {
        await updateRentBillMember(entry.id, { mobileNumber: phone });
      } else {
        await updateMember(entry.id, { mobileNumber: phone });
      }
      setSelectedMemberIds((prev) => (prev.includes(entry.id) ? prev : [...prev, entry.id]));
      setInlinePhones((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
      toast.success(`Saved phone number for ${getDisplayName(entry.member)}`);
    } catch (error) {
      toast.error(error.message || 'Failed to save phone number');
    } finally {
      setSavingPhoneId(null);
    }
  };

  const insertPlaceholder = (token) => {
    const el = textareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : ''}${token}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const next = message.slice(0, start) + token + message.slice(end);
    setMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const getPersonalizedText = (member) =>
    personalizeWhatsAppMessage(message, {
      member,
      bill,
      debtInfo: debtContext,
      householdName: household?.name || bill?.householdName || '',
    });

  const handleCopyForMember = async (member) => {
    const text = getPersonalizedText(member);
    if (!text) {
      toast.error('Please enter a message first');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied message for ${getDisplayName(member)}`);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleOpenDirectForMember = (member) => {
    const text = getPersonalizedText(member);
    if (!text) {
      toast.error('Please enter a message first');
      return false;
    }
    const url = buildWhatsAppDirectUrl(member?.mobileNumber, text);
    if (!url) {
      toast.error(`Invalid phone number for ${getDisplayName(member)}`);
      return false;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    const id = getMemberId(member);
    setSendStatus((prev) => ({ ...prev, [id]: 'opened' }));
    return true;
  };

  const selectedEntries = useMemo(
    () =>
      enrichedMembers.filter(
        (e) => selectedMemberIds.includes(e.id) && Boolean(e.member?.mobileNumber)
      ),
    [enrichedMembers, selectedMemberIds]
  );

  const pendingDirectQueue = useMemo(
    () => selectedEntries.filter((e) => sendStatus[e.id] !== 'opened'),
    [selectedEntries, sendStatus]
  );

  const handleOpenNextDirect = () => {
    if (!message.trim()) {
      toast.error('Please enter a message');
      return;
    }
    if (selectedEntries.length === 0) {
      toast.error('Please select at least one member with a phone number');
      return;
    }
    const nextEntry = pendingDirectQueue[0] || selectedEntries[0];
    const opened = handleOpenDirectForMember(nextEntry.member);
    if (opened) {
      const doneCount = selectedEntries.filter(
        (e) => e.id === nextEntry.id || sendStatus[e.id] === 'opened'
      ).length;
      if (doneCount === selectedEntries.length) {
        toast.success(`Opened WhatsApp for all ${selectedEntries.length} member(s)`);
      }
    }
  };

  const handleCloudApiSend = async () => {
    if (!message.trim()) {
      toast.error('Please enter a message');
      return;
    }
    if (selectedEntries.length === 0) {
      toast.error('Please select at least one member with a phone number');
      return;
    }

    setSending(true);
    setSendStatus({});
    setSendErrors({});

    if (import.meta.env.DEV) {
      const credCheck = await testWhatsAppCredentials();
      if (!credCheck.success) {
        toast.error(credCheck.message || 'Cloud API credentials invalid. Switching to Direct WhatsApp is recommended.');
        setSending(false);
        return;
      }
    }

    let successCount = 0;
    let failCount = 0;

    for (const entry of selectedEntries) {
      const text = getPersonalizedText(entry.member);
      try {
        const result = await sendWhatsAppMessage(entry.member.mobileNumber, text);
        if (result?.success) {
          successCount++;
          setSendStatus((prev) => ({ ...prev, [entry.id]: 'sent' }));
        } else {
          failCount++;
          setSendStatus((prev) => ({ ...prev, [entry.id]: 'error' }));
          setSendErrors((prev) => ({ ...prev, [entry.id]: 'Failed to send' }));
        }
      } catch (err) {
        failCount++;
        setSendStatus((prev) => ({ ...prev, [entry.id]: 'error' }));
        setSendErrors((prev) => ({
          ...prev,
          [entry.id]: err?.message || 'Send failed',
        }));
      }

      if (selectedEntries.length > 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }

    setSending(false);

    if (successCount > 0 && failCount === 0) {
      toast.success(`Sent WhatsApp message to ${successCount} member(s)`);
      onClose();
    } else if (successCount > 0 && failCount > 0) {
      toast.error(`Sent to ${successCount}, failed for ${failCount}. Use wa.me fallback below.`);
    } else {
      toast.error('Cloud API send failed. Use the Direct wa.me fallback button on each member.');
    }
  };

  const previewEntry =
    enrichedMembers.find((e) => e.id === previewMemberId) ||
    selectedEntries[0] ||
    filteredMembers[0] ||
    null;

  const previewText = previewEntry ? getPersonalizedText(previewEntry.member) : message;

  const placeholderChips = useMemo(() => {
    const base = ['{memberName}', '{householdName}'];
    if (bill) {
      return [
        ...base,
        '{billDescription}',
        '{totalAmount}',
        '{paidAmount}',
        '{remainingAmount}',
        '{dueDate}',
        '{paymentStatus}',
        '{categoryBreakdown}',
      ];
    }
    if (debtContext) {
      return [...base, '{debtAmount}', '{creditorName}', '{debtDetails}'];
    }
    return base;
  }, [bill, debtContext]);

  const templates = bill ? BILL_WHATSAPP_TEMPLATES : GENERAL_WHATSAPP_TEMPLATES;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="xl">
      <div className="space-y-5 max-h-[78vh] overflow-y-auto pr-1">
        {/* Delivery Mode Switcher (hidden while Cloud API is disabled) */}
        {ENABLE_WHATSAPP_CLOUD_API && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-accent/60 border border-border">
            <div className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground block text-sm">
                Delivery Method
              </span>
              {deliveryMode === 'direct'
                ? 'Opens WhatsApp Web / App with pre-filled personalized text (No API setup needed)'
                : 'Sends automatically in background via Meta WhatsApp Cloud API'}
            </div>
            <div className="flex rounded-lg border border-border bg-background p-1 shrink-0">
              <button
                type="button"
                onClick={() => setDeliveryMode('direct')}
                disabled={sending}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  deliveryMode === 'direct'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Direct WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('api')}
                disabled={sending}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  deliveryMode === 'api'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title={cloudConfigured ? 'Meta Cloud API configured' : 'Requires VITE_WHATSAPP_* env vars'}
              >
                Cloud API {cloudConfigured ? '' : '(Setup)'}
              </button>
            </div>
          </div>
        )}

        {/* Bill Smart Filter Pills */}
        {bill && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'unpaid_partial', label: 'Unpaid / Partial' },
                { key: 'all_billed', label: 'All Billed' },
                { key: 'paid', label: 'Paid Only' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleFilterChange(tab.key)}
                  disabled={sending}
                  className={`px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
                    recipientFilter === tab.key
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground border-border hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              Bill: <strong className="text-foreground">{bill.description || 'Bill'}</strong>
            </span>
          </div>
        )}

        {/* Recipient Selection */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-medium">
              Recipients ({selectedEntries.length} selected)
            </label>
            {membersWithPhone.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={handleSelectAll} disabled={sending}>
                {membersWithPhone.every((e) => selectedMemberIds.includes(e.id))
                  ? 'Deselect Visible'
                  : 'Select All Visible'}
              </Button>
            )}
          </div>

          {membersWithPhone.length === 0 ? (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-700 dark:text-amber-300">
              No members with phone numbers match this filter.
              {missingPhoneMembers.length > 0 && ' Add a phone number below to message them right away.'}
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto border border-border rounded-lg p-2 space-y-2">
              {membersWithPhone.map(({ member, id, summary }) => {
                const isSelected = selectedMemberIds.includes(id);
                const status = sendStatus[id];
                const errMsg = sendErrors[id];

                return (
                  <div
                    key={id}
                    onClick={() => !sending && handleMemberToggle(id)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-primary/10 border-primary'
                        : 'bg-accent/40 border-border hover:bg-accent/70'
                    } ${sending ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-primary border-primary' : 'border-border'
                          }`}
                        >
                          {isSelected && <CheckCircle size={11} className="text-primary-foreground" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm truncate">{getDisplayName(member)}</span>
                            {summary && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                  summary.paymentStatus === 'paid'
                                    ? 'bg-green-500/15 text-green-600'
                                    : summary.paymentStatus === 'partial'
                                    ? 'bg-amber-500/15 text-amber-600'
                                    : 'bg-red-500/15 text-red-600'
                                }`}
                              >
                                {summary.paymentStatus === 'paid'
                                  ? 'Paid'
                                  : `Due ৳${summary.remainingAmount.toFixed(0)}`}
                              </span>
                            )}
                            {status === 'sent' && (
                              <span className="text-xs text-green-600 flex items-center gap-1">
                                <CheckCircle size={13} /> Sent
                              </span>
                            )}
                            {status === 'opened' && (
                              <span className="text-xs text-green-600 flex items-center gap-1">
                                <CheckCircle size={13} /> Opened
                              </span>
                            )}
                            {status === 'error' && (
                              <span className="text-xs text-red-600 flex items-center gap-1">
                                <AlertCircle size={13} /> Failed
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                            <Phone size={12} />
                            <span>{member.mobileNumber}</span>
                            {errMsg && <span className="text-red-500 ml-2">- {errMsg}</span>}
                          </div>
                        </div>
                      </div>

                      {/* Quick Direct Actions per row */}
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleCopyForMember(member)}
                          disabled={sending}
                          title="Copy personalized message"
                          className="p-1.5 rounded-md border border-border bg-background hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDirectForMember(member)}
                          disabled={sending}
                          title={status === 'error' ? 'Fallback: Open in WhatsApp' : 'Open WhatsApp for this member'}
                          className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                            status === 'error'
                              ? 'bg-amber-500 text-white hover:bg-amber-600'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          <ExternalLink size={12} />
                          {status === 'error' ? 'wa.me Fallback' : 'Open'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Inline Missing Phone Number Quick-Save */}
          {missingPhoneMembers.length > 0 && (
            <div className="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-2">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <User size={13} />
                Members Missing Phone Number ({missingPhoneMembers.length}) — Add & Save Inline:
              </p>
              <div className="space-y-1.5">
                {missingPhoneMembers.map(({ member, id }) => (
                  <div key={id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <span className="text-xs font-medium min-w-[130px] truncate">
                      {getDisplayName(member)}
                      {member.isRentOnly && (
                        <span className="ml-1 text-[10px] text-primary">(Rent Only)</span>
                      )}
                    </span>
                    <div className="flex flex-1 gap-1.5">
                      <input
                        type="tel"
                        placeholder="017XXXXXXXX or +880..."
                        value={inlinePhones[id] || ''}
                        onChange={(e) =>
                          setInlinePhones((prev) => ({ ...prev, [id]: e.target.value }))
                        }
                        className="flex-1 px-2.5 py-1 text-xs rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={savingPhoneId === id}
                        onClick={() => handleSaveInlinePhone({ member, id })}
                        icon={<Save size={12} />}
                        className="px-2.5 py-1 text-xs"
                      >
                        {savingPhoneId === id ? 'Saving...' : 'Save'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Templates & Placeholder Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium flex items-center gap-1.5">
              <Sparkles size={14} className="text-primary" />
              Message Templates
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((tpl) => (
              <Button
                key={tpl.id}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMessage(tpl.build())}
                disabled={sending}
                className="text-xs"
              >
                {tpl.label}
              </Button>
            ))}
            {debtContext && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMessage(buildDebtReminderTemplate())}
                disabled={sending}
                className="text-xs"
              >
                Debt Reminder
              </Button>
            )}
          </div>
        </div>

        {/* Message Editor */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-sm font-medium">
              Message Template <span className="text-red-500">*</span>
            </label>
            <span className="text-xs text-muted-foreground">{message.length} chars</span>
          </div>
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your message using {placeholders}..."
            rows={5}
            className="w-full px-3 py-2 text-sm rounded-lg border border-input bg-background resize-y focus:outline-none focus:ring-2 focus:ring-ring font-mono"
            disabled={sending}
          />
          <div className="flex flex-wrap gap-1 mt-1.5">
            {placeholderChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => insertPlaceholder(chip)}
                disabled={sending}
                className="px-2 py-0.5 text-[11px] rounded bg-accent hover:bg-primary/15 text-foreground border border-border transition-colors"
                title={`Insert ${chip}`}
              >
                +{chip}
              </button>
            ))}
          </div>
        </div>

        {/* Live Per-Member Preview */}
        {previewEntry && (
          <div className="rounded-xl border border-border bg-accent/30 p-3 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                <Eye size={14} />
                Live Personalized Preview
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={previewEntry.id}
                  onChange={(e) => setPreviewMemberId(e.target.value)}
                  className="text-xs px-2 py-1 rounded border border-input bg-background"
                >
                  {(selectedEntries.length > 0 ? selectedEntries : filteredMembers).map((e) => (
                    <option key={e.id} value={e.id}>
                      {getDisplayName(e.member)}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopyForMember(previewEntry.member)}
                  icon={<Copy size={12} />}
                  className="px-2 py-1 text-xs"
                >
                  Copy
                </Button>
              </div>
            </div>
            <pre className="text-xs whitespace-pre-wrap font-sans bg-background p-3 rounded-lg border border-border max-h-40 overflow-y-auto text-foreground">
              {previewText || 'Preview will appear here...'}
            </pre>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-border">
          {deliveryMode === 'direct' ? (
            <Button
              type="button"
              onClick={handleOpenNextDirect}
              disabled={selectedEntries.length === 0 || !message.trim()}
              className="flex-1"
              icon={<ExternalLink size={18} />}
            >
              {selectedEntries.length <= 1
                ? 'Open in WhatsApp'
                : pendingDirectQueue.length > 0
                ? `Open Next in WhatsApp (${selectedEntries.length - pendingDirectQueue.length + 1}/${selectedEntries.length})`
                : `Re-open in WhatsApp (All ${selectedEntries.length} Opened)`}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleCloudApiSend}
              disabled={sending || selectedEntries.length === 0 || !message.trim()}
              className="flex-1"
              icon={<Send size={18} />}
            >
              {sending
                ? `Sending... (${Object.keys(sendStatus).length}/${selectedEntries.length})`
                : `Send via API to ${selectedEntries.length} Member(s)`}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={sending}
            icon={<X size={18} />}
          >
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default SendWhatsAppModal;
