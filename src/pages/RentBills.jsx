// Main Rent and Bills page — modern fintech overview and segmented tabs
import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  Users,
  Receipt,
  Download,
  Calendar as CalendarIcon,
} from 'lucide-react';
import Layout from '../components/Layout/Layout';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import RentBillForm from '../components/RentBills/RentBillForm';
import RentBillList from '../components/RentBills/RentBillList';
import RentBillCalendar from '../components/RentBills/RentBillCalendar';
import RentBillMembers from '../components/RentBills/RentBillMembers';
import Loading from '../components/ui/Loading';
import { useRentBills } from '../context/RentBillsContext';
import { useHousehold } from '../context/HouseholdContext';
import { useAuth } from '../context/AuthContext';
import { generateRentBillsReportPdf } from '../utils/exportData';
import { getDisplayName } from '../utils/displayName';
import toast from 'react-hot-toast';

const RentBills = () => {
  const { currentUser } = useAuth();
  const { getUserRole, household, members } = useHousehold();
  const { loading, getStats, rentBills, rentBillMembers } = useRentBills();
  const [showAddBillModal, setShowAddBillModal] = useState(false);
  const [billToEdit, setBillToEdit] = useState(null);
  const [activeTab, setActiveTab] = useState('bills'); // 'bills' | 'calendar' | 'members'

  const role = getUserRole();
  const isManager = role === 'manager';
  const allStats = getStats();

  const allMembers = useMemo(
    () => [
      ...members.map((m) => ({ ...m, isRentOnly: false })),
      ...rentBillMembers.map((m) => ({ ...m, isRentOnly: true })),
    ],
    [members, rentBillMembers]
  );

  const handleExportBillsPdf = () => {
    try {
      generateRentBillsReportPdf(rentBills, allMembers, household?.name, {
        isManager,
        memberId: currentUser?.uid,
        memberName: getDisplayName(currentUser),
      });
      toast.success('Bills register PDF generated');
    } catch (error) {
      toast.error(error.message || 'Failed to export bills PDF');
    }
  };

  // Calculate member-specific stats when logged in as a regular member
  const stats = useMemo(() => {
    if (isManager) {
      return allStats;
    }

    let memberTotalAmount = 0;
    let memberTotalPaid = 0;
    let memberUnpaidCount = 0;
    let memberTotalBills = 0;

    rentBills.forEach((bill) => {
      const isMemberInBill = bill.memberBreakdown?.some((m) => m.memberId === currentUser?.uid);

      if (isMemberInBill && bill.memberCategoryAmounts?.[currentUser?.uid]) {
        let billTotal = 0;
        let billPaid = 0;

        Object.entries(bill.memberCategoryAmounts[currentUser.uid]).forEach(([category, amount]) => {
          billTotal += parseFloat(amount) || 0;
          billPaid += parseFloat(bill.memberCategoryPayments?.[currentUser.uid]?.[category]) || 0;
        });

        memberTotalAmount += billTotal;
        memberTotalPaid += billPaid;
        memberTotalBills += 1;

        if (billPaid < billTotal - 0.01) {
          memberUnpaidCount += 1;
        }
      }
    });

    return {
      totalAmount: memberTotalAmount,
      totalPaid: memberTotalPaid,
      totalUnpaid: Math.max(0, memberTotalAmount - memberTotalPaid),
      unpaidCount: memberUnpaidCount,
      partialCount: 0,
      paidCount: memberTotalBills - memberUnpaidCount,
      totalBills: memberTotalBills,
    };
  }, [isManager, allStats, rentBills, currentUser]);

  const paidPercent =
    stats.totalAmount > 0 ? Math.min(100, Math.round((stats.totalPaid / stats.totalAmount) * 100)) : 0;
  const outstandingAmount = Math.max(0, stats.totalUnpaid || 0);
  const allSettled = stats.totalBills > 0 && outstandingAmount <= 0.01;

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loading text="Loading rent and bills..." />
        </div>
      </Layout>
    );
  }

  const tabs = [
    { id: 'bills', label: 'Bills', count: rentBills.length, icon: Receipt },
    { id: 'calendar', label: 'Calendar', count: null, icon: CalendarIcon },
    { id: 'members', label: 'Members', count: rentBillMembers.length, icon: Users },
  ];

  return (
    <Layout>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Clean Editorial Header */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Rent & Bills
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {isManager
                ? 'Monthly rent, utilities, and member settlements'
                : 'Your monthly rent and utility shares'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {rentBills.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportBillsPdf}
                icon={<Download size={15} />}
                className="rounded-xl flex-1 sm:flex-none"
              >
                Export PDF
              </Button>
            )}
            {isManager && (
              <Button
                size="sm"
                onClick={() => {
                  setBillToEdit(null);
                  setShowAddBillModal(true);
                }}
                icon={<Plus size={15} />}
                className="rounded-xl flex-1 sm:flex-none"
              >
                New Bill
              </Button>
            )}
          </div>
        </motion.div>

        {/* Unified Ledger Overview Panel */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-2xl border border-border/70 bg-card shadow-sm overflow-hidden"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Focal Metric: Outstanding Balance */}
            <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Outstanding balance
                  </span>
                  {allSettled && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      All settled
                    </span>
                  )}
                </div>
                <p
                  className={`text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums mt-1.5 ${
                    allSettled
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-foreground'
                  }`}
                >
                  ৳{outstandingAmount.toFixed(2)}
                </p>
              </div>

              <div className="space-y-2">
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${paidPercent}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {paidPercent}% collected of ৳{stats.totalAmount.toFixed(2)} billed
                </p>
              </div>
            </div>

            {/* Right 3-Metric Hairline Strip */}
            <div className="lg:col-span-7 grid grid-cols-3 divide-x divide-border/60 border-t lg:border-t-0 lg:border-l border-border/60 bg-muted/20">
              <div className="p-4 sm:p-6 flex flex-col justify-center">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">Collected</span>
                </span>
                <p className="text-base sm:text-xl font-semibold tabular-nums text-foreground mt-1.5 truncate">
                  ৳{stats.totalPaid.toFixed(2)}
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 tabular-nums truncate">
                  {paidPercent}% of total
                </p>
              </div>

              <div className="p-4 sm:p-6 flex flex-col justify-center">
                <span className="text-xs font-medium text-muted-foreground truncate">
                  Total billed
                </span>
                <p className="text-base sm:text-xl font-semibold tabular-nums text-foreground mt-1.5 truncate">
                  ৳{stats.totalAmount.toFixed(2)}
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 tabular-nums truncate">
                  {stats.totalBills} {stats.totalBills === 1 ? 'bill' : 'bills'}
                </p>
              </div>

              <div className="p-4 sm:p-6 flex flex-col justify-center">
                <span className="text-xs font-medium text-muted-foreground truncate">
                  Settled
                </span>
                <p className="text-base sm:text-xl font-semibold tabular-nums text-foreground mt-1.5 truncate">
                  {stats.paidCount} / {stats.totalBills}
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 tabular-nums truncate">
                  {stats.unpaidCount} pending
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Segmented Pill Navigation Tabs */}
        {isManager && (
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-muted/70 border border-border/60 max-w-full overflow-x-auto no-scrollbar">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex items-center gap-2 px-3.5 sm:px-4 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="rentBillsTabPill"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 bg-card rounded-lg shadow-sm border border-border/50"
                      />
                    )}
                    <Icon size={15} className="relative z-10 shrink-0" />
                    <span className="relative z-10">{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`relative z-10 text-xs tabular-nums px-1.5 py-0.5 rounded-md ${
                          isActive
                            ? 'bg-muted text-foreground'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'bills' && <RentBillList />}
        {isManager && activeTab === 'calendar' && <RentBillCalendar />}
        {isManager && activeTab === 'members' && <RentBillMembers />}

        {/* Mobile Quick Add FAB */}
        {isManager && activeTab === 'bills' && (
          <motion.button
            type="button"
            aria-label="Add New Bill"
            onClick={() => {
              setBillToEdit(null);
              setShowAddBillModal(true);
            }}
            className="sm:hidden fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 w-14 h-14 bg-primary text-primary-foreground rounded-full shadow-lg hover:shadow-xl flex items-center justify-center z-30 touch-manipulation"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          >
            <Plus size={24} />
          </motion.button>
        )}

        {/* Add Bill Modal */}
        <Modal
          isOpen={showAddBillModal}
          onClose={() => {
            setShowAddBillModal(false);
            setBillToEdit(null);
          }}
          title={billToEdit ? 'Edit Bill' : 'Add New Bill'}
          size="xl"
        >
          <RentBillForm
            bill={billToEdit}
            onSuccess={() => {
              setShowAddBillModal(false);
              setBillToEdit(null);
            }}
            onCancel={() => {
              setShowAddBillModal(false);
              setBillToEdit(null);
            }}
          />
        </Modal>
      </div>
    </Layout>
  );
};

export default RentBills;
