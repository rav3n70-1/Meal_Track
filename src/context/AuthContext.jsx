// Authentication Context Provider with offline-first profile & household caching
import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  collectionGroup,
  query,
  where,
  onSnapshot
} from 'firebase/firestore';
import { auth, googleProvider, db } from '../firebase/config';
import {
  offlineUpdateDoc,
  reportSnapshotMetadata,
  clearSnapshotMetadata
} from '../utils/offlineFirestore';

const AuthContext = createContext(null);

const profileCacheKey = (uid) => `mealtracker_cached_profile_${uid}`;
const householdsCacheKey = (uid) => `mealtracker_cached_households_${uid}`;

const readJsonCache = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeJsonCache = (key, value) => {
  try {
    if (value == null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors
  }
};

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [userHouseholds, setUserHouseholds] = useState([]);
  const [householdsFromServer, setHouseholdsFromServer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(true);
  const currentUidRef = useRef(null);

  // Create or update user profile in Firestore (used on sign-in or first-time online setup)
  const createOrUpdateUserProfile = async (user) => {
    if (!user) return null;

    try {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);

      const userData = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email?.split('@')[0] || 'User',
        photoURL: user.photoURL || null,
        lastLogin: serverTimestamp(),
      };

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          ...userData,
          createdAt: serverTimestamp(),
          householdId: null,
        });
      } else {
        await setDoc(userRef, userData, { merge: true });
      }

      const updatedSnap = await getDoc(userRef);
      const profile = updatedSnap.data();
      if (profile) {
        writeJsonCache(profileCacheKey(user.uid), {
          uid: profile.uid,
          email: profile.email,
          displayName: profile.displayName,
          photoURL: profile.photoURL || null,
          householdId: profile.householdId || null,
          nickname: profile.nickname || null,
        });
      }
      return profile;
    } catch (error) {
      throw error;
    }
  };

  // Load user profile from Firestore (falls back to cached profile when offline)
  const loadUserProfile = async (uid) => {
    if (!uid) {
      setUserProfile(null);
      return null;
    }

    const cached = readJsonCache(profileCacheKey(uid));

    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const profile = userSnap.data();
        setUserProfile(profile);
        writeJsonCache(profileCacheKey(uid), {
          uid: profile.uid,
          email: profile.email,
          displayName: profile.displayName,
          photoURL: profile.photoURL || null,
          householdId: profile.householdId || null,
          nickname: profile.nickname || null,
        });
        return profile;
      }

      // Only create a brand new profile if online (never overwrite on offline cache miss)
      if (navigator.onLine) {
        const user = auth.currentUser;
        if (user) {
          const newProfile = await createOrUpdateUserProfile(user);
          setUserProfile(newProfile);
          return newProfile;
        }
      }

      if (cached) {
        setUserProfile(cached);
        return cached;
      }
      return null;
    } catch {
      if (cached) {
        setUserProfile(cached);
        return cached;
      }
      return null;
    }
  };

  // Switch active household (works smoothly offline if cached)
  const switchHousehold = async (householdId) => {
    if (!currentUser) return;
    try {
      const nextProfile = { ...(userProfile || { uid: currentUser.uid }), householdId };
      setUserProfile(nextProfile);
      writeJsonCache(profileCacheKey(currentUser.uid), {
        uid: nextProfile.uid || currentUser.uid,
        email: nextProfile.email || currentUser.email,
        displayName: nextProfile.displayName || currentUser.displayName,
        photoURL: nextProfile.photoURL || currentUser.photoURL || null,
        householdId,
        nickname: nextProfile.nickname || null,
      });

      const userRef = doc(db, 'users', currentUser.uid);
      await offlineUpdateDoc(userRef, { householdId });
    } catch (error) {
      console.error('Failed to switch household:', error);
    }
  };

  // Sign in with Google
  const signInWithGoogle = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('You are offline. Connect to the internet to sign in.');
    }

    try {
      setLoading(true);
      const result = await signInWithPopup(auth, googleProvider);

      if (result.user) {
        const profile = await createOrUpdateUserProfile(result.user);
        setUserProfile(profile);
        setCurrentUser(result.user);
      }
    } catch (error) {
      console.error('[SIGN_IN_ERROR]', error);
      setLoading(false);

      if (error.code === 'auth/popup-closed-by-user') {
        throw new Error('Sign-in cancelled');
      } else if (error.code === 'auth/popup-blocked') {
        throw new Error('Pop-up blocked. Please allow pop-ups for this site.');
      } else if (error.code === 'auth/network-request-failed') {
        throw new Error('Network error. Please check your internet connection.');
      } else {
        throw error;
      }
    }
  };

  // Sign out
  const signOut = async () => {
    const uid = currentUidRef.current || currentUser?.uid;
    try {
      await firebaseSignOut(auth);
      if (uid) {
        writeJsonCache(profileCacheKey(uid), null);
        writeJsonCache(householdsCacheKey(uid), null);
      }
      setCurrentUser(null);
      setUserProfile(null);
      setUserHouseholds([]);
      setHouseholdsFromServer(false);
    } catch (error) {
      throw error;
    }
  };

  // Listen to authentication state changes (run once on mount)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        currentUidRef.current = user.uid;
        setCurrentUser(user);

        // Immediately hydrate from localStorage so offline cold-boots never flash /setup
        const cachedProfile = readJsonCache(profileCacheKey(user.uid));
        const cachedHouseholds = readJsonCache(householdsCacheKey(user.uid));
        if (cachedProfile) {
          setUserProfile(cachedProfile);
          setLoading(false);
          setInitializing(false);
        }
        if (Array.isArray(cachedHouseholds) && cachedHouseholds.length > 0) {
          setUserHouseholds(cachedHouseholds);
        }
      } else {
        currentUidRef.current = null;
        setCurrentUser(null);
        setUserProfile(null);
        setUserHouseholds([]);
        setHouseholdsFromServer(false);
        setLoading(false);
        setInitializing(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to user profile & households via real-time onSnapshot (serves from IndexedDB cache when offline)
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) return undefined;

    let finishedInitialProfile = false;

    const userRef = doc(db, 'users', uid);
    const unsubscribeProfile = onSnapshot(
      userRef,
      { includeMetadataChanges: true },
      async (snap) => {
        reportSnapshotMetadata('user_profile', snap);

        if (snap.exists()) {
          const profile = snap.data();
          setUserProfile(profile);
          writeJsonCache(profileCacheKey(uid), {
            uid: profile.uid || uid,
            email: profile.email || currentUser.email,
            displayName: profile.displayName || currentUser.displayName,
            photoURL: profile.photoURL || currentUser.photoURL || null,
            householdId: profile.householdId || null,
            nickname: profile.nickname || null,
          });
        } else if (!snap.metadata.fromCache && navigator.onLine && auth.currentUser) {
          // Confirmed missing on server — create new user profile
          try {
            const newProfile = await createOrUpdateUserProfile(auth.currentUser);
            setUserProfile(newProfile);
          } catch (err) {
            console.error('Failed to create initial user profile:', err);
          }
        }

        if (!finishedInitialProfile) {
          finishedInitialProfile = true;
          setLoading(false);
          setInitializing(false);
        }
      },
      (error) => {
        console.error('Error listening to user profile:', error);
        if (!finishedInitialProfile) {
          finishedInitialProfile = true;
          setLoading(false);
          setInitializing(false);
        }
      }
    );

    const membersGroupQuery = query(
      collectionGroup(db, 'members'),
      where('uid', '==', uid)
    );

    const unsubscribeHouseholds = onSnapshot(
      membersGroupQuery,
      (snapshot) => {
        const households = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const hId = data.householdId || docSnap.ref.parent.parent?.id;

            if (!data.householdName && docSnap.ref.parent.parent && navigator.onLine) {
              getDoc(docSnap.ref.parent.parent)
                .then((parentSnap) => {
                  if (parentSnap.exists()) {
                    offlineUpdateDoc(
                      docSnap.ref,
                      {
                        householdName: parentSnap.data().name || 'Household',
                        householdId: parentSnap.id,
                      },
                      { quiet: true }
                    ).catch(() => {});
                  }
                })
                .catch(() => {});
            }

            return {
              householdId: hId,
              householdName: data.householdName || 'Household',
              role: data.role,
              joinedAt: data.joinedAt,
            };
          })
          .filter((h) => h.householdId);

        // Don't wipe cached households if offline snapshot came back empty from cache
        if (households.length > 0 || !snapshot.metadata.fromCache) {
          setUserHouseholds(households);
          writeJsonCache(householdsCacheKey(uid), households);
        }
        if (!snapshot.metadata.fromCache) {
          setHouseholdsFromServer(true);
        }
      },
      (error) => {
        console.error('Error fetching user households:', error);
      }
    );

    // Safety timeout in case IndexedDB is empty & offline
    const fallbackTimer = setTimeout(() => {
      if (!finishedInitialProfile) {
        finishedInitialProfile = true;
        setLoading(false);
        setInitializing(false);
      }
    }, 3000);

    return () => {
      clearTimeout(fallbackTimer);
      unsubscribeProfile();
      unsubscribeHouseholds();
      clearSnapshotMetadata('user_profile');
    };
  }, [currentUser?.uid]);

  // Auto-switch logic: only auto-switch if confirmed from server (never override valid household offline)
  useEffect(() => {
    if (!userProfile || userHouseholds.length === 0) return;

    if (!userProfile.householdId) {
      switchHousehold(userHouseholds[0].householdId);
    } else if (householdsFromServer && navigator.onLine) {
      const activeStillExists = userHouseholds.some(
        (h) => h.householdId === userProfile.householdId
      );
      if (!activeStillExists) {
        switchHousehold(userHouseholds[0].householdId);
      }
    }
  }, [userProfile?.householdId, userHouseholds, householdsFromServer]);

  const value = {
    currentUser,
    userProfile,
    userHouseholds,
    loading: loading || initializing,
    signInWithGoogle,
    signOut,
    loadUserProfile,
    switchHousehold,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
