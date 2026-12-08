// Debts Hub - pairwise tracking, mutual offsets, approvals, ledger, calendar, WhatsApp reminders & PDF export
import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  DollarSign,
  Plus,
  CheckCircle,
  AlertCircle,
  Info,
  Download,
  ArrowLeftRight,
  CheckCircle2,
  MessageSquare,
  ListFilter,
  Calendar as CalendarIcon,
  Users,
} from 'lucide-react';
import Layout from '../components/Layout/Layout';
import StatsCard from '../components/Dashboard/StatsCard';
import PendingDebtApprovals from '../components/Debts/PendingDebtApprovals';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import DebtForm from '../components/Debts/DebtForm';
import MemberDebtCard from '../components/Debts/MemberDebtCard';
import DebtBreakdownModal from '../components/Debts/DebtBreakdownModal';
import DebtFilter from '../components/Debts/DebtFilter';
import DebtList from '../components/Debts/DebtList';
import DebtCalendar from '../components/Debts/DebtCalendar';
import SendWhatsAppModal from '../components/WhatsApp/SendWhatsAppModal';
import { useHousehold } from '../context/HouseholdContext';
import { useAuth } from '../context/AuthContext';
import { useActivity } from '../context/ActivityContext';
import { calculateBalances, getDebtAmounts } from '../utils/calculations';
import {
  computePairwiseSummary,
  offsetMutualDebts,
  settleNetPairwiseDebts,
} from '../utils/debtGeneration';
import { getDisplayName } from '../utils/displayName';
import { generateDebtsReportPdf } from '../utils/exportData';
import Loading from '../components/ui/Loading';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import DebtPaymentForm from '../components/Debts/DebtPaymentForm';
import toast from 'react-hot-toast';

const TakaIcon = ({ size = 24 }) => (
  <span style={{ fontSize: `${size}px`, fontWeight: 'bold' }}>৳</span>
);

