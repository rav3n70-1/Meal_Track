// Firestore sync & atomic pairwise settlement operations for debts
import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { offlineCommitBatch } from './offlineFirestore';
import { getDebtAmounts, round2 } from './calculations';
import {
  getCanonicalPair,
  getCanonicalAutoDebtId,
  computeAutoDebtSyncPlan,
  computePairwiseSummary,
} from './debtMath';

export {
  getCanonicalPair,
  getCanonicalAutoDebtId,
  computeAutoDebtSyncPlan,
  computePairwiseSummary,
};

/**
 * Sync deterministic canonical auto debts to Firestore.
 */
export const updateAutomaticDebts = async (householdId, expenses, members, existingDebts) => {
  try {
    const { upserts, deletes } = computeAutoDebtSyncPlan(expenses, existingDebts);
    if (upserts.length === 0 && deletes.length === 0) return;

    const batch = writeBatch(db);
    const debtsRef = collection(db, 'households', householdId, 'debts');

    upserts.forEach(({ id, isNew, data }) => {
      const ref = doc(debtsRef, id);
      if (isNew) {
        batch.set(ref, data);
      } else {
        batch.set(ref, data, { merge: true });
      }
    });

    deletes.forEach((docId) => {
      batch.delete(doc(debtsRef, docId));
    });

    await offlineCommitBatch(batch, { quiet: true });
  } catch (error) {
    console.error('Error syncing automatic debts:', error);
    throw error;
  }
};

const applyReductionToDirection = (batch, debtsRef, dirDebts, amountToReduce, actorUid, noteLabel) => {
  let left = round2(amountToReduce);
  const nowIso = new Date().toISOString();
  const dateStr = nowIso.split('T')[0];

  const sorted = [...dirDebts].sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));

  sorted.forEach((debt) => {
    if (left <= 0.01) return;
    const { remaining } = getDebtAmounts(debt);
    if (remaining <= 0.01) return;

    const take = round2(Math.min(remaining, left));
    left = round2(left - take);
    const newRemaining = round2(Math.max(0, remaining - take));

    const existingPayments = Array.isArray(debt.payments) ? debt.payments : [];
    const paymentEntry = {
      id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      amount: take,
      date: dateStr,
      notes: noteLabel,
      paidBy: debt.debtor,
      paidTo: debt.creditor,
      recordedBy: actorUid,
      paidAt: nowIso,
      isOffset: noteLabel.toLowerCase().includes('offset'),
    };

    const updatePayload = {
      remainingAmount: newRemaining <= 0.01 ? 0 : newRemaining,
      payments: [...existingPayments, paymentEntry],
      updatedAt: nowIso,
    };

    if (newRemaining <= 0.01) {
      updatePayload.status = 'paid';
      updatePayload.paidAt = nowIso;
    }

    batch.update(doc(debtsRef, debt.id), updatePayload);
  });
};

/**
 * Atomically cancel out overlapping opposite-direction debts between two members.
 */
export const offsetMutualDebts = async (householdId, debts, uid1, uid2, actorUid) => {
  const summary = computePairwiseSummary(debts, uid1, uid2);
  if (summary.overlap <= 0.01) {
    throw new Error('No mutual overlapping debts to offset.');
  }

  const batch = writeBatch(db);
  const debtsRef = collection(db, 'households', householdId, 'debts');

  applyReductionToDirection(batch, debtsRef, summary.debts1to2, summary.overlap, actorUid, 'Mutual debt offset');
  applyReductionToDirection(batch, debtsRef, summary.debts2to1, summary.overlap, actorUid, 'Mutual debt offset');

  await offlineCommitBatch(batch);
  return summary.overlap;
};

/**
 * Atomically offset any mutual overlap AND settle all remaining active debts between two members.
 */
export const settleNetPairwiseDebts = async (
  householdId,
  debts,
  uid1,
  uid2,
  actorUid,
  notes = 'Pairwise net settlement'
) => {
  const summary = computePairwiseSummary(debts, uid1, uid2);
  if (summary.owe1to2 <= 0.01 && summary.owe2to1 <= 0.01) {
    throw new Error('All debts between these members are already settled.');
  }

  const batch = writeBatch(db);
  const debtsRef = collection(db, 'households', householdId, 'debts');

  if (summary.owe1to2 > 0.01) {
    applyReductionToDirection(batch, debtsRef, summary.debts1to2, summary.owe1to2, actorUid, notes);
  }
  if (summary.owe2to1 > 0.01) {
    applyReductionToDirection(batch, debtsRef, summary.debts2to1, summary.owe2to1, actorUid, notes);
  }

  await offlineCommitBatch(batch);
  return summary;
};
