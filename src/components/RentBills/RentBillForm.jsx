// Modern Rent & Bills form (borderless table on desktop, member cards on mobile)
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import DatePicker from '../ui/DatePicker';
import { useRentBills } from '../../context/RentBillsContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { getDisplayName } from '../../utils/displayName';
import toast from 'react-hot-toast';

const RentBillForm = ({ bill = null, onSuccess, onCancel }) => {
  const { currentUser } = useAuth();
  const { members } = useHousehold();
  const { rentBillMembers, createRentBill, updateRentBill } = useRentBills();
  const [loading, setLoading] = useState(false);

  const allMembers = [
    ...members.map((m) => ({ ...m, isRentOnly: false })),
    ...rentBillMembers.map((m) => ({ ...m, isRentOnly: true })),
  ];

  const defaultCategories = ['Flat rent', 'Electricity', 'Housekeeper', 'Wifi'];

  const [categories, setCategories] = useState(defaultCategories);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [memberCategoryAmounts, setMemberCategoryAmounts] = useState({});

  useEffect(() => {
    if (bill && bill.categories && bill.memberCategoryAmounts) {
      setCategories(bill.categories);
      setMemberCategoryAmounts(bill.memberCategoryAmounts);
    } else if (!bill) {
      const initialAmounts = {};
      allMembers.forEach((member) => {
        initialAmounts[member.uid] = {};
        defaultCategories.forEach((category) => {
          initialAmounts[member.uid][category] = '';
        });
      });
      setMemberCategoryAmounts(initialAmounts);
    }
  }, [bill, allMembers.length]);

  const [formData, setFormData] = useState({
    totalAmount: bill?.totalAmount || '',
    dueDate: bill?.dueDate || new Date().toISOString().split('T')[0],
    description: bill?.description || '',
    notes: bill?.notes || '',
  });

  const calculateMemberTotal = (memberId) => {
    if (!memberCategoryAmounts[memberId]) return 0;
    return Object.values(memberCategoryAmounts[memberId]).reduce((sum, amt) => {
      return sum + (parseFloat(amt) || 0);
    }, 0);
  };

  const calculateCategoryTotal = (category) => {
    return allMembers.reduce((sum, member) => {
      const amount = memberCategoryAmounts[member.uid]?.[category] || 0;
      return sum + (parseFloat(amount) || 0);
    }, 0);
  };

  const calculateBillTotal = () => {
    return categories.reduce((sum, category) => sum + calculateCategoryTotal(category), 0);
  };

  const billTotal = calculateBillTotal();

  const handleMemberCategoryAmountChange = (memberId, category, amount) => {
    setMemberCategoryAmounts((prev) => ({
      ...prev,
      [memberId]: {
        ...prev[memberId],
        [category]: amount,
      },
    }));
  };

  const handleAddCategory = () => {
    const trimmedCategory = newCategoryName.trim();
    if (!trimmedCategory) {
      toast.error('Please enter a category name');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === trimmedCategory.toLowerCase())) {
      toast.error('This category already exists');
      return;
    }

    setCategories([...categories, trimmedCategory]);
    const newAmounts = { ...memberCategoryAmounts };
    allMembers.forEach((member) => {
      if (!newAmounts[member.uid]) {
        newAmounts[member.uid] = {};
      }
      newAmounts[member.uid][trimmedCategory] = '';
    });
    setMemberCategoryAmounts(newAmounts);
    setNewCategoryName('');
  };

  const handleRemoveCategory = (category) => {
    if (categories.length <= 1) {
      toast.error('You must have at least one category');
      return;
    }
    setCategories(categories.filter((cat) => cat !== category));
    const newAmounts = { ...memberCategoryAmounts };
    allMembers.forEach((member) => {
      if (newAmounts[member.uid]) {
        delete newAmounts[member.uid][category];
      }
    });
    setMemberCategoryAmounts(newAmounts);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.dueDate) {
      toast.error('Please select a due date');
      return;
    }

    if (categories.length === 0) {
      toast.error('Please add at least one category');
      return;
    }

    setLoading(true);

    try {
      const billData = {
        totalAmount: formData.totalAmount ? parseFloat(formData.totalAmount) : billTotal,
        dueDate: formData.dueDate,
        description: formData.description,
        notes: formData.notes,
        categories: categories,
        memberCategoryAmounts: memberCategoryAmounts,
        createdBy: currentUser.uid,
        createdByName: getDisplayName(currentUser),
        status: (bill && bill.status) || 'unpaid',
        paidAmount: (bill && bill.paidAmount) || 0,
        memberBreakdown: allMembers.map((member) => ({
          memberId: member.uid,
          memberName: getDisplayName(member),
          amount: calculateMemberTotal(member.uid),
        })),
      };

      if (bill && bill.id) {
        await updateRentBill(bill.id, billData);
        toast.success('Bill updated successfully');
      } else {
        await createRentBill(billData);
        toast.success('Bill created successfully');
      }

      onSuccess?.();
    } catch (error) {
      toast.error(error.message || 'Failed to save bill');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-5"
    >
      {/* Clean Live Summary Header */}
      <div className="rounded-2xl bg-muted/40 border border-border/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          Prepared by <span className="font-medium text-foreground">{getDisplayName(currentUser)}</span>
        </div>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-xs text-muted-foreground">Total bill amount</span>
          <span className="text-lg font-semibold text-foreground">৳{billTotal.toFixed(2)}</span>
        </div>
      </div>

      {/* Primary Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Description"
          type="text"
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          placeholder="e.g., December 2026 Rent"
          required
        />

        <DatePicker
          label="Due Date"
          value={formData.dueDate}
          onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
          required
        />
      </div>

      {/* Category Manager & Member Amounts */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-sm font-medium text-foreground">Member amounts by category</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCategory();
                }
              }}
              placeholder="New category"
              className="h-9 px-3 text-sm rounded-xl border border-border/70 bg-background flex-1 sm:w-44 focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddCategory}
              icon={<Plus size={15} />}
              className="rounded-xl shrink-0"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Removable Category Chips */}
        <div className="flex flex-wrap gap-1.5">
          {categories.map((category) => (
            <span
              key={category}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-muted/60 border border-border/60"
            >
              <span>{category}</span>
              {categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(category)}
                  aria-label={`Remove ${category}`}
                  className="text-muted-foreground hover:text-destructive transition-colors"
                >
                  <X size={13} />
                </button>
              )}
            </span>
          ))}
        </div>

        {/* Mobile Per-Member Cards */}
        <div className="md:hidden space-y-3">
          {allMembers.map((member) => (
            <div
              key={member.uid}
              className="rounded-2xl border border-border/70 bg-muted/15 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-sm truncate">{getDisplayName(member)}</span>
                  {member.isRentOnly && (
                    <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full shrink-0">
                      Rent only
                    </span>
                  )}
                </div>
                <span className="text-sm font-semibold text-primary tabular-nums shrink-0">
                  ৳{calculateMemberTotal(member.uid).toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {categories.map((category) => (
                  <div key={category} className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground block truncate">
                      {category}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={memberCategoryAmounts[member.uid]?.[category] || ''}
                      onChange={(e) =>
                        handleMemberCategoryAmountChange(member.uid, category, e.target.value)
                      }
                      className="w-full h-9 px-2.5 text-sm rounded-lg border border-border/70 bg-muted/25 focus:bg-background tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="0.00"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Mobile Category Summary */}
          <div className="rounded-2xl bg-muted/40 border border-border/70 p-3.5 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Category totals</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs tabular-nums">
              {categories.map((category) => (
                <div key={category} className="flex items-center justify-between">
                  <span className="text-muted-foreground truncate">{category}</span>
                  <span className="font-semibold">৳{calculateCategoryTotal(category).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border/60 text-sm font-semibold text-primary tabular-nums">
              <span>Total bill</span>
              <span>৳{billTotal.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Desktop Airy Table (No Vertical Cell Borders) */}
        <div className="hidden md:block rounded-2xl border border-border/70 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left font-medium whitespace-nowrap">Member</th>
                  {categories.map((category) => (
                    <th key={category} className="px-3 py-3 text-left font-medium whitespace-nowrap">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate">{category}</span>
                        {categories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCategory(category)}
                            title={`Remove ${category}`}
                            className="text-muted-foreground/70 hover:text-destructive transition-colors"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {allMembers.map((member) => (
                  <tr key={member.uid} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 font-medium whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="truncate max-w-[140px]">{getDisplayName(member)}</span>
                        {member.isRentOnly && (
                          <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">
                            Rent
                          </span>
                        )}
                      </div>
                    </td>
                    {categories.map((category) => (
                      <td key={category} className="px-2.5 py-2.5 min-w-[105px]">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={memberCategoryAmounts[member.uid]?.[category] || ''}
                          onChange={(e) =>
                            handleMemberCategoryAmountChange(member.uid, category, e.target.value)
                          }
                          className="w-full h-9 px-2.5 text-sm rounded-lg border border-border/70 bg-muted/25 focus:bg-background tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                          placeholder="0.00"
                        />
                      </td>
                    ))}
                    <td className="px-4 py-3 font-semibold text-right tabular-nums whitespace-nowrap">
                      ৳{calculateMemberTotal(member.uid).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/40 border-t border-border">
                <tr>
                  <td className="px-4 py-3 font-semibold">Category total</td>
                  {categories.map((category) => (
                    <td key={category} className="px-3 py-3 font-semibold text-primary tabular-nums">
                      ৳{calculateCategoryTotal(category).toFixed(2)}
                    </td>
                  ))}
                  <td className="px-4 py-3 font-semibold text-right text-primary tabular-nums">
                    ৳{billTotal.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium leading-none">Notes (optional)</label>
        <textarea
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          placeholder="Add any additional notes"
          className="w-full px-3.5 py-2 rounded-xl border border-border/70 bg-background resize-none min-h-[72px] text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {/* Sticky Total + Submit Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border/60">
        <div className="text-sm tabular-nums">
          <span className="text-muted-foreground">Total bill: </span>
          <span className="font-semibold text-foreground">৳{billTotal.toFixed(2)}</span>
        </div>
        <div className="flex gap-2.5 sm:min-w-[240px]">
          <Button type="submit" disabled={loading} className="flex-1 rounded-xl">
            {loading ? 'Saving...' : bill ? 'Update Bill' : 'Create Bill'}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={loading}
              className="rounded-xl"
            >
              Cancel
            </Button>
          )}
        </div>
      </div>
    </motion.form>
  );
};

export default RentBillForm;
