// Form component for adding/editing manual debt records
import React, { useState, useEffect } from 'react';
import { collection, doc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { offlineAddDoc, offlineUpdateDoc } from '../../utils/offlineFirestore';
import { useAuth } from '../../context/AuthContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useActivity } from '../../context/ActivityContext';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Button from '../ui/Button';
import DatePicker from '../ui/DatePicker';
import { FileText } from 'lucide-react';
import { getDisplayName } from '../../utils/displayName';
import { roundDebtToNearestTen, round2, getDebtAmounts } from '../../utils/calculations';
import toast from 'react-hot-toast';

const DebtForm = ({ debt, onSuccess, onCancel }) => {
  const { currentUser } = useAuth();
  const { household, members, getUserRole } = useHousehold();
  const { logActivity } = useActivity();
  const [loading, setLoading] = useState(false);
  const isEditMode = !!debt;
  const isManager = getUserRole() === 'manager';

  const [formData, setFormData] = useState({
    debtor: currentUser?.uid || '',
    creditor: '',
    amount: '',
    reason: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const [roundToTen, setRoundToTen] = useState(false);

  useEffect(() => {
    if (debt) {
      const amount = (debt.originalAmount ?? debt.amount ?? '').toString();
      setFormData({
        debtor: debt.debtor || currentUser?.uid || '',
        creditor: debt.creditor || '',
        amount,
        reason: debt.reason || '',
        date: debt.date || new Date().toISOString().split('T')[0],
        notes: debt.notes || '',
      });
      setRoundToTen(Boolean(debt.roundedToTen));
    } else {
      setRoundToTen(false);
    }
  }, [debt, currentUser]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const parsedInput = parseFloat(formData.amount);
  const hasValidInput = !Number.isNaN(parsedInput) && parsedInput > 0;
  const roundingPreview = hasValidInput && roundToTen ? roundDebtToNearestTen(parsedInput) : null;
  const finalAmountPreview = hasValidInput
    ? roundToTen
      ? roundingPreview.rounded
      : round2(parsedInput)
    : 0;

  const getMemberName = (uid) => {
    const found = members.find((m) => m.uid === uid);
    return found ? getDisplayName(found) : 'Member';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.creditor) {
      toast.error('Please select who money is owed to');
      return;
    }

    if (formData.debtor === formData.creditor) {
      toast.error('Debtor and creditor cannot be the same person');
      return;
    }

    if (!hasValidInput) {
      toast.error('Please enter a valid amount');
      return;
    }

    if (!formData.reason.trim()) {
      toast.error('Please enter a reason for this debt');
      return;
    }

    setLoading(true);

    try {
      const finalAmount = roundToTen
        ? roundDebtToNearestTen(parsedInput).rounded
        : round2(parsedInput);
      const nowIso = new Date().toISOString();

      if (isEditMode) {
        const debtRef = doc(db, 'households', household.id, 'debts', debt.id);
        const { paid } = getDebtAmounts(debt);
        const newRemainingAmount = Math.max(0, round2(finalAmount - paid));
        const newStatus =
          newRemainingAmount <= 0.01 && debt.status === 'approved'
            ? 'paid'
            : debt.status === 'paid' && newRemainingAmount > 0.01
            ? 'approved'
            : debt.status;

        await offlineUpdateDoc(debtRef, {
          debtor: formData.debtor,
          creditor: formData.creditor,
          amount: finalAmount,
          originalAmount: finalAmount,
          remainingAmount: newRemainingAmount,
          roundedToTen: roundToTen,
          reason: formData.reason.trim(),
          date: formData.date,
          notes: formData.notes.trim(),
          status: newStatus,
          updatedAt: nowIso,
        });

        await logActivity(
          'debt_updated',
          `${getMemberName(currentUser?.uid)} updated a debt (${getMemberName(formData.debtor)} -> ${getMemberName(formData.creditor)}): ৳${finalAmount.toFixed(2)}`,
          { debtId: debt.id, amount: finalAmount }
        );

        toast.success('Debt updated successfully!');
        onSuccess?.({ ...formData, originalAmount: finalAmount, remainingAmount: newRemainingAmount });
      } else {
        const debtsRef = collection(db, 'households', household.id, 'debts');
        const initialStatus = isManager ? 'approved' : 'pending';

        const docRef = await offlineAddDoc(debtsRef, {
          debtor: formData.debtor,
          creditor: formData.creditor,
          amount: finalAmount,
          originalAmount: finalAmount,
          remainingAmount: finalAmount,
          roundedToTen: roundToTen,
          reason: formData.reason.trim(),
          date: formData.date,
          notes: formData.notes.trim(),
          status: initialStatus,
          type: 'manual',
          payments: [],
          createdAt: nowIso,
          createdBy: currentUser.uid,
          approvedBy: isManager ? currentUser.uid : null,
          approvedAt: isManager ? nowIso : null,
          paidAt: null,
        });

        await logActivity(
          'debt_created',
          `${getMemberName(currentUser?.uid)} recorded a manual IOU (${getMemberName(formData.debtor)} -> ${getMemberName(formData.creditor)}) for ৳${finalAmount.toFixed(2)}`,
          { debtId: docRef.id, amount: finalAmount, status: initialStatus }
        );

        toast.success(
          isManager
            ? 'Manual debt added and approved!'
            : 'Manual IOU submitted for approval!'
        );

        setFormData({
          debtor: currentUser?.uid || '',
          creditor: '',
          amount: '',
          reason: '',
          date: new Date().toISOString().split('T')[0],
          notes: '',
        });
        setRoundToTen(false);

        onSuccess?.();
      }
    } catch (error) {
      toast.error(isEditMode ? 'Failed to update debt record' : 'Failed to add debt record');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
      <Select
        label="Who Owes Money (Debtor)"
        name="debtor"
        value={formData.debtor}
        onChange={handleChange}
        options={members.map((member) => ({
          value: member.uid,
          label: getDisplayName(member),
        }))}
        required
      />

      <Select
        label="Owed To (Creditor)"
        name="creditor"
        value={formData.creditor}
        onChange={handleChange}
        options={members
          .filter((member) => member.uid !== formData.debtor)
          .map((member) => ({
            value: member.uid,
            label: getDisplayName(member),
          }))}
        required
      />

      <div className="space-y-2">
        <Input
          label="Amount (৳)"
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          value={formData.amount}
          onChange={handleChange}
          placeholder="0.00"
          icon={<span className="text-primary font-bold">৳</span>}
          required
        />

        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={roundToTen}
            onChange={(e) => setRoundToTen(e.target.checked)}
            className="w-4 h-4 rounded border-input text-primary"
          />
          <span>Round amount to nearest ৳10 (optional)</span>
        </label>

        {hasValidInput && (
          <div className="p-2.5 bg-primary/10 rounded-lg border border-primary/20 text-xs">
            {roundToTen && roundingPreview ? (
              <p className="text-primary font-semibold">
                Rounded: ৳{parsedInput.toFixed(2)} → ৳{finalAmountPreview.toFixed(2)}
              </p>
            ) : (
              <p className="text-primary font-semibold">
                Exact IOU amount: ৳{finalAmountPreview.toFixed(2)}
              </p>
            )}
          </div>
        )}
      </div>

      <Input
        label="Reason"
        name="reason"
        value={formData.reason}
        onChange={handleChange}
        placeholder="e.g., Borrowed for groceries, Personal loan, etc."
        icon={<FileText size={18} />}
        required
      />

      <DatePicker
        label="Date"
        name="date"
        value={formData.date}
        onChange={handleChange}
        required
      />

      <div className="space-y-2">
        <label className="text-sm font-medium leading-none">
          Notes (Optional)
        </label>
        <textarea
          name="notes"
          value={formData.notes}
          onChange={handleChange}
          placeholder="Add any additional notes..."
          rows={3}
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
      </div>

      {!isEditMode && (
        <p className="text-xs text-muted-foreground">
          {isManager
            ? 'As manager, this manual IOU will be approved immediately.'
            : 'Manual IOUs can be approved by the manager or the other member involved.'}
        </p>
      )}

      <div className="flex gap-3 pt-4">
        <Button type="submit" disabled={loading} className="flex-1">
          {loading ? (isEditMode ? 'Updating...' : 'Submitting...') : isEditMode ? 'Update Debt' : 'Submit Debt Record'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
};

export default DebtForm;
