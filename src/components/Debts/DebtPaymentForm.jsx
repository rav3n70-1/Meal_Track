// Form component for recording payments towards a debt
import React, { useState } from 'react';
import { doc, arrayUnion } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { offlineUpdateDoc } from '../../utils/offlineFirestore';
import { useAuth } from '../../context/AuthContext';
import { useHousehold } from '../../context/HouseholdContext';
import { useActivity } from '../../context/ActivityContext';
import Input from '../ui/Input';
import Button from '../ui/Button';
import DatePicker from '../ui/DatePicker';
import { getDisplayName } from '../../utils/displayName';
import { getDebtAmounts, round2 } from '../../utils/calculations';
import toast from 'react-hot-toast';
import confetti from 'canvas-confetti';

const DebtPaymentForm = ({ debt, onSuccess, onCancel }) => {
  const { currentUser } = useAuth();
  const { household, members } = useHousehold();
  const { logActivity } = useActivity();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const memberLookup = {};
  members.forEach((member) => {
    memberLookup[member.uid] = member;
  });

  const debtor = memberLookup[debt.debtor];
  const creditor = memberLookup[debt.creditor];
  const { original, paid, remaining: actualRemaining } = getDebtAmounts(debt);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const triggerCelebration = () => {
    const duration = 2600;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 10000 };

    const randomInRange = (min, max) => Math.random() * (max - min) + min;

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) return clearInterval(interval);
      const particleCount = 45 * (timeLeft / duration);
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
      });
    }, 250);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const paymentAmount = round2(formData.amount);
    if (!paymentAmount || paymentAmount <= 0) {
      toast.error('Please enter a valid payment amount');
      return;
    }

    if (paymentAmount > actualRemaining + 0.01) {
      toast.error(`Payment amount cannot exceed remaining debt of ৳${actualRemaining.toFixed(2)}`);
      return;
    }

    setLoading(true);

    try {
      const debtRef = doc(db, 'households', household.id, 'debts', debt.id);
      const safePayAmt = Math.min(paymentAmount, actualRemaining);
      const newRemainingAmount = round2(Math.max(0, actualRemaining - safePayAmt));
      const nowIso = new Date().toISOString();

      const payment = {
        id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        amount: safePayAmt,
        date: formData.date,
        notes: formData.notes.trim(),
        paidBy: debt.debtor,
        paidTo: debt.creditor,
        recordedBy: currentUser.uid,
        paidAt: nowIso,
      };

      const updateData = {
        remainingAmount: newRemainingAmount <= 0.01 ? 0 : newRemainingAmount,
        payments: arrayUnion(payment),
        updatedAt: nowIso,
      };

      if (newRemainingAmount <= 0.01) {
        updateData.status = 'paid';
        updateData.paidAt = nowIso;
        updateData.remainingAmount = 0;
      }

      await offlineUpdateDoc(debtRef, updateData);

      await logActivity(
        'debt_payment',
        `${getDisplayName(debtor)} paid ৳${safePayAmt.toFixed(2)} to ${getDisplayName(creditor)}`,
        { debtId: debt.id, amount: safePayAmt, remaining: updateData.remainingAmount }
      );

      if (newRemainingAmount <= 0.01) {
        triggerCelebration();
        toast.success('Debt settled in full!', { duration: 4500 });
      } else {
        toast.success(
          `Payment of ৳${safePayAmt.toFixed(2)} recorded! Remaining: ৳${newRemainingAmount.toFixed(2)}`
        );
      }

      onSuccess?.();
    } catch (error) {
      toast.error(error.message || 'Failed to record payment');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-accent rounded-lg p-4 space-y-2">
        <div className="flex justify-between items-center text-sm">
          <span className="text-muted-foreground">Debtor → Creditor:</span>
          <span className="font-medium">
            {getDisplayName(debtor)} → {getDisplayName(creditor)}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Original Amount:</span>
          <span className="font-bold text-primary">৳{original.toFixed(2)}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Total Paid:</span>
          <span className="font-medium text-green-600 dark:text-green-400">
            ৳{paid.toFixed(2)}
          </span>
        </div>
        <div className="flex justify-between items-center pt-1 border-t border-border">
          <span className="text-sm text-muted-foreground">Remaining Balance:</span>
          <span className="font-bold text-lg text-red-600 dark:text-red-400">
            ৳{actualRemaining.toFixed(2)}
          </span>
        </div>
        {debt.reason && (
          <div className="text-xs text-muted-foreground">Reason: {debt.reason}</div>
        )}
      </div>

      {creditor?.paymentLink && actualRemaining > 0 && (
        <div className="bg-primary/5 rounded-lg p-4 border border-primary/20 space-y-3 flex flex-col items-center text-center">
          <p className="font-medium text-primary">Pay {getDisplayName(creditor)} instantly</p>
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
              creditor.paymentLink
            )}`}
            alt="Payment QR Code"
            className="w-32 h-32 rounded-lg bg-white p-2 border shadow-sm"
          />
          <a
            href={creditor.paymentLink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            Open payment link
          </a>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Payment Amount (৳)"
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          max={actualRemaining}
          value={formData.amount}
          onChange={handleChange}
          placeholder={`Max: ${actualRemaining.toFixed(2)}`}
          icon={<span className="text-primary font-bold">৳</span>}
          required
        />

        {/* Quick Amount Buttons */}
        {actualRemaining > 0 && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setFormData((prev) => ({
                  ...prev,
                  amount: round2(actualRemaining / 2).toFixed(2),
                }))
              }
              className="flex-1 text-xs"
            >
              Half (৳{round2(actualRemaining / 2).toFixed(2)})
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setFormData((prev) => ({
                  ...prev,
                  amount: actualRemaining.toFixed(2),
                }))
              }
              className="flex-1 text-xs"
            >
              Full (৳{actualRemaining.toFixed(2)})
            </Button>
          </div>
        )}

        <DatePicker
          label="Payment Date"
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
            placeholder="e.g., Paid via bKash / Cash..."
            rows={2}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" disabled={loading} className="flex-1">
            {loading ? 'Recording...' : 'Record Payment'}
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </div>
  );
};

export default DebtPaymentForm;
