// Pure deterministic pairwise auto-debt & settlement math (zero Firebase dependencies)
import { getDebtAmounts, round2 } from './calculations.js';

export const getCanonicalPair = (id1, id2) => {
  return id1 < id2 ? [id1, id2] : [id2, id1];
};

export const getCanonicalAutoDebtId = (id1, id2) => {
  const [uidA, uidB] = getCanonicalPair(id1, id2);
  return `auto_${uidA}_${uidB}`;
};

/**
 * Pure computation of pairwise auto-debt sync operations.
 */
export const computeAutoDebtSyncPlan = (expenses = [], existingDebts = []) => {
  const rawPairs = {}; // pairKey -> { uidA, uidB, rawAtoB, rawBtoA, expenseIds: Set }

  const ensurePair = (id1, id2) => {
    const [uidA, uidB] = getCanonicalPair(id1, id2);
    const key = `${uidA}_${uidB}`;
    if (!rawPairs[key]) {
      rawPairs[key] = { uidA, uidB, rawAtoB: 0, rawBtoA: 0, expenseIds: new Set() };
    }
    return rawPairs[key];
  };

  (Array.isArray(expenses) ? expenses : []).forEach((expense) => {
    if (expense?.status !== 'approved') return;
    const sharedAmong = Array.isArray(expense?.sharedAmong) ? expense.sharedAmong : [];
    if (sharedAmong.length === 0) return;

    const items =
      Array.isArray(expense?.items) && expense.items.length > 0
        ? expense.items
        : [{ name: expense?.item, amount: expense?.amount, buyer: expense?.buyer }];

    items.forEach((item) => {
      const buyer = item?.buyer;
      const amount = parseFloat(item?.amount) || 0;
      if (!buyer || amount <= 0) return;

      const shareAmount = round2(amount / sharedAmong.length);
      sharedAmong.forEach((consumer) => {
        if (!consumer || consumer === buyer) return;
        const pair = ensurePair(consumer, buyer);
        if (consumer === pair.uidA) {
          pair.rawAtoB = round2(pair.rawAtoB + shareAmount);
        } else {
          pair.rawBtoA = round2(pair.rawBtoA + shareAmount);
        }
        if (expense.id) pair.expenseIds.add(expense.id);
      });
    });
  });

  // Group existing auto debt docs by canonical pair
  const existingAutoDocs = (Array.isArray(existingDebts) ? existingDebts : []).filter(
    (d) => d?.type === 'auto' && d?.debtor && d?.creditor
  );

  const groupedExisting = {};
  existingAutoDocs.forEach((d) => {
    const [uidA, uidB] = getCanonicalPair(d.debtor, d.creditor);
    const key = `${uidA}_${uidB}`;
    if (!groupedExisting[key]) groupedExisting[key] = [];
    groupedExisting[key].push(d);
  });

  const allPairKeys = new Set([
    ...Object.keys(rawPairs),
    ...Object.keys(groupedExisting),
  ]);

  const upserts = [];
  const deletes = [];
  const nowIso = new Date().toISOString();

  allPairKeys.forEach((pairKey) => {
    const [uidA, uidB] = pairKey.split('_');
    const canonicalId = `auto_${uidA}_${uidB}`;
    const raw = rawPairs[pairKey] || { uidA, uidB, rawAtoB: 0, rawBtoA: 0, expenseIds: new Set() };
    const docsForPair = groupedExisting[pairKey] || [];
    const canonicalDoc = docsForPair.find((d) => d.id === canonicalId) || null;

    // Merge & deduplicate payments across canonical and any legacy duplicate docs
    const mergedPayments = [];
    const seenPaymentKeys = new Set();

    docsForPair.forEach((docItem) => {
      const payments = Array.isArray(docItem.payments) ? docItem.payments : [];
      payments.forEach((p) => {
        const amt = round2(p?.amount);
        if (amt <= 0) return;
        const paidBy = p?.paidBy || docItem.debtor;
        const paidTo = p?.paidTo || docItem.creditor || (paidBy === uidA ? uidB : uidA);
        const dedupeKey = p?.id || `${p?.paidAt || p?.date || ''}_${amt}_${paidBy}_${paidTo}`;
        if (seenPaymentKeys.has(dedupeKey)) return;
        seenPaymentKeys.add(dedupeKey);
        mergedPayments.push({
          ...p,
          id: p?.id || `pay_${dedupeKey}`,
          amount: amt,
          paidBy,
          paidTo,
        });
      });

      if (docItem.id !== canonicalId) {
        deletes.push(docItem.id);
      }
    });

    let paidAtoB = 0;
    let paidBtoA = 0;
    mergedPayments.forEach((p) => {
      if (p.paidBy === uidA) paidAtoB = round2(paidAtoB + p.amount);
      else if (p.paidBy === uidB) paidBtoA = round2(paidBtoA + p.amount);
    });

    const trueNet = round2((raw.rawAtoB - raw.rawBtoA) - (paidAtoB - paidBtoA));
    const expenseIds = Array.from(raw.expenseIds).sort();

    if (Math.abs(trueNet) > 0.01) {
      const debtor = trueNet > 0 ? uidA : uidB;
      const creditor = trueNet > 0 ? uidB : uidA;
      const remainingAmount = round2(Math.abs(trueNet));
      const grossInDir =
        trueNet > 0
          ? Math.max(0, round2(raw.rawAtoB - raw.rawBtoA))
          : Math.max(0, round2(raw.rawBtoA - raw.rawAtoB));
      const originalAmount = Math.max(remainingAmount, grossInDir);

      const existingExpIds = Array.isArray(canonicalDoc?.expenseIds)
        ? [...canonicalDoc.expenseIds].sort()
        : [];
      const expChanged =
        existingExpIds.length !== expenseIds.length ||
        existingExpIds.some((id, i) => id !== expenseIds[i]);

      const needsWrite =
        !canonicalDoc ||
        canonicalDoc.debtor !== debtor ||
        canonicalDoc.creditor !== creditor ||
        Math.abs((parseFloat(canonicalDoc.remainingAmount) || 0) - remainingAmount) > 0.01 ||
        Math.abs((parseFloat(canonicalDoc.originalAmount) || 0) - originalAmount) > 0.01 ||
        canonicalDoc.status !== 'approved' ||
        (canonicalDoc.payments?.length || 0) !== mergedPayments.length ||
        expChanged;

      if (needsWrite) {
        upserts.push({
          id: canonicalId,
          isNew: !canonicalDoc,
          data: {
            debtor,
            creditor,
            amount: originalAmount,
            originalAmount,
            remainingAmount,
            expenseIds,
            reason: 'Shared household expenses',
            type: 'auto',
            status: 'approved',
            date: canonicalDoc?.date || nowIso,
            createdAt: canonicalDoc?.createdAt || nowIso,
            createdBy: 'system',
            updatedAt: nowIso,
            payments: mergedPayments,
          },
        });
      }
    } else if (mergedPayments.length > 0) {
      const settledOriginal = round2(
        Math.max(paidAtoB, paidBtoA, Math.abs(raw.rawAtoB - raw.rawBtoA))
      );
      const needsPaidUpdate =
        !canonicalDoc ||
        canonicalDoc.status !== 'paid' ||
        Math.abs(parseFloat(canonicalDoc.remainingAmount) || 0) > 0.01 ||
        (canonicalDoc.payments?.length || 0) !== mergedPayments.length;

      if (needsPaidUpdate) {
        upserts.push({
          id: canonicalId,
          isNew: !canonicalDoc,
          data: {
            debtor: canonicalDoc?.debtor || uidA,
            creditor: canonicalDoc?.creditor || uidB,
            amount: settledOriginal,
            originalAmount: settledOriginal,
            remainingAmount: 0,
            expenseIds,
            reason: 'Shared household expenses',
            type: 'auto',
            status: 'paid',
            date: canonicalDoc?.date || nowIso,
            createdAt: canonicalDoc?.createdAt || nowIso,
            createdBy: 'system',
            paidAt: canonicalDoc?.paidAt || nowIso,
            updatedAt: nowIso,
            payments: mergedPayments,
          },
        });
      }
    } else if (canonicalDoc) {
      deletes.push(canonicalDoc.id);
    }
  });

  return { upserts, deletes };
};

