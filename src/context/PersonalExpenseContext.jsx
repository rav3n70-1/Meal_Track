// Personal Expense Context for managing user's private expenses
import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from './AuthContext';
import {
  offlineAddDoc,
  offlineUpdateDoc,
  offlineDeleteDoc,
  reportSnapshotMetadata,
  clearSnapshotMetadata,
} from '../utils/offlineFirestore';

const PersonalExpenseContext = createContext();

export const usePersonalExpense = () => {
  const context = useContext(PersonalExpenseContext);
  if (!context) {
    throw new Error('usePersonalExpense must be used within a PersonalExpenseProvider');
  }
  return context;
};

export const PersonalExpenseProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [personalExpenses, setPersonalExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Load personal expenses
  useEffect(() => {
    if (!currentUser) {
      setPersonalExpenses([]);
      setLoading(false);
      return;
    }

    // Listen to personal expenses changes
    const expensesRef = collection(db, 'personalExpenses');
    const q = query(
      expensesRef, 
      where('userId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      reportSnapshotMetadata('personalExpenses', snapshot);
      const expensesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        _hasPendingWrites: !!doc.metadata?.hasPendingWrites,
      }));
      
      // Sort in memory to avoid requiring a composite index in Firestore
      expensesData.sort((a, b) => new Date(b.date) - new Date(a.date));
      
      setPersonalExpenses(expensesData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching personal expenses:", error);
      setLoading(false);
    });

    return () => {
      unsubscribe();
      clearSnapshotMetadata('personalExpenses');
    };
  }, [currentUser?.uid]);

  // Add personal expense
  const addPersonalExpense = async (expenseData) => {
    if (!currentUser) throw new Error('User must be logged in');

    try {
      const expensesRef = collection(db, 'personalExpenses');
      await offlineAddDoc(expensesRef, {
        ...expenseData,
        userId: currentUser.uid,
        createdAt: new Date().toISOString()
      });
    } catch (error) {
      throw error;
    }
  };

  // Update personal expense
  const updatePersonalExpense = async (expenseId, updates) => {
    if (!currentUser) throw new Error('User must be logged in');

    try {
      const expenseRef = doc(db, 'personalExpenses', expenseId);
      await offlineUpdateDoc(expenseRef, {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      throw error;
    }
  };

  // Delete personal expense
  const deletePersonalExpense = async (expenseId) => {
    if (!currentUser) throw new Error('User must be logged in');

    try {
      const expenseRef = doc(db, 'personalExpenses', expenseId);
      await offlineDeleteDoc(expenseRef);
    } catch (error) {
      throw error;
    }
  };

  // Calculate total personal expenses
  const getTotalPersonalExpenses = () => {
    return personalExpenses.reduce((total, expense) => {
      return total + (parseFloat(expense.amount) || 0);
    }, 0);
  };

  // Get expenses by date range
  const getExpensesByDateRange = (startDate, endDate) => {
    return personalExpenses.filter(expense => {
      const expenseDate = new Date(expense.date);
      return expenseDate >= startDate && expenseDate <= endDate;
    });
  };

  // Get expenses by category
  const getExpensesByCategory = (category) => {
    return personalExpenses.filter(expense => expense.category === category);
  };

  const value = {
    personalExpenses,
    loading,
    addPersonalExpense,
    updatePersonalExpense,
    deletePersonalExpense,
    getTotalPersonalExpenses,
    getExpensesByDateRange,
    getExpensesByCategory
  };

  return (
    <PersonalExpenseContext.Provider value={value}>
      {children}
    </PersonalExpenseContext.Provider>
  );
};

