// Component to show detailed debt information, calculation breakdown, and payment history (with manager undo)
import React, { useState } from 'react';
import { doc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { offlineUpdateDoc } from '../../utils/offlineFirestore';
import {
  Calendar,
  User,
  FileText,
  Receipt,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { getDisplayName } from '../../utils/displayName';
import { getDebtAmounts, round2, roundUpSharedAmount } from '../../utils/calculations';
import { parseAnyDate, formatPdfDate } from '../../utils/pdf/pdfTheme';
import Modal from '../ui/Modal';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useActivity } from '../../context/ActivityContext';
import toast from 'react-hot-toast';

const DebtDetails = ({ debt, isOpen, onClose, expenses = [] }) => {
  const { currentUser } = useAuth();
  const { household, members, getUserRole, recalculateDebts } = useHousehold();
  const { logActivity } = useActivity();
  const [undoingIdx, setUndoingIdx] = useState(null);

  if (!debt) return null;

  const isManager = getUserRole() === 'manager';

  const memberLookup = {};
  members.forEach((member) => {
    memberLookup[member.uid] = member;
  });

  const debtor = memberLookup[debt.debtor];
  const creditor = memberLookup[debt.creditor];
  const isMyDebt = debt.debtor === currentUser?.uid;

  const { original, paid, remaining: actualRemaining, percentPaid } = getDebtAmounts(debt);
  const existingPayments = Array.isArray(debt.payments) ? debt.payments : [];

  // Calculate breakdown for auto debts from contributing approved expenses
  const getAutoBreakdown = () => {
    if (debt.type !== 'auto') return null;

    const expenseDetails = [];
    let netTotal = 0;

    expenses.forEach((expense) => {
      if (expense.status !== 'approved') return;
      const sharedAmong = expense.sharedAmong || [];
      if (!sharedAmong.includes(debt.debtor) || !sharedAmong.includes(debt.creditor)) return;

      const items = expense.items || [
        { name: expense.item, amount: expense.amount, buyer: expense.buyer },
      ];
      items.forEach((item) => {
        if (item.buyer !== debt.creditor && item.buyer !== debt.debtor) return;
        const shareCalc = roundUpSharedAmount(parseFloat(item.amount) || 0, sharedAmong.length);
        const signedShare = item.buyer === debt.creditor ? shareCalc.rounded : -shareCalc.rounded;
        netTotal = round2(netTotal + signedShare);
        expenseDetails.push({
          expense,
          item,
          shareCalc,
          direction: item.buyer === debt.creditor ? 'owed' : 'offset',
        });
      });
    });

    return { expenseDetails, netTotal };
  };

  const autoBreakdown = getAutoBreakdown();

  const handleUndoPayment = async (paymentIdx) => {
    if (!isManager || !household?.id) return;
    const targetPayment = existingPayments[paymentIdx];
    if (!targetPayment) return;

    if (
      !window.confirm(
        `Remove this ৳${(parseFloat(targetPayment.amount) || 0).toFixed(2)} payment record?`
      )
    ) {
      return;
    }

    setUndoingIdx(paymentIdx);
    try {
      const updatedPayments = existingPayments.filter((_, idx) => idx !== paymentIdx);
      const debtRef = doc(db, 'households', household.id, 'debts', debt.id);

      if (debt.type === 'auto') {
        await offlineUpdateDoc(debtRef, {
          payments: updatedPayments,
          updatedAt: new Date().toISOString(),
        });
        await recalculateDebts();
      } else {
        const newPaid = round2(
          updatedPayments.reduce((s, p) => s + (parseFloat(p?.amount) || 0), 0)
        );
        const newRemaining = Math.max(0, round2(original - newPaid));
        await offlineUpdateDoc(debtRef, {
          payments: updatedPayments,
          remainingAmount: newRemaining,
          status: newRemaining > 0.01 ? 'approved' : 'paid',
          paidAt: newRemaining > 0.01 ? null : debt.paidAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      await logActivity(
        'debt_payment_undone',
        `${getDisplayName(memberLookup[currentUser?.uid])} removed a ৳${(parseFloat(targetPayment.amount) || 0).toFixed(2)} payment from debt (${getDisplayName(debtor)} -> ${getDisplayName(creditor)})`,
        { debtId: debt.id, amount: targetPayment.amount }
      );

      toast.success('Payment entry removed and balance updated');
      onClose?.();
    } catch (error) {
      toast.error(error.message || 'Failed to remove payment');
    } finally {
      setUndoingIdx(null);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Debt Details" size="lg">
      <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
        {/* Type & Status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {debt.type === 'auto' ? (
              <Badge variant="secondary">Auto (Shared Expenses)</Badge>
            ) : (
              <Badge variant="outline" className="flex items-center gap-1">
                <User size={12} /> Manual IOU
              </Badge>
            )}
            <Badge
              variant={
                actualRemaining <= 0.01 || debt.status === 'paid'
                  ? 'success'
                  : debt.status === 'pending'
                  ? 'warning'
                  : debt.status === 'rejected'
                  ? 'danger'
                  : 'info'
              }
            >
              {actualRemaining <= 0.01 ? 'Paid' : debt.status || 'approved'}
            </Badge>
          </div>
        </div>

        {/* Relationship Card */}
        <div className="bg-accent rounded-lg p-4">
          <div className="flex items-center justify-center gap-4">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`p-3 rounded-full ${
                  isMyDebt ? 'bg-red-100 dark:bg-red-900/30' : 'bg-background'
                }`}
              >
                <User
                  className={isMyDebt ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}
                  size={22}
                />
              </div>
              <span className={`font-semibold ${isMyDebt ? 'text-red-600 dark:text-red-400' : ''}`}>
                {getDisplayName(debtor)}
              </span>
              <span className="text-xs text-muted-foreground">Debtor</span>
            </div>
            <ArrowRight className="text-muted-foreground" size={22} />
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`p-3 rounded-full ${
                  !isMyDebt ? 'bg-green-100 dark:bg-green-900/30' : 'bg-background'
                }`}
              >
                <User
                  className={!isMyDebt ? 'text-green-600 dark:text-green-400' : 'text-muted-foreground'}
                  size={22}
                />
              </div>
              <span
                className={`font-semibold ${
                  !isMyDebt ? 'text-green-600 dark:text-green-400' : ''
                }`}
              >
                {getDisplayName(creditor)}
              </span>
              <span className="text-xs text-muted-foreground">Creditor</span>
            </div>
          </div>
        </div>

        {/* Amount Summary */}
        <div className="bg-accent rounded-lg p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Original Amount:</span>
            <span className="font-bold text-primary text-xl">৳{original.toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Total Paid / Offset:</span>
            <span className="font-medium text-green-600 dark:text-green-400">
              ৳{paid.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Remaining:</span>
            <span className="font-bold text-lg">
              {actualRemaining > 0.01 ? (
                <span className="text-red-600 dark:text-red-400">
                  ৳{actualRemaining.toFixed(2)}
                </span>
              ) : (
                <span className="text-green-600 dark:text-green-400">৳0.00</span>
              )}
            </span>
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Settlement Progress</span>
              <span className="font-semibold">{percentPaid.toFixed(0)}%</span>
            </div>
            <div className="w-full bg-muted rounded-full h-2.5">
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
        </div>

        {/* Contributing Expenses Breakdown for Auto Debts */}
        {debt.type === 'auto' && autoBreakdown && autoBreakdown.expenseDetails.length > 0 && (
          <div className="p-4 bg-primary/5 rounded-lg border border-primary/20 space-y-3">
            <p className="text-sm font-semibold text-primary">
              Contributing Shared Expenses ({autoBreakdown.expenseDetails.length})
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {autoBreakdown.expenseDetails.map((detail, idx) => (
                <div
                  key={idx}
                  className="p-2.5 bg-background rounded border border-border flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Receipt size={13} className="text-primary shrink-0" />
                      <span className="truncate">{detail.item.name || 'Item'}</span>
                      <span className="text-muted-foreground shrink-0">
                        ({formatPdfDate(parseAnyDate(detail.expense.date))})
                      </span>
                    </div>
                    <p className="text-muted-foreground pl-5 mt-0.5">
                      ৳{(parseFloat(detail.item.amount) || 0).toFixed(2)} ÷{' '}
                      {detail.expense.sharedAmong?.length || 1} people
                    </p>
                  </div>
                  <span
                    className={`font-semibold shrink-0 ${
                      detail.direction === 'owed'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-green-600 dark:text-green-400'
                    }`}
                  >
                    {detail.direction === 'owed' ? '+' : '-'}৳{detail.shareCalc.rounded.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Date, Reason & Notes */}
        <div className="space-y-3">
          <div className="flex items-start gap-3 p-3 bg-accent rounded-lg">
            <Calendar className="text-primary mt-0.5" size={18} />
            <div>
              <p className="text-xs text-muted-foreground">Date</p>
              <p className="font-medium text-sm">
                {formatPdfDate(parseAnyDate(debt.date || debt.createdAt))}
              </p>
            </div>
          </div>

          {debt.reason && (
            <div>
              <h4 className="font-semibold text-sm mb-1">Reason</h4>
              <p className="text-sm text-muted-foreground">{debt.reason}</p>
            </div>
          )}

          {debt.notes && (
            <div>
              <h4 className="font-semibold text-sm mb-1 flex items-center gap-1.5">
                <FileText size={14} /> Notes
              </h4>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{debt.notes}</p>
            </div>
          )}
        </div>

        {/* Payment History */}
        {existingPayments.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-semibold text-sm">
              Payment & Offset History ({existingPayments.length})
            </h4>
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {existingPayments.map((payment, idx) => {
                const paidByMember = memberLookup[payment.paidBy];
                return (
                  <div
                    key={payment.id || idx}
                    className="p-3 bg-accent rounded-lg flex justify-between items-center gap-2"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-sm font-medium">
                        {formatPdfDate(parseAnyDate(payment.date || payment.paidAt))}
                      </span>
                      {paidByMember && (
                        <span className="text-xs text-muted-foreground">
                          Paid by {getDisplayName(paidByMember)}
                        </span>
                      )}
                      {payment.notes && (
                        <span className="text-xs text-muted-foreground italic truncate">
                          {payment.notes}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-base font-bold text-green-600 dark:text-green-400">
                        +৳{(parseFloat(payment.amount) || 0).toFixed(2)}
                      </span>
                      {isManager && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={undoingIdx === idx}
                          onClick={() => handleUndoPayment(idx)}
                          icon={<Trash2 size={13} />}
                          className="px-2 py-1 text-xs text-red-600 hover:bg-red-500/10"
                          title="Undo / remove this payment entry"
                        >
                          Undo
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default DebtDetails;
