// Modern fintech Rent & Bills list with progressive disclosure, filter pills, and clean action hierarchy
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Edit2,
  Trash2,
  DollarSign,
  CheckCircle,
  Wallet,
  Printer,
  MessageSquare,
  Copy,
  FileText,
  Files,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  MoreHorizontal,
  X,
  Check,
} from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import RentBillForm from './RentBillForm';
import SendWhatsAppModal from '../WhatsApp/SendWhatsAppModal';
import { useRentBills } from '../../context/RentBillsContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { getDisplayName } from '../../utils/displayName';
import {
  generateRentBillReceipt,
  generateBillSummaryPdf,
  generateAllMemberReceiptsPdf,
} from '../../utils/exportData';
import toast from 'react-hot-toast';

const getInitial = (name) => (name || 'M').trim().charAt(0).toUpperCase();

const RentBillList = ({ filterMemberId = null }) => {
  const { currentUser } = useAuth();
  const { getUserRole, members, household } = useHousehold();
  const { rentBills, deleteRentBill, rentBillMembers, recordPayment } = useRentBills();
  const [selectedBill, setSelectedBill] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmounts, setPaymentAmounts] = useState({});
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [showSendMessageModal, setShowSendMessageModal] = useState(false);
  const [selectedMembersForMessage, setSelectedMembersForMessage] = useState([]);
  const [selectedBillForMessage, setSelectedBillForMessage] = useState(null);
  const [initialMessageMemberId, setInitialMessageMemberId] = useState(null);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);

  // Progressive disclosure & overflow menu state
  const [expandedBills, setExpandedBills] = useState({});
  const [openMenuBillId, setOpenMenuBillId] = useState(null);

  // Filter, sort & pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const role = getUserRole();
  const isManager = role === 'manager';

  // Close overflow menu on outside click or Escape
  useEffect(() => {
    if (!openMenuBillId) return undefined;
    const handlePointerDown = (e) => {
      if (!e.target.closest?.('[data-bill-menu]')) {
        setOpenMenuBillId(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuBillId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuBillId]);

  const toMillis = (val) => {
    if (!val) return 0;
    if (typeof val?.toMillis === 'function') return val.toMillis();
    if (typeof val?.seconds === 'number') return val.seconds * 1000;
    const ms = new Date(val).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  };

  const isOverdue = (dueDate) => {
    if (!dueDate) return false;
    const due = new Date(dueDate);
    const today = new Date();
    due.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    return !Number.isNaN(due.getTime()) && due < today;
  };

  // Base bills visible to this user (for accurate status pill counts)
  const scopedBills = useMemo(() => {
    let base = [...rentBills];
    if (filterMemberId) {
      base = base.filter((bill) => bill.memberId === filterMemberId);
    }
    if (!isManager && currentUser) {
      base = base.filter((bill) => {
        if (bill.memberBreakdown) {
          return bill.memberBreakdown.some((m) => m.memberId === currentUser.uid);
        }
        return Boolean(bill.memberCategoryAmounts?.[currentUser.uid]);
      });
    }
    return base;
  }, [rentBills, filterMemberId, isManager, currentUser]);

  const statusCounts = useMemo(() => {
    const counts = { all: scopedBills.length, unpaid: 0, partial: 0, paid: 0, overdue: 0 };
    scopedBills.forEach((bill) => {
      const s = bill.status || 'unpaid';
      if (s === 'paid') counts.paid += 1;
      else if (s === 'partial') counts.partial += 1;
      else counts.unpaid += 1;
      if (s !== 'paid' && isOverdue(bill.dueDate)) counts.overdue += 1;
    });
    return counts;
  }, [scopedBills]);

  const filteredBills = useMemo(() => {
    let filtered = [...scopedBills];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter((bill) => {
        const desc = (bill.description || '').toLowerCase();
        const notes = (bill.notes || '').toLowerCase();
        const cats = (bill.categories || []).join(' ').toLowerCase();
        const mbrNames = (bill.memberBreakdown || []).map((m) => m.memberName || '').join(' ').toLowerCase();
        return desc.includes(q) || notes.includes(q) || cats.includes(q) || mbrNames.includes(q);
      });
    }

    if (statusFilter !== 'all') {
      filtered = filtered.filter((bill) => {
        const effectiveStatus = bill.status || 'unpaid';
        if (statusFilter === 'overdue') {
          return effectiveStatus !== 'paid' && isOverdue(bill.dueDate);
        }
        return effectiveStatus === statusFilter;
      });
    }

    filtered.sort((a, b) => {
      if (sortBy === 'due_desc') {
        return toMillis(b.dueDate) - toMillis(a.dueDate) || toMillis(b.createdAt) - toMillis(a.createdAt);
      }
      if (sortBy === 'due_asc') {
        return toMillis(a.dueDate) - toMillis(b.dueDate);
      }
      if (sortBy === 'amount_desc') {
        return (parseFloat(b.totalAmount) || 0) - (parseFloat(a.totalAmount) || 0);
      }
      return toMillis(b.createdAt) - toMillis(a.createdAt) || toMillis(b.dueDate) - toMillis(a.dueDate);
    });

    return filtered;
  }, [scopedBills, searchQuery, statusFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredBills.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedBills = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredBills.slice(start, start + pageSize);
  }, [filteredBills, safePage, pageSize]);

  // First unpaid/partial bill on current page auto-expands by default unless manually toggled
  const firstActiveBillId = useMemo(() => {
    const found = paginatedBills.find((b) => (b.status || 'unpaid') !== 'paid');
    return found?.id || null;
  }, [paginatedBills]);

  const isBillExpanded = (billId) => {
    if (Object.prototype.hasOwnProperty.call(expandedBills, billId)) {
      return expandedBills[billId];
    }
    return billId === firstActiveBillId;
  };

  const toggleBillExpanded = (billId) => {
    setExpandedBills((prev) => ({
      ...prev,
      [billId]: !isBillExpanded(billId),
    }));
  };

  const handleEdit = (bill) => {
    setOpenMenuBillId(null);
    setSelectedBill(bill);
    setShowEditModal(true);
  };

  const handleDelete = async (bill) => {
    setOpenMenuBillId(null);
    if (!window.confirm('Are you sure you want to delete this bill?')) return;

    try {
      await deleteRentBill(bill.id);
      toast.success('Bill deleted successfully');
    } catch (error) {
      toast.error(error.message || 'Failed to delete bill');
    }
  };

  const handleDuplicate = (bill) => {
    setOpenMenuBillId(null);
    const newMemberCategoryPayments = {};
    if (bill.memberCategoryAmounts) {
      Object.keys(bill.memberCategoryAmounts).forEach((memberId) => {
        newMemberCategoryPayments[memberId] = {};
        Object.keys(bill.memberCategoryAmounts[memberId]).forEach((category) => {
          newMemberCategoryPayments[memberId][category] = 0;
        });
      });
    }

    const duplicatedBill = {
      ...bill,
      id: undefined,
      status: 'unpaid',
      paidAmount: 0,
      description: `${bill.description} (Copy)`,
      dueDate: new Date().toISOString().split('T')[0],
      memberCategoryPayments: newMemberCategoryPayments,
    };
    setSelectedBill(duplicatedBill);
    setShowDuplicateModal(true);
  };

  const allMembers = useMemo(
    () => [
      ...members.map((m) => ({ ...m, isRentOnly: false })),
      ...rentBillMembers.map((m) => ({ ...m, isRentOnly: true })),
    ],
    [members, rentBillMembers]
  );

  const handleSendMessage = (bill = null, targetMemberId = null) => {
    setOpenMenuBillId(null);
    setSelectedBillForMessage(bill);
    setInitialMessageMemberId(targetMemberId);

    if (bill) {
      const billMembers = allMembers.filter((member) => {
        const memberAmounts = bill.memberCategoryAmounts?.[member.uid];
        if (!memberAmounts) return false;
        const total = Object.values(memberAmounts).reduce((sum, amt) => sum + (parseFloat(amt) || 0), 0);
        return total > 0;
      });
      setSelectedMembersForMessage(billMembers);
    } else {
      setSelectedMembersForMessage([]);
    }

    setShowSendMessageModal(true);
  };

  const handlePayment = (bill) => {
    setOpenMenuBillId(null);
    setSelectedBill(bill);
    setShowPaymentModal(true);
    const initialAmounts = {};
    if (bill.memberCategoryAmounts) {
      allMembers.forEach((member) => {
        initialAmounts[member.uid] = {};
        if (bill.categories) {
          bill.categories.forEach((category) => {
            initialAmounts[member.uid][category] = '';
          });
        }
      });
    }
    setPaymentAmounts(initialAmounts);
    setPaymentNotes('');
  };

  const handlePaymentAmountChange = (memberId, category, amount) => {
    setPaymentAmounts((prev) => ({
      ...prev,
      [memberId]: {
        ...prev[memberId],
        [category]: amount,
      },
    }));
  };

  const handleFillRemainingForMember = (memberId) => {
    if (!selectedBill?.categories) return;
    setPaymentAmounts((prev) => {
      const nextMember = { ...(prev[memberId] || {}) };
      selectedBill.categories.forEach((category) => {
        const dueAmount = parseFloat(selectedBill.memberCategoryAmounts?.[memberId]?.[category]) || 0;
        const paidAmount = parseFloat(selectedBill.memberCategoryPayments?.[memberId]?.[category]) || 0;
        const remaining = Math.max(0, dueAmount - paidAmount);
        nextMember[category] = remaining > 0 ? remaining.toFixed(2) : '';
      });
      return { ...prev, [memberId]: nextMember };
    });
  };

  const calculateTotalPayment = () => {
    return Object.values(paymentAmounts).reduce((total, memberPayments) => {
      return (
        total +
        Object.values(memberPayments).reduce((sum, amt) => {
          return sum + (parseFloat(amt) || 0);
        }, 0)
      );
    }, 0);
  };

  const handlePrintReceipt = (member) => {
    if (!selectedBill) return;

    try {
      const memberAmounts = selectedBill.memberCategoryAmounts[member.uid] || {};
      const existingPayments = selectedBill.memberCategoryPayments?.[member.uid] || {};
      const newPayments = paymentAmounts[member.uid] || {};
      const combinedPayments = { ...existingPayments };

      Object.entries(newPayments).forEach(([category, amount]) => {
        const numericAmount = parseFloat(amount) || 0;
        if (numericAmount > 0) {
          combinedPayments[category] = (combinedPayments[category] || 0) + numericAmount;
        }
      });

      generateRentBillReceipt(
        {
          ...selectedBill,
          householdName: household?.name,
          paymentNotes: paymentNotes || selectedBill.paymentNotes,
        },
        member,
        memberAmounts,
        combinedPayments,
        `receipt-${(selectedBill.description || 'bill').replace(/\s+/g, '-')}-${getDisplayName(member).replace(/\s+/g, '-')}.pdf`
      );
      toast.success('Receipt PDF generated');
    } catch (error) {
      toast.error(error.message || 'Failed to generate receipt');
    }
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!selectedBill) return;

    const totalPayment = calculateTotalPayment();
    if (totalPayment <= 0) {
      toast.error('Please enter at least one payment amount');
      return;
    }

    const remaining = (selectedBill.totalAmount || 0) - (selectedBill.paidAmount || 0);
    if (totalPayment > remaining + 0.01) {
      toast.error(`Total payment cannot exceed remaining balance of ৳${remaining.toFixed(2)}`);
      return;
    }

    setPaymentLoading(true);
    try {
      await recordPayment(selectedBill.id, totalPayment, paymentNotes, paymentAmounts);
      toast.success('Payment recorded successfully');
      setShowPaymentModal(false);
      setPaymentAmounts({});
      setPaymentNotes('');
      setSelectedBill(null);
    } catch (error) {
      toast.error(error.message || 'Failed to record payment');
    } finally {
      setPaymentLoading(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getStatusMeta = (status, overdue) => {
    if (status === 'paid') {
      return {
        label: 'Paid',
        dot: 'bg-emerald-500',
        pill: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
      };
    }
    if (overdue) {
      return {
        label: 'Overdue',
        dot: 'bg-rose-500',
        pill: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
      };
    }
    if (status === 'partial') {
      return {
        label: 'Partial',
        dot: 'bg-amber-500',
        pill: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
      };
    }
    return {
      label: 'Unpaid',
      dot: 'bg-rose-500',
      pill: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
    };
  };

  const paymentModalMembers = useMemo(() => {
    if (!selectedBill) return [];
    const assigned = allMembers.filter((m) =>
      Object.values(selectedBill.memberCategoryAmounts?.[m.uid] || {}).some((a) => (parseFloat(a) || 0) > 0)
    );
    return assigned.length > 0 ? assigned : allMembers;
  }, [selectedBill, allMembers]);

  const filterPills = [
    { id: 'all', label: 'All', count: statusCounts.all },
    { id: 'unpaid', label: 'Unpaid', count: statusCounts.unpaid },
    { id: 'partial', label: 'Partial', count: statusCounts.partial },
    { id: 'paid', label: 'Paid', count: statusCounts.paid },
    { id: 'overdue', label: 'Overdue', count: statusCounts.overdue },
  ];

  return (
    <div className="space-y-4">
      {/* Modern Filter Pills + Search & Sort Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {filterPills.map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-foreground text-background shadow-sm'
                    : 'bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:border-border'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`tabular-nums text-[11px] ${
                    active ? 'opacity-80' : 'text-muted-foreground/80'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Sort Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-60">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              size={15}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bills or members"
              className="w-full h-9 sm:h-10 pl-9 pr-8 text-sm rounded-xl border border-border/70 bg-card focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort bills"
            className="h-9 sm:h-10 px-3 text-sm rounded-xl border border-border/70 bg-card focus:outline-none focus:ring-2 focus:ring-ring shrink-0"
          >
            <option value="newest">Newest</option>
            <option value="due_desc">Latest due</option>
            <option value="due_asc">Earliest due</option>
            <option value="amount_desc">Highest amount</option>
          </select>
        </div>
      </div>

      {/* Bills List */}
      {filteredBills.length === 0 ? (
        <div className="rounded-2xl border border-border/70 bg-card p-10 text-center">
          <DollarSign size={36} className="mx-auto mb-3 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground">No bills match your filters</p>
          {(searchQuery || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-2 text-xs font-medium text-primary hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          <AnimatePresence>
            {paginatedBills.map((bill, index) => {
              let displayTotal = parseFloat(bill.totalAmount) || 0;
              let displayPaid = parseFloat(bill.paidAmount) || 0;

              if (!isManager && currentUser && bill.memberCategoryAmounts?.[currentUser.uid]) {
                let mTotal = 0;
                let mPaid = 0;
                Object.entries(bill.memberCategoryAmounts[currentUser.uid]).forEach(([cat, amt]) => {
                  mTotal += parseFloat(amt) || 0;
                  mPaid += parseFloat(bill.memberCategoryPayments?.[currentUser.uid]?.[cat]) || 0;
                });
                displayTotal = mTotal;
                displayPaid = mPaid;
              }

              const displayRemaining = Math.max(0, displayTotal - displayPaid);
              const progressPct =
                displayTotal > 0 ? Math.min(100, Math.round((displayPaid / displayTotal) * 100)) : 0;
              const overdue = isOverdue(bill.dueDate) && bill.status !== 'paid';
              const statusMeta = getStatusMeta(bill.status || 'unpaid', overdue);

              // Active members for summary strip
              const billMembers = (bill.memberBreakdown || []).filter((member) => {
                if (!isManager) return member.memberId === currentUser?.uid;
                const amts = bill.memberCategoryAmounts?.[member.memberId] || {};
                return Object.values(amts).some((a) => (parseFloat(a) || 0) > 0);
              });

              const memberStats = billMembers.map((member) => {
                const memberAmounts = bill.memberCategoryAmounts?.[member.memberId] || {};
                const memberPaidMap = bill.memberCategoryPayments?.[member.memberId] || {};
                const memberTotal = Object.values(memberAmounts).reduce(
                  (s, a) => s + (parseFloat(a) || 0),
                  0
                );
                const memberPaid = Object.values(memberPaidMap).reduce(
                  (s, a) => s + (parseFloat(a) || 0),
                  0
                );
                const isPaid = memberPaid >= memberTotal - 0.01 && memberTotal > 0;
                const isPartial = memberPaid > 0 && !isPaid;
                return {
                  member,
                  memberAmounts,
                  memberPaidMap,
                  memberTotal,
                  memberPaid,
                  isPaid,
                  isPartial,
                };
              });

              const paidMembersCount = memberStats.filter((m) => m.isPaid).length;
              const expanded = isBillExpanded(bill.id);
              const menuOpen = openMenuBillId === bill.id;

              return (
                <motion.div
                  key={bill.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, delay: index * 0.03 }}
                >
                  <div
                    className={`rounded-2xl border bg-card shadow-sm transition-colors ${
                      overdue
                        ? 'border-rose-500/40 hover:border-rose-500/70'
                        : 'border-border/70 hover:border-border'
                    }`}
                  >
                    {/* Card Top Body */}
                    <div className="p-4 sm:p-5">
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dot}`}
                              aria-hidden="true"
                            />
                            <h3 className="text-base sm:text-lg font-semibold text-foreground leading-snug truncate">
                              {bill.description || 'Bill'}
                            </h3>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${statusMeta.pill}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>

                          <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span
                              className={
                                overdue ? 'text-rose-600 dark:text-rose-400 font-medium' : ''
                              }
                            >
                              Due {formatDate(bill.dueDate)}
                            </span>
                            {bill.categories && bill.categories.length > 0 && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-full">
                                  {bill.categories.join(' · ')}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>by {bill.createdByName || 'Manager'}</span>
                          </p>
                        </div>

                        {/* Right Tabular Amount Anchor */}
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-lg sm:text-xl font-semibold text-foreground leading-snug">
                            ৳{displayTotal.toFixed(2)}
                          </p>
                          {displayRemaining <= 0.01 && displayTotal > 0 ? (
                            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
                              Settled
                            </p>
                          ) : displayPaid > 0 ? (
                            <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-0.5">
                              ৳{displayRemaining.toFixed(2)} left
                            </p>
                          ) : (
                            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mt-0.5">
                              ৳{displayRemaining.toFixed(2)} due
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Sleek Progress Line */}
                      <div className="mt-3.5 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            progressPct >= 100
                              ? 'bg-emerald-500'
                              : progressPct > 0
                              ? 'bg-amber-500'
                              : 'bg-transparent'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {/* Manager Avatar Status Strip + Expand Toggle */}
                      {isManager && memberStats.length > 0 && (
                        <div className="mt-3.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex items-center -space-x-1.5">
                              {memberStats.slice(0, 6).map(({ member, isPaid, isPartial }) => (
                                <span
                                  key={member.memberId}
                                  title={`${member.memberName}: ${
                                    isPaid ? 'Paid' : isPartial ? 'Partial' : 'Unpaid'
                                  }`}
                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold ring-2 ring-card ${
                                    isPaid
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                      : isPartial
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                      : 'bg-muted text-muted-foreground'
                                  }`}
                                >
                                  {getInitial(member.memberName)}
                                </span>
                              ))}
                              {memberStats.length > 6 && (
                                <span className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-medium bg-muted text-muted-foreground ring-2 ring-card">
                                  +{memberStats.length - 6}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground tabular-nums truncate">
                              {paidMembersCount} of {memberStats.length} paid
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleBillExpanded(bill.id)}
                            aria-expanded={expanded}
                            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors py-1 px-2 rounded-lg hover:bg-muted/60 shrink-0"
                          >
                            <span>{expanded ? 'Hide details' : 'Details'}</span>
                            <ChevronDown
                              size={14}
                              className={`transition-transform duration-200 ${
                                expanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>
                      )}

                      {/* Collapsible Member Breakdown (Managers) */}
                      <AnimatePresence initial={false}>
                        {isManager && expanded && memberStats.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-3 pt-3 border-t border-border/60 divide-y divide-border/40">
                              {memberStats.map(
                                ({
                                  member,
                                  memberAmounts,
                                  memberPaidMap,
                                  memberTotal,
                                  memberPaid,
                                  isPaid,
                                  isPartial,
                                }) => (
                                  <div
                                    key={member.memberId}
                                    className="py-2 flex items-center justify-between gap-2 text-sm"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <span
                                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium shrink-0 ${
                                          isPaid
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                            : isPartial
                                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                            : 'bg-muted text-muted-foreground'
                                        }`}
                                      >
                                        {getInitial(member.memberName)}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="font-medium text-foreground truncate leading-tight">
                                          {member.memberName}
                                        </p>
                                        <p className="text-[11px] flex items-center gap-1.5 text-muted-foreground mt-0.5">
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              isPaid
                                                ? 'bg-emerald-500'
                                                : isPartial
                                                ? 'bg-amber-500'
                                                : 'bg-rose-500'
                                            }`}
                                          />
                                          <span>
                                            {isPaid ? 'Paid' : isPartial ? 'Partial' : 'Unpaid'}
                                          </span>
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      <div className="text-right tabular-nums mr-1">
                                        <p className="font-semibold text-foreground">
                                          ৳{memberTotal.toFixed(2)}
                                        </p>
                                        {isPartial && (
                                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 leading-tight">
                                            Paid ৳{memberPaid.toFixed(2)}
                                          </p>
                                        )}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => handleSendMessage(bill, member.memberId)}
                                        title={`WhatsApp reminder to ${member.memberName}`}
                                        aria-label={`Message ${member.memberName}`}
                                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                      >
                                        <MessageSquare size={15} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          try {
                                            const fullMember =
                                              allMembers.find((m) => m.uid === member.memberId) || {
                                                uid: member.memberId,
                                                name: member.memberName,
                                              };
                                            generateRentBillReceipt(
                                              { ...bill, householdName: household?.name },
                                              fullMember,
                                              memberAmounts,
                                              memberPaidMap,
                                              `statement-${(bill.description || 'bill').replace(/\s+/g, '-')}-${member.memberName.replace(/\s+/g, '-')}.pdf`
                                            );
                                            toast.success(`Receipt PDF generated for ${member.memberName}`);
                                          } catch (err) {
                                            toast.error(err.message || 'Failed to generate receipt PDF');
                                          }
                                        }}
                                        title={`Download receipt PDF for ${member.memberName}`}
                                        aria-label={`Receipt PDF for ${member.memberName}`}
                                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                      >
                                        <Printer size={15} />
                                      </button>
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Non-Manager Category Breakdown */}
                      {!isManager &&
                        currentUser &&
                        bill.categories &&
                        bill.memberCategoryAmounts?.[currentUser.uid] && (
                          <div className="mt-3 pt-3 border-t border-border/60 space-y-1.5">
                            {bill.categories.map((category, idx) => {
                              const amount = bill.memberCategoryAmounts[currentUser.uid][category] || 0;
                              const paid = bill.memberCategoryPayments?.[currentUser.uid]?.[category] || 0;
                              const paidAmount = parseFloat(paid) || 0;
                              const dueAmount = parseFloat(amount) || 0;
                              if (dueAmount <= 0) return null;

                              return (
                                <div key={idx} className="flex items-center justify-between text-sm">
                                  <span className="text-muted-foreground">{category}</span>
                                  <div className="flex items-center gap-2 tabular-nums">
                                    {paidAmount > 0 && paidAmount < dueAmount && (
                                      <span className="text-xs text-amber-600 dark:text-amber-400">
                                        Paid ৳{paidAmount.toFixed(2)}
                                      </span>
                                    )}
                                    {paidAmount >= dueAmount && (
                                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                                        Paid
                                      </span>
                                    )}
                                    <span className="font-medium">৳{dueAmount.toFixed(2)}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {/* Quiet Notes */}
                      {bill.notes && (
                        <p className="text-xs text-muted-foreground mt-3 pl-2.5 border-l-2 border-border">
                          {bill.notes}
                        </p>
                      )}
                    </div>

                    {/* Clean Card Action Footer */}
                    {(isManager ||
                      (!isManager && currentUser && bill.memberCategoryAmounts?.[currentUser.uid])) && (
                      <div className="px-4 py-2.5 sm:px-5 bg-muted/20 border-t border-border/60 flex items-center justify-between gap-2 rounded-b-2xl">
                        {/* Left Primary Action */}
                        <div className="flex items-center gap-2">
                          {isManager &&
                            (bill.status !== 'paid' ? (
                              <Button
                                size="sm"
                                onClick={() => handlePayment(bill)}
                                icon={<Wallet size={14} />}
                                className="rounded-xl"
                              >
                                Record Payment
                              </Button>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                <CheckCircle size={14} />
                                All payments recorded
                              </span>
                            ))}

                          {!isManager && currentUser && bill.memberCategoryAmounts?.[currentUser.uid] && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                try {
                                  const memberAmounts = bill.memberCategoryAmounts[currentUser.uid] || {};
                                  const memberPaidMap = bill.memberCategoryPayments?.[currentUser.uid] || {};
                                  const selfMember =
                                    allMembers.find((m) => m.uid === currentUser.uid) || {
                                      uid: currentUser.uid,
                                      name: getDisplayName(currentUser),
                                      email: currentUser.email,
                                    };
                                  generateRentBillReceipt(
                                    { ...bill, householdName: household?.name },
                                    selfMember,
                                    memberAmounts,
                                    memberPaidMap,
                                    `receipt-${(bill.description || 'bill').replace(/\s+/g, '-')}-${getDisplayName(selfMember).replace(/\s+/g, '-')}.pdf`
                                  );
                                  toast.success('My receipt PDF generated');
                                } catch (err) {
                                  toast.error(err.message || 'Failed to generate receipt PDF');
                                }
                              }}
                              icon={<Printer size={14} />}
                              className="rounded-xl"
                            >
                              Download Receipt
                            </Button>
                          )}
                        </div>

                        {/* Right Quick Actions + Overflow Menu (Managers) */}
                        {isManager && (
                          <div className="flex items-center gap-1 sm:gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSendMessage(bill)}
                              title="Send WhatsApp reminder"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border border-border/70 bg-card hover:bg-muted text-foreground transition-colors"
                            >
                              <MessageSquare size={14} />
                              <span className="hidden xs:inline">WhatsApp</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  generateBillSummaryPdf(bill, allMembers, household?.name);
                                  toast.success('Bill summary PDF generated');
                                } catch (err) {
                                  toast.error(err.message || 'Failed to generate summary PDF');
                                }
                              }}
                              title="Download Bill Summary PDF"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border border-border/70 bg-card hover:bg-muted text-foreground transition-colors"
                            >
                              <FileText size={14} />
                              <span className="hidden sm:inline">Summary PDF</span>
                              <span className="sm:hidden">PDF</span>
                            </button>

                            {/* Overflow Menu (•••) */}
                            <div className="relative" data-bill-menu>
                              <button
                                type="button"
                                onClick={() => setOpenMenuBillId(menuOpen ? null : bill.id)}
                                aria-label="More bill actions"
                                aria-expanded={menuOpen}
                                className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              >
                                <MoreHorizontal size={16} />
                              </button>

                              <AnimatePresence>
                                {menuOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 4, scale: 0.96 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                                    transition={{ duration: 0.12 }}
                                    className="absolute right-0 bottom-full mb-1.5 w-48 rounded-xl bg-card border border-border shadow-xl py-1 z-30 origin-bottom-right"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuBillId(null);
                                        try {
                                          generateAllMemberReceiptsPdf(bill, allMembers, household?.name);
                                          toast.success('All member receipts PDF generated');
                                        } catch (err) {
                                          toast.error(err.message || 'Failed to generate member receipts');
                                        }
                                      }}
                                      className="w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                    >
                                      <Files size={14} className="text-muted-foreground" />
                                      <span>All Member Receipts</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDuplicate(bill)}
                                      className="w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                    >
                                      <Copy size={14} className="text-muted-foreground" />
                                      <span>Duplicate Bill</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleEdit(bill)}
                                      className="w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-muted transition-colors"
                                    >
                                      <Edit2 size={14} className="text-muted-foreground" />
                                      <span>Edit Bill</span>
                                    </button>
                                    <div className="my-1 border-t border-border/60" />
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(bill)}
                                      className="w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 text-destructive hover:bg-destructive/10 transition-colors"
                                    >
                                      <Trash2 size={14} />
                                      <span>Delete Bill</span>
                                    </button>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Clean Pagination Bar */}
          <div className="rounded-2xl border border-border/70 bg-card px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredBills.length)} of {filteredBills.length} bills
              </span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                aria-label="Bills per page"
                className="px-2 py-1 text-xs rounded-lg border border-border/70 bg-background text-foreground"
              >
                <option value={5}>5 / page</option>
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
              </select>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  size="xs"
                  variant="outline"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  icon={<ChevronLeft size={14} />}
                  className="rounded-lg"
                >
                  Prev
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                  .map((p, idx, arr) => (
                    <React.Fragment key={p}>
                      {idx > 0 && arr[idx - 1] !== p - 1 && (
                        <span className="px-1 text-xs text-muted-foreground">...</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setCurrentPage(p)}
                        className={`min-w-[30px] h-[30px] px-2 text-xs rounded-lg font-medium tabular-nums transition-colors ${
                          p === safePage
                            ? 'bg-foreground text-background'
                            : 'hover:bg-muted text-muted-foreground'
                        }`}
                      >
                        {p}
                      </button>
                    </React.Fragment>
                  ))}
                <Button
                  size="xs"
                  variant="outline"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg"
                >
                  Next
                  <ChevronRight size={14} />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setSelectedBill(null);
        }}
        title="Edit Bill"
        size="xl"
      >
        <RentBillForm
          bill={selectedBill}
          onSuccess={() => {
            setShowEditModal(false);
            setSelectedBill(null);
          }}
          onCancel={() => {
            setShowEditModal(false);
            setSelectedBill(null);
          }}
        />
      </Modal>

      {/* Duplicate Modal */}
      <Modal
        isOpen={showDuplicateModal}
        onClose={() => {
          setShowDuplicateModal(false);
          setSelectedBill(null);
        }}
        title="Copy Bill"
        size="xl"
      >
        <RentBillForm
          bill={selectedBill}
          onSuccess={() => {
            setShowDuplicateModal(false);
            setSelectedBill(null);
          }}
          onCancel={() => {
            setShowDuplicateModal(false);
            setSelectedBill(null);
          }}
        />
      </Modal>

      {/* Modernized Record Payment Modal */}
      <Modal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setSelectedBill(null);
          setPaymentAmounts({});
          setPaymentNotes('');
        }}
        title="Record Payment"
        size="xl"
      >
        {selectedBill && selectedBill.categories && (
          <form onSubmit={handleSubmitPayment} className="space-y-5">
            {/* Summary Strip */}
            <div className="rounded-2xl bg-muted/40 border border-border/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm sm:text-base truncate">
                  {selectedBill.description || 'Bill'}
                </span>
                <span className="text-xs text-muted-foreground shrink-0">
                  Due {formatDate(selectedBill.dueDate)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2.5 border-t border-border/60 text-xs sm:text-sm tabular-nums">
                <div>
                  <p className="text-muted-foreground text-xs">Total</p>
                  <p className="font-semibold mt-0.5">৳{(selectedBill.totalAmount || 0).toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Already paid</p>
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    ৳{(selectedBill.paidAmount || 0).toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Remaining</p>
                  <p className="font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                    ৳{Math.max(0, (selectedBill.totalAmount || 0) - (selectedBill.paidAmount || 0)).toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Paying now</p>
                  <p className="font-semibold text-primary mt-0.5">
                    ৳{calculateTotalPayment().toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            {/* Mobile Per-Member Cards */}
            <div className="md:hidden space-y-3">
              {paymentModalMembers.map((member) => {
                const memberPayTotal = Object.values(paymentAmounts[member.uid] || {}).reduce(
                  (sum, amt) => sum + (parseFloat(amt) || 0),
                  0
                );
                const memberTotalDue = selectedBill.categories.reduce(
                  (sum, cat) => sum + (parseFloat(selectedBill.memberCategoryAmounts?.[member.uid]?.[cat]) || 0),
                  0
                );
                const memberAlreadyPaid = selectedBill.categories.reduce(
                  (sum, cat) => sum + (parseFloat(selectedBill.memberCategoryPayments?.[member.uid]?.[cat]) || 0),
                  0
                );
                const memberRemaining = Math.max(0, memberTotalDue - memberAlreadyPaid);

                return (
                  <div
                    key={member.uid}
                    className="rounded-2xl border border-border/70 bg-card p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate flex items-center gap-1.5">
                          {getDisplayName(member)}
                          {member.isRentOnly && (
                            <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">
                              Rent only
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          Remaining ৳{memberRemaining.toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {memberRemaining > 0 && (
                          <button
                            type="button"
                            onClick={() => handleFillRemainingForMember(member.uid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-muted hover:bg-accent text-foreground transition-colors"
                          >
                            <Check size={12} />
                            Pay full
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSendMessage(selectedBill, member.uid)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                          title="Send WhatsApp reminder"
                        >
                          <MessageSquare size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintReceipt(member)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                          title="Print Receipt PDF"
                        >
                          <Printer size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {selectedBill.categories.map((category) => {
                        const dueAmount = parseFloat(selectedBill.memberCategoryAmounts?.[member.uid]?.[category]) || 0;
                        const paidAmount = parseFloat(selectedBill.memberCategoryPayments?.[member.uid]?.[category]) || 0;
                        const remaining = Math.max(0, dueAmount - paidAmount);
                        return (
                          <div key={category} className="space-y-1">
                            <label className="text-[11px] font-medium text-muted-foreground flex justify-between">
                              <span className="truncate">{category}</span>
                              <span className="tabular-nums">৳{remaining.toFixed(0)}</span>
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={remaining}
                              value={paymentAmounts[member.uid]?.[category] || ''}
                              onChange={(e) => handlePaymentAmountChange(member.uid, category, e.target.value)}
                              className="w-full h-9 px-2.5 text-sm rounded-lg border border-border/70 bg-muted/25 focus:bg-background tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                              placeholder="0.00"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-border/50 text-xs">
                      <span className="text-muted-foreground">Member payment</span>
                      <span className="font-semibold text-primary tabular-nums">
                        ৳{memberPayTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Airy Table (No Vertical Cell Borders) */}
            <div className="hidden md:block rounded-2xl border border-border/70 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium whitespace-nowrap">Member</th>
                      {selectedBill.categories.map((category) => (
                        <th key={category} className="px-3 py-3 text-left font-medium whitespace-nowrap">
                          {category}
                        </th>
                      ))}
                      <th className="px-4 py-3 text-right font-medium whitespace-nowrap">
                        Total & actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {paymentModalMembers.map((member) => {
                      const memberRowTotal = Object.values(paymentAmounts[member.uid] || {}).reduce(
                        (sum, amt) => sum + (parseFloat(amt) || 0),
                        0
                      );
                      return (
                        <tr key={member.uid} className="hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-3 font-medium whitespace-nowrap">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate max-w-[140px]">{getDisplayName(member)}</span>
                              <button
                                type="button"
                                onClick={() => handleFillRemainingForMember(member.uid)}
                                title="Fill remaining due for this member"
                                className="px-2 py-0.5 text-[11px] rounded-md bg-muted hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                              >
                                Pay full
                              </button>
                            </div>
                          </td>
                          {selectedBill.categories.map((category) => {
                            const dueAmount = selectedBill.memberCategoryAmounts?.[member.uid]?.[category] || 0;
                            const paidAmount = selectedBill.memberCategoryPayments?.[member.uid]?.[category] || 0;
                            const remaining = Math.max(0, parseFloat(dueAmount) - parseFloat(paidAmount));
                            return (
                              <td key={category} className="px-2.5 py-2.5 min-w-[105px]">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={remaining}
                                  value={paymentAmounts[member.uid]?.[category] || ''}
                                  onChange={(e) =>
                                    handlePaymentAmountChange(member.uid, category, e.target.value)
                                  }
                                  className="w-full h-9 px-2.5 text-sm rounded-lg border border-border/70 bg-muted/25 focus:bg-background tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                                  placeholder={`৳${remaining.toFixed(2)}`}
                                />
                              </td>
                            );
                          })}
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <span className="font-semibold tabular-nums">
                                ৳{memberRowTotal.toFixed(2)}
                              </span>
                              {Object.values(selectedBill.memberCategoryAmounts?.[member.uid] || {}).some(
                                (amt) => parseFloat(amt) > 0
                              ) && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSendMessage(selectedBill, member.uid)}
                                    title={`Send WhatsApp message to ${getDisplayName(member)}`}
                                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    <MessageSquare size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handlePrintReceipt(member)}
                                    title="Print receipt PDF"
                                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    <Printer size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-muted/40 border-t border-border">
                    <tr>
                      <td className="px-4 py-3 font-semibold">Total payment</td>
                      {selectedBill.categories.map((category) => (
                        <td
                          key={category}
                          className="px-3 py-3 font-semibold text-primary tabular-nums"
                        >
                          ৳
                          {paymentModalMembers
                            .reduce(
                              (sum, member) =>
                                sum + (parseFloat(paymentAmounts[member.uid]?.[category]) || 0),
                              0
                            )
                            .toFixed(2)}
                        </td>
                      ))}
                      <td className="px-4 py-3 font-semibold text-right text-primary tabular-nums">
                        ৳{calculateTotalPayment().toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium leading-none">Payment notes (optional)</label>
              <textarea
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Add any notes about this payment"
                className="w-full px-3.5 py-2 rounded-xl border border-border/70 bg-background resize-none min-h-[72px] text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <Button
                type="submit"
                disabled={paymentLoading}
                className="flex-1 rounded-xl"
                icon={<Wallet size={16} />}
              >
                {paymentLoading ? 'Recording...' : 'Record Payment'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowPaymentModal(false);
                  setSelectedBill(null);
                  setPaymentAmounts({});
                  setPaymentNotes('');
                }}
                disabled={paymentLoading}
                className="rounded-xl"
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Send WhatsApp Message Modal */}
      <SendWhatsAppModal
        isOpen={showSendMessageModal}
        onClose={() => {
          setShowSendMessageModal(false);
          setSelectedMembersForMessage([]);
          setSelectedBillForMessage(null);
          setInitialMessageMemberId(null);
        }}
        members={allMembers}
        selectedMembers={selectedMembersForMessage}
        initialMemberId={initialMessageMemberId}
        bill={selectedBillForMessage}
      />
    </div>
  );
};

export default RentBillList;
