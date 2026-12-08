import React, { useState } from 'react';
import {
  ArrowRight,
  Receipt,
  DollarSign,
  ChevronDown,
  ChevronUp,
  Download,
  ArrowLeftRight,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import { getDisplayName } from '../../utils/displayName';
import { useHousehold } from '../../context/HouseholdContext';
import { useActivity } from '../../context/ActivityContext';
import { getDebtAmounts } from '../../utils/calculations';
import {
  computePairwiseSummary,
  offsetMutualDebts,
  settleNetPairwiseDebts,
} from '../../utils/debtGeneration';
import { parseAnyDate, formatPdfDate } from '../../utils/pdf/pdfTheme';
import { generateMemberDebtStatementPdf } from '../../utils/exportData';
import toast from 'react-hot-toast';

const DebtBreakdownModal = ({
  isOpen,
  onClose,
  member,
  debts = [],
  expenses = [],
  members = [],
  onSettle,
  onSendWhatsApp,
  currentUserId,
}) => {
  const [expandedDebtId, setExpandedDebtId] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const { household, getUserRole } = useHousehold();
  const { logActivity } = useActivity();

  if (!member) return null;

  const isManager = getUserRole() === 'manager';
  const currentUserMember = members.find((m) => m.uid === currentUserId);

  // Active approved debts involving this member
  const memberDebts = debts.filter(
    (d) =>
      (d.debtor === member.uid || d.creditor === member.uid) &&
      d.status === 'approved' &&
      getDebtAmounts(d).remaining > 0.01
  );

  const debtsOwedByMember = memberDebts.filter((d) => d.debtor === member.uid);
  const debtsOwedToMember = memberDebts.filter((d) => d.creditor === member.uid);

  const isViewingOther = Boolean(currentUserId && member.uid !== currentUserId);
  const pairSummary = isViewingOther
    ? computePairwiseSummary(debts, currentUserId, member.uid)
    : null;
  const hasPairActivity =
    pairSummary && (pairSummary.owe1to2 > 0.01 || pairSummary.owe2to1 > 0.01);

  const handleExportMemberDebtPdf = () => {
    try {
      generateMemberDebtStatementPdf(member, debts, expenses, members, household?.name);
      toast.success(`Debt statement PDF generated for ${getDisplayName(member)}`);
    } catch (error) {
      toast.error(error.message || 'Failed to generate debt statement PDF');
    }
  };

  const handleOffsetPair = async () => {
    if (!household?.id || !pairSummary) return;
    setActionLoading(true);
    try {
      const offsetAmt = await offsetMutualDebts(
        household.id,
        debts,
        currentUserId,
        member.uid,
        currentUserId
      );
      await logActivity(
        'debt_offset',
        `Offset ৳${offsetAmt.toFixed(2)} of mutual debts between ${getDisplayName(currentUserMember)} and ${getDisplayName(member)}`,
        { amount: offsetAmt, memberId: member.uid }
      );
      toast.success(`Offset ৳${offsetAmt.toFixed(2)} of mutual debts!`);
    } catch (error) {
      toast.error(error.message || 'Failed to offset mutual debts');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSettlePair = async () => {
    if (!household?.id || !pairSummary) return;
    if (
      !window.confirm(
        `Settle all active debts between you and ${getDisplayName(member)} (Net: ৳${pairSummary.netAmount.toFixed(2)})?`
      )
    ) {
      return;
    }

    setActionLoading(true);
    try {
      await settleNetPairwiseDebts(
        household.id,
        debts,
        currentUserId,
        member.uid,
        currentUserId
      );
      await logActivity(
        'debt_settled',
        `Settled pairwise balance (Net ৳${pairSummary.netAmount.toFixed(2)}) between ${getDisplayName(currentUserMember)} and ${getDisplayName(member)}`,
        { netAmount: pairSummary.netAmount, memberId: member.uid }
      );
      toast.success(`All debts with ${getDisplayName(member)} settled!`);
    } catch (error) {
      toast.error(error.message || 'Failed to settle pairwise debts');
    } finally {
      setActionLoading(false);
    }
  };

  const renderDebtItem = (debt, isOwedByMember) => {
    const otherPersonId = isOwedByMember ? debt.creditor : debt.debtor;
    const otherPerson = members?.find((m) => m.uid === otherPersonId);
    const displayName = otherPerson
      ? getDisplayName(otherPerson)
      : debt.toName || debt.fromName || 'Member';

    const { remaining } = getDebtAmounts(debt);
    const isAuto = debt.type === 'auto';
    const canPayOrManage =
      isManager || currentUserId === debt.debtor || currentUserId === debt.creditor;

    const contributingExpenses =
      isAuto && Array.isArray(debt.expenseIds)
        ? expenses.filter((e) => debt.expenseIds.includes(e.id))
        : [];

    return (
      <div key={debt.id} className="border border-border rounded-lg overflow-hidden mb-3">
        <div
          className="p-3 bg-card flex items-center justify-between cursor-pointer hover:bg-accent/50 transition-colors"
          onClick={() => setExpandedDebtId(expandedDebtId === debt.id ? null : debt.id)}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2 rounded-full shrink-0 ${
                isOwedByMember
                  ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                  : 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400'
              }`}
            >
              <DollarSign size={16} />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-sm truncate">
                {isOwedByMember ? 'Owes' : 'Owed by'} {displayName}
              </p>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={isAuto ? 'secondary' : 'outline'} className="text-[10px] px-1.5 py-0 h-5">
                  {isAuto ? 'Auto' : 'Manual'}
                </Badge>
                <span>{formatPdfDate(parseAnyDate(debt.date || debt.createdAt))}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`font-bold ${
                isOwedByMember
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-green-600 dark:text-green-400'
              }`}
            >
              ৳{remaining.toFixed(2)}
            </span>
            {expandedDebtId === debt.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </div>

        {expandedDebtId === debt.id && (
          <div className="p-3 bg-accent/30 border-t border-border text-sm space-y-2">
            {isAuto ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Contributing Expenses
                </p>
                {contributingExpenses.length > 0 ? (
                  contributingExpenses.slice(0, 5).map((exp) => (
                    <div
                      key={exp.id}
                      className="flex justify-between items-center text-xs p-2 bg-background rounded border border-border/50"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Receipt size={12} className="text-muted-foreground shrink-0" />
                        <span className="truncate">
                          {exp.item || exp.items?.[0]?.name || 'Expense'}
                        </span>
                      </div>
                      <span className="font-medium shrink-0">
                        ৳{(parseFloat(exp.totalAmount || exp.amount || 0)).toFixed(2)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground italic">
                    Calculated from approved shared expenses
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Reason & Notes
                </p>
                <p className="text-sm">{debt.reason || debt.notes || 'Personal IOU'}</p>
                {debt.notes && debt.reason && (
                  <p className="text-xs text-muted-foreground">{debt.notes}</p>
                )}
              </div>
            )}

            {canPayOrManage && (
              <div className="pt-2 flex justify-end">
                <Button size="sm" variant="outline" onClick={() => onSettle(debt)}>
                  Record Payment
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Debt Details: ${getDisplayName(member)}`}
      size="lg"
    >
      <div className="space-y-5 max-h-[76vh] overflow-y-auto pr-1">
        {/* Summary Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-accent rounded-xl">
          <div className="flex items-center gap-4">
            {member.photoURL ? (
              <img
                src={member.photoURL}
                alt={getDisplayName(member)}
                className="w-14 h-14 rounded-full object-cover"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center text-2xl font-bold text-primary">
                {getDisplayName(member).charAt(0)}
              </div>
            )}
            <div>
              <h3 className="text-xl font-bold">{getDisplayName(member)}</h3>
              <p className="text-sm text-muted-foreground">{member.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {onSendWhatsApp && member.mobileNumber && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onSendWhatsApp(member)}
                icon={<MessageSquare size={15} />}
              >
                WhatsApp
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportMemberDebtPdf}
              icon={<Download size={16} />}
            >
              Export PDF
            </Button>
          </div>
        </div>

        {/* Pairwise Net Summary & Quick Offset / Settle */}
        {hasPairActivity && (
          <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Your Pairwise Balance with {getDisplayName(member)}
                </p>
                <p className="text-base font-bold mt-0.5">
                  {pairSummary.netAmount <= 0.01 ? (
                    <span className="text-green-600 dark:text-green-400">
                      Mutually balanced (৳{pairSummary.overlap.toFixed(2)} offsettable)
                    </span>
                  ) : pairSummary.netDebtor === currentUserId ? (
                    <span className="text-red-600 dark:text-red-400">
                      Net: You owe ৳{pairSummary.netAmount.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-green-600 dark:text-green-400">
                      Net: {getDisplayName(member)} owes you ৳{pairSummary.netAmount.toFixed(2)}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  You owe: ৳{pairSummary.owe1to2.toFixed(2)} • Owed to you: ৳
                  {pairSummary.owe2to1.toFixed(2)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {pairSummary.overlap > 0.01 && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionLoading}
                    onClick={handleOffsetPair}
                    icon={<ArrowLeftRight size={14} />}
                  >
                    Offset Mutual (৳{pairSummary.overlap.toFixed(2)})
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={actionLoading}
                  onClick={handleSettlePair}
                  icon={<CheckCircle2 size={14} />}
                >
                  Settle Net
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-semibold mb-3 flex items-center gap-2 text-red-600 dark:text-red-400">
              <ArrowRight className="rotate-45" size={18} />
              To Pay ({debtsOwedByMember.length})
            </h4>
            <div className="space-y-2">
              {debtsOwedByMember.length > 0 ? (
                debtsOwedByMember.map((debt) => renderDebtItem(debt, true))
              ) : (
                <p className="text-sm text-muted-foreground italic">No debts to pay.</p>
              )}
            </div>
          </div>

          <div>
            <h4 className="font-semibold mb-3 flex items-center gap-2 text-green-600 dark:text-green-400">
              <ArrowRight className="-rotate-45" size={18} />
              To Receive ({debtsOwedToMember.length})
            </h4>
            <div className="space-y-2">
              {debtsOwedToMember.length > 0 ? (
                debtsOwedToMember.map((debt) => renderDebtItem(debt, false))
              ) : (
                <p className="text-sm text-muted-foreground italic">No pending payments.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default DebtBreakdownModal;