const Debts = () => {
  const { currentUser } = useAuth();
  const { household, debts, loading, getUserRole, members, expenses } = useHousehold();
  const { logActivity } = useActivity();

  const [activeTab, setActiveTab] = useState('balances'); // 'balances' | 'ledger' | 'calendar'
  const [showAddDebt, setShowAddDebt] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [debtToSettle, setDebtToSettle] = useState(null);
  const [pairActionLoadingId, setPairActionLoadingId] = useState(null);

  // Ledger filters
  const [ledgerFilter, setLedgerFilter] = useState({
    search: '',
    status: 'all',
    type: 'all',
    debtor: 'all',
    creditor: 'all',
  });

  // WhatsApp modal state for debt reminders
  const [whatsAppState, setWhatsAppState] = useState({
    isOpen: false,
    memberId: null,
    debtContext: null,
  });

  const role = getUserRole();

  const memberLookup = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.uid] = m;
    });
    return map;
  }, [members]);

  const { memberBalances } = useMemo(() => {
    return calculateBalances(expenses, members, debts);
  }, [expenses, members, debts]);

  const debtStats = useMemo(() => {
    const approvedDebts = debts.filter((debt) => debt.status === 'approved');
    const pendingDebts = debts.filter((debt) => debt.status === 'pending');
    const activeDebts = approvedDebts.filter((debt) => getDebtAmounts(debt).remaining > 0.01);
    const paidDebts = debts.filter(
      (debt) => debt.status === 'paid' || (debt.status === 'approved' && getDebtAmounts(debt).remaining <= 0.01)
    );

    const activeAutoDebts = activeDebts.filter((debt) => debt.type === 'auto');
    const activeManualDebts = activeDebts.filter((debt) => debt.type !== 'auto');

    const myDebts = activeDebts.filter((debt) => debt.debtor === currentUser?.uid);
    const totalIOwe = myDebts.reduce((sum, debt) => sum + getDebtAmounts(debt).remaining, 0);

    const debtsToMe = activeDebts.filter((debt) => debt.creditor === currentUser?.uid);
    const totalOwedToMe = debtsToMe.reduce((sum, debt) => sum + getDebtAmounts(debt).remaining, 0);

    const totalActiveDebt = activeDebts.reduce(
      (sum, debt) => sum + getDebtAmounts(debt).remaining,
      0
    );

    return {
      active: activeDebts.length,
      paid: paidDebts.length,
      totalIOwe,
      totalOwedToMe,
      totalActiveDebt,
      autoCount: activeAutoDebts.length,
      manualCount: activeManualDebts.length,
      pendingManual: pendingDebts.length,
    };
  }, [debts, currentUser]);

  // Pairwise settlement cards relative to currentUser
  const myPairwiseList = useMemo(() => {
    if (!currentUser?.uid) return [];
    return members
      .filter((m) => m.uid !== currentUser.uid)
      .map((other) => {
        const summary = computePairwiseSummary(debts, currentUser.uid, other.uid);
        return { other, summary };
      })
      .filter(({ summary }) => summary.owe1to2 > 0.01 || summary.owe2to1 > 0.01)
      .sort((a, b) => b.summary.netAmount - a.summary.netAmount);
  }, [members, debts, currentUser]);

  // Filtered debts for Debt Ledger tab
  const filteredLedgerDebts = useMemo(() => {
    return debts.filter((d) => {
      const { remaining } = getDebtAmounts(d);
      const isPaid = d.status === 'paid' || (d.status === 'approved' && remaining <= 0.01);

      if (ledgerFilter.status === 'active' && (d.status !== 'approved' || remaining <= 0.01)) {
        return false;
      }
      if (ledgerFilter.status === 'paid' && !isPaid) return false;
      if (ledgerFilter.status === 'pending' && d.status !== 'pending') return false;
      if (ledgerFilter.status === 'rejected' && d.status !== 'rejected') return false;

      if (ledgerFilter.type === 'auto' && d.type !== 'auto') return false;
      if (ledgerFilter.type === 'manual' && d.type === 'auto') return false;

      if (ledgerFilter.debtor !== 'all' && d.debtor !== ledgerFilter.debtor) return false;
      if (ledgerFilter.creditor !== 'all' && d.creditor !== ledgerFilter.creditor) return false;

      if (ledgerFilter.search.trim()) {
        const q = ledgerFilter.search.toLowerCase();
        const debtorName = getDisplayName(memberLookup[d.debtor]).toLowerCase();
        const creditorName = getDisplayName(memberLookup[d.creditor]).toLowerCase();
        const reason = (d.reason || '').toLowerCase();
        const notes = (d.notes || '').toLowerCase();
        if (
          !debtorName.includes(q) &&
          !creditorName.includes(q) &&
          !reason.includes(q) &&
          !notes.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [debts, ledgerFilter, memberLookup]);

  const handleOffsetPair = async (otherMember) => {
    if (!household?.id || !currentUser?.uid) return;
    setPairActionLoadingId(otherMember.uid);
    try {
      const amt = await offsetMutualDebts(
        household.id,
        debts,
        currentUser.uid,
        otherMember.uid,
        currentUser.uid
      );
      await logActivity(
        'debt_offset',
        `Offset ৳${amt.toFixed(2)} of mutual debts with ${getDisplayName(otherMember)}`,
        { amount: amt, memberId: otherMember.uid }
      );
      toast.success(`Offset ৳${amt.toFixed(2)} of mutual debts!`);
    } catch (error) {
      toast.error(error.message || 'Failed to offset mutual debts');
    } finally {
      setPairActionLoadingId(null);
    }
  };

  const handleSettlePair = async (otherMember, summary) => {
    if (!household?.id || !currentUser?.uid) return;
    if (
      !window.confirm(
        `Settle all active debts between you and ${getDisplayName(otherMember)} (Net: ৳${summary.netAmount.toFixed(2)})?`
      )
    ) {
      return;
    }

    setPairActionLoadingId(otherMember.uid);
    try {
      await settleNetPairwiseDebts(
        household.id,
        debts,
        currentUser.uid,
        otherMember.uid,
        currentUser.uid
      );
      await logActivity(
        'debt_settled',
        `Settled pairwise balance (Net ৳${summary.netAmount.toFixed(2)}) with ${getDisplayName(otherMember)}`,
        { netAmount: summary.netAmount, memberId: otherMember.uid }
      );
      toast.success(`All debts with ${getDisplayName(otherMember)} settled!`);
    } catch (error) {
      toast.error(error.message || 'Failed to settle pairwise debts');
    } finally {
      setPairActionLoadingId(null);
    }
  };

  const openWhatsAppForDebt = (targetMember, debtObj = null, customPairSummary = null) => {
    if (!targetMember) return;
    let debtAmount = 0;
    let creditorName = getDisplayName(memberLookup[currentUser?.uid]);
    let debtDetails = 'Shared household balance';

    if (debtObj) {
      debtAmount = getDebtAmounts(debtObj).remaining;
      creditorName = getDisplayName(memberLookup[debtObj.creditor]);
      debtDetails = debtObj.reason || (debtObj.type === 'auto' ? 'Shared household expenses' : 'Personal IOU');
    } else if (customPairSummary) {
      debtAmount = customPairSummary.netAmount;
      debtDetails = `Net pairwise balance with ${creditorName}`;
    } else {
      const pair = computePairwiseSummary(debts, targetMember.uid, currentUser?.uid);
      debtAmount = pair.owe1to2;
      debtDetails = `Outstanding household balance`;
    }

    setWhatsAppState({
      isOpen: true,
      memberId: targetMember.uid,
      debtContext: {
        key: `${targetMember.uid}_${Date.now()}`,
        debtAmount,
        creditorName,
        debtDetails,
      },
    });
  };

  const handleExportPdf = () => {
    try {
      generateDebtsReportPdf(debts, members, expenses, household?.name);
      toast.success('Debts report PDF generated');
    } catch (error) {
      toast.error(error.message || 'Failed to generate debts PDF');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loading text="Loading debts..." />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
        >
          <div>
            <h1 className="text-3xl font-bold mb-1">Debt Management</h1>
            <p className="text-muted-foreground">
              {role === 'manager'
                ? 'Track shared expense debts, manual IOUs, and pairwise settlements'
                : 'Track your debts, pairwise balances, and settlements'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {debts.length > 0 && (
              <Button variant="outline" onClick={handleExportPdf} icon={<Download size={18} />}>
                Export PDF
              </Button>
            )}
            <Button onClick={() => setShowAddDebt(true)} icon={<Plus size={18} />}>
              Add Manual IOU
            </Button>
          </div>
        </motion.div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatsCard title="Auto Debts" value={debtStats.autoCount} icon={DollarSign} color="primary" />
          <StatsCard title="Manual IOUs" value={debtStats.manualCount} icon={DollarSign} color="warning" />
          <StatsCard
            title="Pending Approval"
            value={debtStats.pendingManual}
            icon={AlertCircle}
            color="warning"
          />
          <StatsCard title="Fully Paid" value={debtStats.paid} icon={CheckCircle} color="success" />
          <StatsCard
            title="Total Active Debt"
            value={`৳${debtStats.totalActiveDebt.toFixed(2)}`}
            icon={TakaIcon}
            color="primary"
          />
        </div>

        {/* My Debt Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-br from-red-500/20 to-red-500/5 border border-red-500/20 rounded-lg p-6 shadow-sm"
          >
            <div className="flex flex-col gap-2">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <AlertCircle className="text-red-500" size={20} />
                I Owe
              </h3>
              <div className="text-3xl font-bold text-red-600 dark:text-red-400">
                ৳{debtStats.totalIOwe.toFixed(2)}
              </div>
              <p className="text-sm text-muted-foreground">
                {debtStats.totalIOwe > 0.01
                  ? 'Total unsettled amount you owe others'
                  : "You don't owe anyone!"}
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-br from-green-500/20 to-green-500/5 border border-green-500/20 rounded-lg p-6 shadow-sm"
          >
            <div className="flex flex-col gap-2">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <CheckCircle className="text-green-500" size={20} />
                Owed to Me
              </h3>
              <div className="text-3xl font-bold text-green-600 dark:text-green-400">
                ৳{debtStats.totalOwedToMe.toFixed(2)}
              </div>
              <p className="text-sm text-muted-foreground">
                {debtStats.totalOwedToMe > 0.01
                  ? 'Total unsettled amount others owe you'
                  : 'No one owes you money'}
              </p>
            </div>
          </motion.div>
        </div>

        {/* Pending Manual IOU Approvals (for Managers, Counterparties & Creators) */}
        <PendingDebtApprovals debts={debts} />

        {/* Hub Navigation Tabs */}
        <div className="flex gap-2 border-b border-border overflow-x-auto">
          {[
            { id: 'balances', label: 'Balances & Quick Settle', icon: Users },
            { id: 'ledger', label: `Debt Ledger (${debts.length})`, icon: ListFilter },
            { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Balances & Quick Settle */}
        {activeTab === 'balances' && (
          <div className="space-y-6">
            {/* My Pairwise Settlements */}
            {myPairwiseList.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <ArrowLeftRight size={20} className="text-primary" />
                  My Pairwise Settlements
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myPairwiseList.map(({ other, summary }) => {
                    const isLoading = pairActionLoadingId === other.uid;
                    const iOweNet = summary.netDebtor === currentUser?.uid;
                    const theyOweNet = summary.netCreditor === currentUser?.uid;

                    return (
                      <Card key={other.uid} className="p-4 space-y-3 border-border">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-base">{getDisplayName(other)}</h3>
                            <p className="text-xs text-muted-foreground">
                              You owe: ৳{summary.owe1to2.toFixed(2)} • Owes you: ৳
                              {summary.owe2to1.toFixed(2)}
                            </p>
                          </div>
                          {summary.overlap > 0.01 && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600">
                              Overlap: ৳{summary.overlap.toFixed(2)}
                            </span>
                          )}
                        </div>

                        <div className="p-3 rounded-lg bg-accent flex items-center justify-between">
                          <span className="text-sm font-medium">
                            {summary.netAmount <= 0.01
                              ? 'Mutual debts cancel out'
                              : iOweNet
                              ? `Net: You owe ${getDisplayName(other)}`
                              : `Net: ${getDisplayName(other)} owes you`}
                          </span>
                          <span
                            className={`text-lg font-bold ${
                              summary.netAmount <= 0.01
                                ? 'text-muted-foreground'
                                : iOweNet
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-green-600 dark:text-green-400'
                            }`}
                          >
                            ৳{summary.netAmount.toFixed(2)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {summary.overlap > 0.01 && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isLoading}
                              onClick={() => handleOffsetPair(other)}
                              icon={<ArrowLeftRight size={14} />}
                            >
                              Offset Mutual
                            </Button>
                          )}
                          <Button
                            size="sm"
                            disabled={isLoading}
                            onClick={() => handleSettlePair(other, summary)}
                            icon={<CheckCircle2 size={14} />}
                          >
                            Settle Net
                          </Button>
                          {theyOweNet && other.mobileNumber && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openWhatsAppForDebt(other, null, summary)}
                              icon={<MessageSquare size={14} />}
                            >
                              WhatsApp
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedMember(other)}
                          >
                            Details
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}

            {/* All Member Balances Grid */}
            <div>
              <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                <Info size={20} className="text-primary" />
                All Member Balances
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {members.map((member) => (
                  <MemberDebtCard
                    key={member.uid}
                    member={member}
                    balanceData={
                      memberBalances[member.uid] || {
                        totalDebtOwed: 0,
                        totalDebtCredit: 0,
                        balance: 0,
                      }
                    }
                    onClick={() => setSelectedMember(member)}
                  />
                ))}
              </div>
            </div>

            {/* How Debt Tracking Works */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle size={20} />
                  How Debt Tracking Works
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm text-muted-foreground">
                <p>
                  <strong className="text-foreground">Automatic Expense Debts:</strong> Calculated
                  with exact per-person shares from approved shared expenses and synced into a single
                  canonical record per pair of members.
                </p>
                <p>
                  <strong className="text-foreground">Manual IOUs:</strong> Record personal loans
                  between members. Manager-created IOUs approve immediately; member IOUs can be
                  approved by the manager or the counterparty.
                </p>
                <p>
                  <strong className="text-foreground">Mutual Offsets & Payments:</strong> Use{' '}
                  <em>Offset Mutual</em> to cancel opposite-direction balances, or record partial/full
                  payments anytime.
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Tab 2: Debt Ledger */}
        {activeTab === 'ledger' && (
          <div className="space-y-4">
            <DebtFilter
              filter={ledgerFilter}
              setFilter={setLedgerFilter}
              members={members}
              onClear={() =>
                setLedgerFilter({
                  search: '',
                  status: 'all',
                  type: 'all',
                  debtor: 'all',
                  creditor: 'all',
                })
              }
            />
            <DebtList
              debts={filteredLedgerDebts}
              onSendWhatsApp={(targetMember, debtObj) =>
                openWhatsAppForDebt(targetMember, debtObj)
              }
            />
          </div>
        )}

        {/* Tab 3: Calendar */}
        {activeTab === 'calendar' && <DebtCalendar debts={debts} members={members} />}
      </div>

      {/* Floating Add Manual IOU Button */}
      <motion.button
        type="button"
        aria-label="Add Manual IOU"
        onClick={() => setShowAddDebt(true)}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-8 right-4 sm:right-8 w-14 h-14 bg-gradient-to-br from-primary to-primary/80 text-primary-foreground rounded-full shadow-lg hover:shadow-xl flex items-center justify-center z-30 group touch-manipulation"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.92 }}
        title="Add Manual IOU"
      >
        <Plus size={26} className="group-hover:rotate-90 transition-transform duration-300" />
      </motion.button>

      {/* Add Debt Modal */}
      <Modal
        isOpen={showAddDebt}
        onClose={() => setShowAddDebt(false)}
        title="Add New Manual IOU"
        size="lg"
      >
        <DebtForm onSuccess={() => setShowAddDebt(false)} onCancel={() => setShowAddDebt(false)} />
      </Modal>

      {/* Debt Breakdown Modal */}
      <DebtBreakdownModal
        isOpen={!!selectedMember}
        onClose={() => setSelectedMember(null)}
        member={selectedMember}
        debts={debts}
        expenses={expenses}
        members={members}
        onSettle={(debt) => setDebtToSettle(debt)}
        onSendWhatsApp={(targetMember) => openWhatsAppForDebt(targetMember)}
        currentUserId={currentUser?.uid}
      />

      {/* Settle Debt Modal */}
      <Modal
        isOpen={!!debtToSettle}
        onClose={() => setDebtToSettle(null)}
        title="Record Debt Payment"
        size="md"
      >
        {debtToSettle && (
          <DebtPaymentForm
            debt={debtToSettle}
            onSuccess={() => setDebtToSettle(null)}
            onCancel={() => setDebtToSettle(null)}
          />
        )}
      </Modal>

      {/* WhatsApp Reminder Modal */}
      <SendWhatsAppModal
        isOpen={whatsAppState.isOpen}
        onClose={() =>
          setWhatsAppState({ isOpen: false, memberId: null, debtContext: null })
        }
        members={members}
        initialMemberId={whatsAppState.memberId}
        debtContext={whatsAppState.debtContext}
        title="Send Debt Reminder via WhatsApp"
      />
    </Layout>
  );
};

export default Debts;
