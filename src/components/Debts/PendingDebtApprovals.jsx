// Component for managers or counterparties to review and approve pending manual IOUs
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, CheckCircle, XCircle, Calendar, ArrowRight, Trash2 } from 'lucide-react';
import { doc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { offlineUpdateDoc, offlineDeleteDoc } from '../../utils/offlineFirestore';
import Card, { CardHeader, CardTitle, CardContent } from '../ui/Card';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useActivity } from '../../context/ActivityContext';
import { getDisplayName } from '../../utils/displayName';
import { parseAnyDate, formatPdfDate } from '../../utils/pdf/pdfTheme';
import toast from 'react-hot-toast';

const PendingDebtApprovals = ({ debts = [] }) => {
  const { currentUser } = useAuth();
  const { household, members, getUserRole } = useHousehold();
  const { logActivity } = useActivity();
  const [selectedDebt, setSelectedDebt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const role = getUserRole();
  const isManager = role === 'manager';

  const memberLookup = {};
  members.forEach((member) => {
    memberLookup[member.uid] = member;
  });

  const canReview = (debt) => {
    if (isManager) return true;
    const uid = currentUser?.uid;
    if (!uid) return false;
    const isInvolved = debt.debtor === uid || debt.creditor === uid;
    return isInvolved && debt.createdBy !== uid;
  };

  const isCreator = (debt) => Boolean(currentUser?.uid && debt.createdBy === currentUser.uid);

  const visiblePending = (Array.isArray(debts) ? debts : []).filter(
    (debt) =>
      debt.status === 'pending' &&
      debt.type === 'manual' &&
      (isManager || canReview(debt) || isCreator(debt))
  );

  const handleApprove = async (debt) => {
    if (!canReview(debt)) {
      toast.error('Only managers or the counterparty can approve this debt');
      return;
    }

    setLoading(true);
    try {
      const debtRef = doc(db, 'households', household.id, 'debts', debt.id);
      await offlineUpdateDoc(debtRef, {
        status: 'approved',
        approvedBy: currentUser.uid,
        approvedAt: new Date().toISOString(),
      });

      const debtorName = getDisplayName(memberLookup[debt.debtor]);
      const creditorName = getDisplayName(memberLookup[debt.creditor]);
      await logActivity(
        'debt_approved',
        `${getDisplayName(memberLookup[currentUser.uid])} approved IOU (${debtorName} -> ${creditorName}): ৳${(debt.originalAmount || 0).toFixed(2)}`,
        { debtId: debt.id }
      );

      toast.success('Debt record approved!');
      setShowDetailsModal(false);
      setSelectedDebt(null);
    } catch (error) {
      toast.error('Failed to approve debt record');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (debt) => {
    if (!canReview(debt)) {
      toast.error('Only managers or the counterparty can reject this debt');
      return;
    }

    setLoading(true);
    try {
      const debtRef = doc(db, 'households', household.id, 'debts', debt.id);
      await offlineUpdateDoc(debtRef, {
        status: 'rejected',
        approvedBy: currentUser.uid,
        approvedAt: new Date().toISOString(),
      });

      await logActivity(
        'debt_rejected',
        `${getDisplayName(memberLookup[currentUser.uid])} rejected a pending IOU for ৳${(debt.originalAmount || 0).toFixed(2)}`,
        { debtId: debt.id }
      );

      toast.success('Debt record rejected');
      setShowDetailsModal(false);
      setSelectedDebt(null);
    } catch (error) {
      toast.error('Failed to reject debt record');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelRequest = async (debt) => {
    if (!isCreator(debt) && !isManager) return;
    if (!window.confirm('Cancel and remove this pending debt request?')) return;

    setLoading(true);
    try {
      await offlineDeleteDoc(doc(db, 'households', household.id, 'debts', debt.id));
      toast.success('Pending debt request cancelled');
      setShowDetailsModal(false);
      setSelectedDebt(null);
    } catch {
      toast.error('Failed to cancel debt request');
    } finally {
      setLoading(false);
    }
  };

  if (visiblePending.length === 0) {
    return null;
  }

  return (
    <>
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="text-amber-500" size={22} />
            Pending Manual IOU Approvals ({visiblePending.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {visiblePending.map((debt, index) => {
            const debtor = memberLookup[debt.debtor];
            const creditor = memberLookup[debt.creditor];
            const reviewerAllowed = canReview(debt);
            const creatorAllowed = isCreator(debt);

            return (
              <motion.div
                key={debt.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.04 }}
                className="bg-card border border-border rounded-lg p-4 space-y-3 hover:border-primary/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-red-600 dark:text-red-400">
                      {getDisplayName(debtor)}
                    </span>
                    <ArrowRight className="text-muted-foreground" size={16} />
                    <span className="font-medium text-green-600 dark:text-green-400">
                      {getDisplayName(creditor)}
                    </span>
                  </div>
                  <span className="font-bold text-primary text-lg">
                    ৳{(parseFloat(debt.originalAmount ?? debt.amount) || 0).toFixed(2)}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-sm font-medium">{debt.reason}</p>
                  {debt.notes && (
                    <p className="text-xs text-muted-foreground">{debt.notes}</p>
                  )}
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar size={12} />
                      {formatPdfDate(parseAnyDate(debt.date))}
                    </span>
                    <span>
                      Requested by: {getDisplayName(memberLookup[debt.createdBy])}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedDebt(debt);
                      setShowDetailsModal(true);
                    }}
                  >
                    View Details
                  </Button>
                  {reviewerAllowed && (
                    <>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleReject(debt)}
                        disabled={loading}
                        icon={<XCircle size={15} />}
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleApprove(debt)}
                        disabled={loading}
                        icon={<CheckCircle size={15} />}
                      >
                        Approve
                      </Button>
                    </>
                  )}
                  {creatorAllowed && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelRequest(debt)}
                      disabled={loading}
                      icon={<Trash2 size={14} />}
                    >
                      Cancel Request
                    </Button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </CardContent>
      </Card>

      <Modal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setSelectedDebt(null);
        }}
        title="Pending IOU Details"
        size="md"
      >
        {selectedDebt && (
          <div className="space-y-4">
            <div className="bg-accent rounded-lg p-4 space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Debtor:</span>
                <span className="font-medium text-red-600 dark:text-red-400">
                  {getDisplayName(memberLookup[selectedDebt.debtor])}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Creditor:</span>
                <span className="font-medium text-green-600 dark:text-green-400">
                  {getDisplayName(memberLookup[selectedDebt.creditor])}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Amount:</span>
                <span className="font-bold text-primary text-xl">
                  ৳{(parseFloat(selectedDebt.originalAmount ?? selectedDebt.amount) || 0).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Date:</span>
                <span className="text-sm">{formatPdfDate(parseAnyDate(selectedDebt.date))}</span>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-sm">Reason:</h4>
              <p className="text-sm text-muted-foreground">{selectedDebt.reason}</p>
            </div>

            {selectedDebt.notes && (
              <div>
                <h4 className="font-medium text-sm">Notes:</h4>
                <p className="text-sm text-muted-foreground">{selectedDebt.notes}</p>
              </div>
            )}

            <div className="text-xs text-muted-foreground">
              Requested by {getDisplayName(memberLookup[selectedDebt.createdBy])}
            </div>

            <div className="flex gap-2 pt-3">
              {canReview(selectedDebt) && (
                <>
                  <Button
                    variant="destructive"
                    onClick={() => handleReject(selectedDebt)}
                    disabled={loading}
                    icon={<XCircle size={16} />}
                    className="flex-1"
                  >
                    Reject
                  </Button>
                  <Button
                    onClick={() => handleApprove(selectedDebt)}
                    disabled={loading}
                    icon={<CheckCircle size={16} />}
                    className="flex-1"
                  >
                    {loading ? 'Processing...' : 'Approve'}
                  </Button>
                </>
              )}
              {isCreator(selectedDebt) && (
                <Button
                  variant="outline"
                  onClick={() => handleCancelRequest(selectedDebt)}
                  disabled={loading}
                  icon={<Trash2 size={16} />}
                >
                  Cancel Request
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export default PendingDebtApprovals;
