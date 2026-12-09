// Paginated debt ledger component with direction tabs, details, and settlement actions
import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { doc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { offlineDeleteDoc } from '../../utils/offlineFirestore';
import {
  ArrowRight,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  Calendar,
  Zap,
  User,
  Edit,
  Trash2,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Card, { CardHeader, CardTitle, CardContent } from '../ui/Card';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import DebtPaymentForm from './DebtPaymentForm';
import DebtDetails from './DebtDetails';
import DebtForm from './DebtForm';
import { getDisplayName } from '../../utils/displayName';
import { getDebtAmounts } from '../../utils/calculations';
import { parseAnyDate, formatPdfDate } from '../../utils/pdf/pdfTheme';
import { useAuth } from '../../context/AuthContext';
import { useHousehold } from '../../context/HouseholdContext';
import toast from 'react-hot-toast';

const DebtList = ({ debts = [], onSendWhatsApp }) => {
  const { currentUser } = useAuth();
  const { members, getUserRole, household, expenses } = useHousehold();
  const [selectedDebt, setSelectedDebt] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [directionFilter, setDirectionFilter] = useState('all'); // 'all' | 'my-debts' | 'owed-to-me'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  const role = getUserRole();
  const isManager = role === 'manager';

  const memberLookup = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.uid] = m;
    });
    return map;
  }, [members]);

  const filteredDebts = useMemo(() => {
    return (Array.isArray(debts) ? debts : []).filter((debt) => {
      if (directionFilter === 'my-debts') {
        return debt.debtor === currentUser?.uid;
      }
      if (directionFilter === 'owed-to-me') {
        return debt.creditor === currentUser?.uid;
      }
      if (isManager) return true;
      return debt.debtor === currentUser?.uid || debt.creditor === currentUser?.uid;
    });
  }, [debts, directionFilter, isManager, currentUser]);

  useEffect(() => {
    setCurrentPage(1);
  }, [directionFilter, pageSize, debts.length]);

  const totalPages = Math.max(1, Math.ceil(filteredDebts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedDebts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDebts.slice(start, start + pageSize);
  }, [filteredDebts, safePage, pageSize]);

  const getStatusBadge = (debt, remaining) => {
    if (debt.status === 'rejected') {
      return (
        <Badge variant="danger">
          <XCircle size={12} /> Rejected
        </Badge>
      );
    }
    if (debt.status === 'pending') {
      return (
        <Badge variant="warning">
          <Clock size={12} /> Pending
        </Badge>
      );
    }
    if (debt.status === 'paid' || remaining <= 0.01) {
      return (
        <Badge variant="success">
          <CheckCircle size={12} /> Paid
        </Badge>
      );
    }
    return (
      <Badge variant="info">
        <Clock size={12} /> Active
      </Badge>
    );
  };

  const handleDeleteClick = async (debt) => {
    const canDelete =
      isManager || (debt.createdBy === currentUser?.uid && debt.status === 'pending');
    if (!canDelete) {
      toast.error('Only managers can delete approved debt records');
      return;
    }

    if (
      !window.confirm(
        'Are you sure you want to delete this debt record? This action cannot be undone.'
      )
    ) {
      return;
    }

    try {
      await offlineDeleteDoc(doc(db, 'households', household.id, 'debts', debt.id));
      toast.success('Debt deleted successfully');
    } catch {
      toast.error('Failed to delete debt');
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <CardTitle>Debt Ledger ({filteredDebts.length})</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <Button
                size="sm"
                variant={directionFilter === 'all' ? 'primary' : 'outline'}
                onClick={() => setDirectionFilter('all')}
              >
                {isManager ? 'All Debts' : 'My Debts'}
              </Button>
              <Button
                size="sm"
                variant={directionFilter === 'my-debts' ? 'primary' : 'outline'}
                onClick={() => setDirectionFilter('my-debts')}
              >
                I Owe
              </Button>
              <Button
                size="sm"
                variant={directionFilter === 'owed-to-me' ? 'primary' : 'outline'}
                onClick={() => setDirectionFilter('owed-to-me')}
              >
                Owed to Me
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {filteredDebts.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle className="mx-auto mb-3 text-green-500" size={44} />
              <p className="text-muted-foreground">
                {directionFilter === 'my-debts'
                  ? "You don't have any debts in this view!"
                  : directionFilter === 'owed-to-me'
                  ? 'No one owes you money in this view!'
                  : 'No debt records match your filters'}
              </p>
            </div>
          ) : (
            <>
              {paginatedDebts.map((debt, index) => {
                const debtor = memberLookup[debt.debtor];
                const creditor = memberLookup[debt.creditor];
                const { original, paid, remaining: actualRemaining, percentPaid } = getDebtAmounts(debt);

                const isMyDebt = debt.debtor === currentUser?.uid;
                const isCreditor = debt.creditor === currentUser?.uid;
                const canRecordPayment =
                  actualRemaining > 0.01 &&
                  debt.status === 'approved' &&
                  (isMyDebt || isCreditor || isManager);
                const canEdit =
                  debt.type !== 'auto' &&
                  (isManager || (debt.createdBy === currentUser?.uid && debt.status === 'pending'));
                const canDelete =
                  isManager || (debt.createdBy === currentUser?.uid && debt.status === 'pending');

                return (
                  <motion.div
                    key={debt.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.03 }}
                    className="border border-border rounded-lg p-4 space-y-3 cursor-pointer hover:bg-accent/40 transition-colors"
                    onClick={() => {
                      setSelectedDebt(debt);
                      setShowDetailsModal(true);
                    }}
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-medium ${
                            isMyDebt ? 'text-red-600 dark:text-red-400' : ''
                          }`}
                        >
                          {getDisplayName(debtor)}
                        </span>
                        <ArrowRight className="text-muted-foreground" size={16} />
                        <span
                          className={`font-medium ${
                            isCreditor ? 'text-green-600 dark:text-green-400' : ''
                          }`}
                        >
                          {getDisplayName(creditor)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {debt.type === 'auto' ? (
                          <Badge variant="secondary" className="flex items-center gap-1">
                            <Zap size={12} /> Auto
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="flex items-center gap-1">
                            <User size={12} /> Manual
                          </Badge>
                        )}
                        {getStatusBadge(debt, actualRemaining)}
                      </div>
                    </div>

                    {/* Reason & Date */}
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {debt.reason ||
                          (debt.type === 'auto' ? 'Shared household expenses' : 'Personal IOU')}
                      </p>
                      {debt.notes && (
                        <p className="text-xs text-muted-foreground">{debt.notes}</p>
                      )}
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar size={12} />
                          {formatPdfDate(parseAnyDate(debt.date || debt.createdAt))}
                        </span>
                        {paid > 0.01 && (
                          <span className="text-green-600 dark:text-green-400">
                            Paid: ৳{paid.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Amount & Progress */}
                    <div className="bg-accent rounded-lg p-3 space-y-2">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-muted-foreground">Original Amount:</span>
                        <span className="font-semibold text-primary">৳{original.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Remaining:</span>
                        <span
                          className={`font-bold text-lg ${
                            actualRemaining > 0.01
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-green-600 dark:text-green-400'
                          }`}
                        >
                          ৳{actualRemaining.toFixed(2)}
                        </span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-1.5">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            percentPaid >= 100
                              ? 'bg-green-600'
                              : 'bg-gradient-to-r from-amber-500 to-primary'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, percentPaid))}%` }}
                        />
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div
                      className="flex gap-2 flex-wrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canRecordPayment && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedDebt(debt);
                            setShowPaymentModal(true);
                          }}
                          icon={<DollarSign size={15} />}
                          className="flex-1 min-w-[130px]"
                        >
                          Record Payment
                        </Button>
                      )}
                      {onSendWhatsApp &&
                        actualRemaining > 0.01 &&
                        debt.status === 'approved' &&
                        debtor?.mobileNumber && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onSendWhatsApp(debtor, debt)}
                            icon={<MessageSquare size={15} />}
                          >
                            WhatsApp
                          </Button>
                        )}
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedDebt(debt);
                            setShowEditModal(true);
                          }}
                          icon={<Edit size={15} />}
                        >
                          Edit
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteClick(debt)}
                          icon={<Trash2 size={15} />}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {/* Pagination Controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-border">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Showing {(safePage - 1) * pageSize + 1}-
                    {Math.min(safePage * pageSize, filteredDebts.length)} of {filteredDebts.length}
                  </span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="px-2 py-1 rounded border border-input bg-background text-foreground"
                  >
                    <option value={8}>8 / page</option>
                    <option value={16}>16 / page</option>
                    <option value={30}>30 / page</option>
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
                    <span className="text-xs px-2 text-muted-foreground">
                      Page {safePage} of {totalPages}
                    </span>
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
            </>
          )}
        </CardContent>
      </Card>

      {/* Payment Modal */}
      <Modal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setSelectedDebt(null);
        }}
        title="Record Debt Payment"
        size="md"
      >
        {selectedDebt && (
          <DebtPaymentForm
            debt={selectedDebt}
            onSuccess={() => {
              setShowPaymentModal(false);
              setSelectedDebt(null);
            }}
            onCancel={() => {
              setShowPaymentModal(false);
              setSelectedDebt(null);
            }}
          />
        )}
      </Modal>

      {/* Edit Debt Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setSelectedDebt(null);
        }}
        title="Edit Debt"
        size="lg"
      >
        {selectedDebt && (
          <DebtForm
            debt={selectedDebt}
            onSuccess={() => {
              setShowEditModal(false);
              setSelectedDebt(null);
            }}
            onCancel={() => {
              setShowEditModal(false);
              setSelectedDebt(null);
            }}
          />
        )}
      </Modal>

      {/* Debt Details Modal */}
      <DebtDetails
        debt={selectedDebt}
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setSelectedDebt(null);
        }}
        expenses={expenses || []}
      />
    </>
  );
};

export default DebtList;