/**
 * Compute directed and net active debt summary between any two members.
 */
export const computePairwiseSummary = (debts = [], uid1, uid2) => {
  const active = (Array.isArray(debts) ? debts : []).filter(
    (d) => d?.status === 'approved' && getDebtAmounts(d).remaining > 0.01
  );

  const debts1to2 = active.filter((d) => d.debtor === uid1 && d.creditor === uid2);
  const debts2to1 = active.filter((d) => d.debtor === uid2 && d.creditor === uid1);

  const owe1to2 = round2(debts1to2.reduce((s, d) => s + getDebtAmounts(d).remaining, 0));
  const owe2to1 = round2(debts2to1.reduce((s, d) => s + getDebtAmounts(d).remaining, 0));
  const overlap = round2(Math.min(owe1to2, owe2to1));
  const netAmount = round2(Math.abs(owe1to2 - owe2to1));

  let netDebtor = null;
  let netCreditor = null;
  if (netAmount > 0.01) {
    netDebtor = owe1to2 > owe2to1 ? uid1 : uid2;
    netCreditor = owe1to2 > owe2to1 ? uid2 : uid1;
  }

  return {
    owe1to2,
    owe2to1,
    overlap,
    netAmount,
    netDebtor,
    netCreditor,
    debts1to2,
    debts2to1,
  };
};

