// List component for displaying Rent and Bills
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Edit2,
  Trash2,
  DollarSign,
  Calendar,
  CheckCircle,
  AlertCircle,
  Clock,
  Wallet,
  Printer,
  MessageSquare,
  Copy,
  FileText,
  Files,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import RentBillForm from './RentBillForm';
import SendWhatsAppModal from '../WhatsApp/SendWhatsAppModal';
import Input from '../ui/Input';
import { useRentBills } from '../../context/RentBillsContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { getDisplayName } from '../../utils/displayName';
import { generateRentBillReceipt, generateBillSummaryPdf, generateAllMemberReceiptsPdf } from '../../utils/exportData';
import toast from 'react-hot-toast';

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

  // Filter, sort & pagination state (newest created first, 5 per page)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const role = getUserRole();
  const isManager = role === 'manager';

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

  // Filter and sort bills (latest first by default)
  const filteredBills = useMemo(() => {
    let filtered = [...rentBills];

    if (filterMemberId) {
      filtered = filtered.filter((bill) => bill.memberId === filterMemberId);
    }

    if (!isManager && currentUser) {
      filtered = filtered.filter((bill) => {
        if (bill.memberBreakdown) {
          return bill.memberBreakdown.some((m) => m.memberId === currentUser.uid);
        }
        return Boolean(bill.memberCategoryAmounts?.[currentUser.uid]);
      });
    }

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
      // Default: 'newest' created first
      return toMillis(b.createdAt) - toMillis(a.createdAt) || toMillis(b.dueDate) - toMillis(a.dueDate);
    });

    return filtered;
  }, [rentBills, filterMemberId, isManager, currentUser, searchQuery, statusFilter, sortBy]);

  // Reset to page 1 when filters/pageSize change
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

  const handleEdit = (bill) => {
    setSelectedBill(bill);
    setShowEditModal(true);
  };

  const handleDelete = async (bill) => {
    if (!window.confirm(`Are you sure you want to delete this bill?`)) return;

    try {
      await deleteRentBill(bill.id);
      toast.success('Bill deleted successfully');
    } catch (error) {
      toast.error(error.message || 'Failed to delete bill');
    }
  };

  const handleDuplicate = (bill) => {
    // Reset payments for duplicate
    const newMemberCategoryPayments = {};
    if (bill.memberCategoryAmounts) {
      Object.keys(bill.memberCategoryAmounts).forEach(memberId => {
        newMemberCategoryPayments[memberId] = {};
        Object.keys(bill.memberCategoryAmounts[memberId]).forEach(category => {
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
      memberCategoryPayments: newMemberCategoryPayments
    };
    setSelectedBill(duplicatedBill);
    setShowDuplicateModal(true);
  };

  // Combine household members and rent-only members
  const allMembers = useMemo(() => [
    ...members.map(m => ({ ...m, isRentOnly: false })),
    ...rentBillMembers.map(m => ({ ...m, isRentOnly: true }))
  ], [members, rentBillMembers]);

  const handleSendMessage = (bill = null, targetMemberId = null) => {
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
    setSelectedBill(bill);
    setShowPaymentModal(true);
    // Initialize payment amounts
    const initialAmounts = {};
    if (bill.memberCategoryAmounts) {
      allMembers.forEach(member => {
        initialAmounts[member.uid] = {};
        if (bill.categories) {
          bill.categories.forEach(category => {
            initialAmounts[member.uid][category] = '';
          });
        }
      });
    }
    setPaymentAmounts(initialAmounts);
    setPaymentNotes('');
  };

  const handlePaymentAmountChange = (memberId, category, amount) => {
    setPaymentAmounts(prev => ({
      ...prev,
      [memberId]: {
        ...prev[memberId],
        [category]: amount
      }
    }));
  };

  const calculateTotalPayment = () => {
    return Object.values(paymentAmounts).reduce((total, memberPayments) => {
      return total + Object.values(memberPayments).reduce((sum, amt) => {
        return sum + (parseFloat(amt) || 0);
      }, 0);
    }, 0);
  };

  const handlePrintReceipt = (member) => {
    if (!selectedBill) return;
    
    try {
      const memberAmounts = selectedBill.memberCategoryAmounts[member.uid] || {};
      
      // Combine existing payments with new payment amounts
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
    if (totalPayment > remaining) {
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

  const getStatusBadge = (status) => {
    switch (status) {
      case 'paid':
        return <Badge variant="success"><CheckCircle size={14} /> Paid</Badge>;
      case 'partial':
        return <Badge variant="warning"><Clock size={14} /> Partial</Badge>;
      case 'unpaid':
        return <Badge variant="danger"><AlertCircle size={14} /> Unpaid</Badge>;
      default:
        return <Badge variant="warning"><Clock size={14} /> Pending</Badge>;
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  return (
    <div className="space-y-4">
      {/* Search, Filter & Sort Toolbar */}
      <Card className="p-3 sm:p-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bills, categories, or members..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Status</option>
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="newest">Newest Created</option>
              <option value="due_desc">Latest Due Date</option>
              <option value="due_asc">Earliest Due Date</option>
              <option value="amount_desc">Highest Amount</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Bills List */}
      {filteredBills.length === 0 ? (
        <Card className="p-8 text-center">
          <div className="text-muted-foreground">
            <DollarSign size={48} className="mx-auto mb-4 opacity-50" />
            <p>No bills match your filters</p>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4">
          <AnimatePresence>
            {paginatedBills.map((bill, index) => (
              <motion.div
                key={bill.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card className={`p-4 ${isOverdue(bill.dueDate) && bill.status !== 'paid' ? 'border-red-500 border-2' : ''}`}>
                  <div className="flex flex-col sm:flex-row justify-between gap-4">
                    <div className="flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-semibold">
                            {bill.description || 'Bill'}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Created by: {bill.createdByName || 'Manager'}
                          </p>
                        </div>
                        {bill.status && getStatusBadge(bill.status)}
                      </div>

                      {/* Member Breakdown with per-member status */}
                      {bill.memberBreakdown && bill.memberBreakdown.length > 0 && (
                        <div className="space-y-1">
                          {bill.memberBreakdown
                            .filter(member => isManager || member.memberId === currentUser?.uid)
                            .map((member, idx) => {
                              const memberAmounts = bill.memberCategoryAmounts?.[member.memberId] || {};
                              const memberPaidMap = bill.memberCategoryPayments?.[member.memberId] || {};
                              const memberTotal = Object.values(memberAmounts).reduce((s, a) => s + (parseFloat(a) || 0), 0);
                              const memberPaid = Object.values(memberPaidMap).reduce((s, a) => s + (parseFloat(a) || 0), 0);
                              const isPaid = memberPaid >= memberTotal && memberTotal > 0;
                              const isUnpaid = memberPaid <= 0 && memberTotal > 0;
                              const isPartial = !isPaid && !isUnpaid && memberTotal > 0;
                              return (
                                <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-sm py-1">
                                  <span className="text-muted-foreground flex items-center gap-2 min-w-0">
                                    <span className="truncate">{member.memberName}</span>
                                    {isPaid ? (
                                      <span className="text-green-600 flex items-center gap-1 shrink-0"><CheckCircle size={14} /> Paid</span>
                                    ) : isUnpaid ? (
                                      <span className="text-red-600 flex items-center gap-1 shrink-0"><AlertCircle size={14} /> Unpaid</span>
                                    ) : (
                                      <span className="text-orange-600 flex items-center gap-1 shrink-0"><Clock size={14} /> Partial</span>
                                    )}
                                  </span>
                                  <span className="font-semibold flex flex-wrap items-center gap-2">
                                    {isPartial && (
                                      <span className="text-red-600 text-xs">(Paid: ৳{memberPaid.toFixed(2)})</span>
                                    )}
                                    ৳{memberTotal.toFixed(2)}
                                    {isManager && (
                                      <div className="flex items-center gap-1">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          className="px-2 py-0.5 text-xs"
                                          onClick={() => handleSendMessage(bill, member.memberId)}
                                          icon={<MessageSquare size={12} />}
                                          title={`Send WhatsApp reminder to ${member.memberName}`}
                                        />
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          className="px-2 py-0.5 text-xs"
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
                                          icon={<Printer size={12} />}
                                        >
                                          PDF
                                        </Button>
                                      </div>
                                    )}
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      )}

                      {/* Category Breakdown for non-managers */}
                      {!isManager && currentUser && bill.categories && bill.memberCategoryAmounts?.[currentUser.uid] && (
                        <div className="space-y-1 pt-2 border-t border-border">
                          <p className="text-xs font-medium text-muted-foreground mb-2">Breakdown:</p>
                          {bill.categories.map((category, idx) => {
                            const amount = bill.memberCategoryAmounts[currentUser.uid][category] || 0;
                            const paid = bill.memberCategoryPayments?.[currentUser.uid]?.[category] || 0;
                            const paidAmount = parseFloat(paid) || 0;
                            const dueAmount = parseFloat(amount) || 0;
                            
                            if (dueAmount <= 0) return null;
                            
                            return (
                              <div key={idx} className="flex items-center justify-between text-sm">
                                <span className="text-muted-foreground">{category}:</span>
                                <div className="flex items-center gap-2">
                                  {paidAmount > 0 && paidAmount < dueAmount && (
                                    <span className="text-xs text-orange-600">(Paid: ৳{paidAmount.toFixed(2)})</span>
                                  )}
                                  {paidAmount >= dueAmount && (
                                    <span className="text-xs text-green-600">(Paid)</span>
                                  )}
                                  <span className="font-semibold">৳{dueAmount.toFixed(2)}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-4 text-sm">
                        {(() => {
                          // Calculate member's total amount and paid amount
                          let memberTotal = 0;
                          let memberPaid = 0;
                          
                          if (!isManager && currentUser && bill.memberCategoryAmounts?.[currentUser.uid]) {
                            Object.entries(bill.memberCategoryAmounts[currentUser.uid]).forEach(([category, amount]) => {
                              memberTotal += parseFloat(amount) || 0;
                              memberPaid += parseFloat(bill.memberCategoryPayments?.[currentUser.uid]?.[category]) || 0;
                            });
                          }
                          
                          return (
                            <>
                              <div className="flex items-center gap-1">
                                <DollarSign size={16} className="text-muted-foreground" />
                                <span className="font-semibold">
                                  Total: ৳{isManager ? (bill.totalAmount || 0).toFixed(2) : memberTotal.toFixed(2)}
                                </span>
                              </div>
                              {(isManager ? bill.paidAmount : memberPaid) > 0 && (
                                <div className="flex items-center gap-1 text-green-600">
                                  <CheckCircle size={16} />
                                  <span>Paid: ৳{isManager ? bill.paidAmount.toFixed(2) : memberPaid.toFixed(2)}</span>
                                </div>
                              )}
                            </>
                          );
                        })()}
                        <div className="flex items-center gap-1">
                          <Calendar size={16} className="text-muted-foreground" />
                          <span className={isOverdue(bill.dueDate) && bill.status !== 'paid' ? 'text-red-600 font-semibold' : ''}>
                            Due: {formatDate(bill.dueDate)}
                            {isOverdue(bill.dueDate) && bill.status !== 'paid' && ' (Overdue!)'}
                          </span>
                        </div>
                      </div>

                      {bill.notes && (
                        <p className="text-xs text-muted-foreground italic">
                          Note: {bill.notes}
                        </p>
                      )}

                      {(() => {
                        let memberTotal = 0;
                        let memberPaid = 0;
                        
                        if (!isManager && currentUser && bill.memberCategoryAmounts?.[currentUser.uid]) {
                          Object.entries(bill.memberCategoryAmounts[currentUser.uid]).forEach(([category, amount]) => {
                            memberTotal += parseFloat(amount) || 0;
                            memberPaid += parseFloat(bill.memberCategoryPayments?.[currentUser.uid]?.[category]) || 0;
                          });
                        }
                        
                        const totalAmount = isManager ? (bill.totalAmount || 0) : memberTotal;
                        const paidAmount = isManager ? bill.paidAmount : memberPaid;
                        const remaining = totalAmount - paidAmount;
                        
                        return paidAmount > 0 && paidAmount < totalAmount ? (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Remaining: </span>
                            <span className="font-semibold text-red-600">
                              ৳{remaining.toFixed(2)}
                            </span>
                          </div>
                        ) : null;
                      })()}

                      {!isManager && currentUser && bill.memberCategoryAmounts?.[currentUser.uid] && (
                        <div className="pt-2">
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
                          >
                            My Receipt PDF
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Actions - Only show to managers */}
                    {isManager && (
                      <div className="flex flex-wrap sm:flex-col gap-2">
                        {bill.status !== 'paid' && (
                          <Button
                            size="sm"
                            onClick={() => handlePayment(bill)}
                            icon={<Wallet size={16} />}
                          >
                            Record Payment
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSendMessage(bill)}
                          icon={<MessageSquare size={16} />}
                          title="Send WhatsApp message to bill members"
                        >
                          Message
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            try {
                              generateBillSummaryPdf(bill, allMembers, household?.name);
                              toast.success('Bill summary PDF generated');
                            } catch (err) {
                              toast.error(err.message || 'Failed to generate summary PDF');
                            }
                          }}
                          icon={<FileText size={16} />}
                        >
                          Summary PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            try {
                              generateAllMemberReceiptsPdf(bill, allMembers, household?.name);
                              toast.success('All member receipts PDF generated');
                            } catch (err) {
                              toast.error(err.message || 'Failed to generate member receipts');
                            }
                          }}
                          icon={<Files size={16} />}
                          title="Download single PDF containing individual receipts for all members"
                        >
                          All Receipts
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDuplicate(bill)}
                          icon={<Copy size={16} />}
                        >
                          Copy
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleEdit(bill)}
                          icon={<Edit2 size={16} />}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleDelete(bill)}
                          icon={<Trash2 size={16} />}
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Pagination Bar */}
          <Card className="p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <span>
                  Showing {(safePage - 1) * pageSize + 1}-
                  {Math.min(safePage * pageSize, filteredBills.length)} of {filteredBills.length} bills
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 text-xs rounded border border-input bg-background text-foreground"
                >
                  <option value={5}>5 / page</option>
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                </select>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    icon={<ChevronLeft size={14} />}
                    className="px-2.5 py-1 text-xs"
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
                          className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                            p === safePage
                              ? 'bg-primary text-primary-foreground'
                              : 'border border-border hover:bg-accent'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    ))}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 text-xs"
                  >
                    Next
                    <ChevronRight size={14} />
                  </Button>
                </div>
              )}
            </div>
          </Card>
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
        size="lg"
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
        size="lg"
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

      {/* Payment Modal */}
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
          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="bg-accent rounded-lg p-4 space-y-2">
              <p className="text-sm text-muted-foreground">Bill Details</p>
              <div className="flex items-center justify-between">
                <span className="font-semibold">{selectedBill.description || 'Bill'}</span>
                <span className="text-primary font-bold">৳{(selectedBill.totalAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Already Paid:</span>
                <span className="text-green-600 font-semibold">৳{(selectedBill.paidAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Remaining:</span>
                <span className="text-red-600 font-semibold">
                  ৳{((selectedBill.totalAmount || 0) - (selectedBill.paidAmount || 0)).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment Table */}
            <div className="border border-border rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-accent">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold border-r border-border">Member</th>
                      {selectedBill.categories.map((category) => (
                        <th key={category} className="px-4 py-3 text-left text-sm font-semibold border-r border-border">
                          {category}
                        </th>
                      ))}
                      <th className="px-4 py-3 text-left text-sm font-semibold bg-primary/10">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allMembers.map((member, memberIdx) => (
                      <tr key={member.uid} className={`border-t border-border ${memberIdx % 2 === 0 ? 'bg-background' : 'bg-accent/30'}`}>
                        <td className="px-4 py-3 border-r border-border font-medium">
                          <div className="flex items-center gap-2">
                            {getDisplayName(member)}
                            {member.isRentOnly && (
                              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">Rent Only</span>
                            )}
                          </div>
                        </td>
                        {selectedBill.categories.map((category) => {
                          const dueAmount = selectedBill.memberCategoryAmounts?.[member.uid]?.[category] || 0;
                          const paidAmount = selectedBill.memberCategoryPayments?.[member.uid]?.[category] || 0;
                          const remaining = Math.max(0, parseFloat(dueAmount) - parseFloat(paidAmount));
                          return (
                            <td key={category} className="px-4 py-3 border-r border-border">
                              <div className="relative">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={remaining}
                                  value={paymentAmounts[member.uid]?.[category] || ''}
                                  onChange={(e) => handlePaymentAmountChange(member.uid, category, e.target.value)}
                                  className="w-full px-2 py-1 rounded border border-input bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                                  placeholder={`৳${remaining.toFixed(2)}`}
                                />
                              </div>
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 bg-primary/10 font-semibold">
                          <div className="flex items-center justify-between gap-1">
                            <span>৳{Object.values(paymentAmounts[member.uid] || {}).reduce((sum, amt) => sum + (parseFloat(amt) || 0), 0).toFixed(2)}</span>
                            <div className="flex items-center gap-1 ml-2">
                              {Object.values(selectedBill.memberCategoryAmounts?.[member.uid] || {}).some(amt => parseFloat(amt) > 0) && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleSendMessage(selectedBill, member.uid)}
                                    icon={<MessageSquare size={14} />}
                                    className="px-2 py-1"
                                    title={`Send WhatsApp message to ${getDisplayName(member)}`}
                                  />
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handlePrintReceipt(member)}
                                    icon={<Printer size={14} />}
                                  >
                                    Print
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-accent border-t-2 border-primary">
                    <tr>
                      <td className="px-4 py-3 font-bold border-r border-border">Total Payment</td>
                      {selectedBill.categories.map((category) => (
                        <td key={category} className="px-4 py-3 font-bold border-r border-border text-primary">
                          ৳{allMembers.reduce((sum, member) => sum + (parseFloat(paymentAmounts[member.uid]?.[category]) || 0), 0).toFixed(2)}
                        </td>
                      ))}
                      <td className="px-4 py-3 font-bold bg-primary/20 text-primary">
                        ৳{calculateTotalPayment().toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium leading-none">Payment Notes (Optional)</label>
              <textarea
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Add any notes about this payment..."
                className="w-full px-4 py-2 rounded-lg border border-input bg-background resize-none min-h-[80px] focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="submit"
                disabled={paymentLoading}
                className="flex-1"
                icon={<Wallet size={18} />}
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

