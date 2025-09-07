import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  User, 
  signInWithPopup, 
  signOut as firebaseSignOut,
  onAuthStateChanged,
  linkWithPopup,
  fetchSignInMethodsForEmail,
  GithubAuthProvider,
  GoogleAuthProvider,
  AuthError,
  sendEmailVerification
} from 'firebase/auth';
import { auth, googleProvider, githubProvider, db } from '@/lib/firebase';
import { doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
import { toast } from 'sonner';

// Helper function to handle auth errors
const handleAuthError = (error: any) => {
  console.error('Auth error:', error);
  if (error.code === 'auth/network-request-failed') {
    toast.error('Network error. Please check your internet connection.');
  } else if (error.code === 'auth/internal-error') {
    toast.error('Server error. Please try again later.');
  } else if (error.code === 'auth/invalid-action-code') {
    toast.error('Invalid verification link. Please request a new one.');
  } else if (error.code === 'auth/too-many-requests') {
    toast.error('Too many attempts. Please try again in a few minutes.');
  } else if (error.code === 'auth/invalid-email') {
    toast.error('Please provide a valid email address.');
  } else if (error.code === 'auth/email-already-in-use') {
    toast.error('This email is already registered. Please use a different email.');
  } else {
    toast.error('An error occurred. Please try again.');
  }
};

interface UserPreferences {
  isPremium: boolean;
  enablePrivateRepos: boolean;
  premiumRequestSent?: boolean;
  premiumRequestDate?: Date;
  premiumVerificationDate?: Date;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithGithub: () => Promise<void>;
  linkGithubAccount: () => Promise<void>;
  signOut: () => Promise<void>;
  isGithubUser: boolean;
  githubToken: string | null;
  userPreferences: UserPreferences;
  updateUserPreferences: (preferences: Partial<UserPreferences>) => Promise<void>;
  requestPremiumAccess: () => Promise<void>;
  checkPremiumVerification: () => Promise<void>;
}

const defaultPreferences: UserPreferences = {
  isPremium: false,
  enablePrivateRepos: false,
  premiumRequestSent: false
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [githubToken, setGithubToken] = useState<string | null>(null);
  const [userPreferences, setUserPreferences] = useState<UserPreferences>(defaultPreferences);

  const isGithubUser = user?.providerData.some(provider => provider.providerId === 'github.com') || false;

  const fetchUserPreferences = async (userId: string) => {
    try {
      const prefsDoc = await getDoc(doc(db, 'users', userId, 'preferences', 'settings'));
      if (prefsDoc.exists()) {
        setUserPreferences(prefsDoc.data() as UserPreferences);
      } else {
        // Initialize default preferences
        try {
          await setDoc(doc(db, 'users', userId, 'preferences', 'settings'), defaultPreferences);
          setUserPreferences(defaultPreferences);
        } catch (error: any) {
          console.error('Error initializing user preferences:', error);
          // If we can't write, just use default preferences in memory
          setUserPreferences(defaultPreferences);
          if (error.code === 'permission-denied') {
            toast.error('Unable to save preferences. Please check your account permissions.');
          }
        }
      }
    } catch (error: any) {
      console.error('Error fetching user preferences:', error);
      // Use default preferences if we can't read from Firestore
      setUserPreferences(defaultPreferences);
      if (error.code === 'permission-denied') {
        toast.error('Unable to load preferences. Please check your account permissions.');
      }
    }
  };

  const updateUserPreferences = async (preferences: Partial<UserPreferences>) => {
    if (!user) return;

    try {
      const newPreferences = { ...userPreferences, ...preferences };
      
      // If trying to enable private repos without premium, show error
      if (preferences.enablePrivateRepos && !userPreferences.isPremium) {
        toast.error('Premium subscription required to access private repositories');
        return;
      }

      // If disabling premium, also disable private repos
      if (preferences.isPremium === false) {
        newPreferences.enablePrivateRepos = false;
      }

      try {
        await setDoc(
          doc(db, 'users', user.uid, 'preferences', 'settings'),
          newPreferences,
          { merge: true }
        );
        
        setUserPreferences(newPreferences);
        
        if (preferences.isPremium === false) {
          toast.info('Private repository access has been disabled');
        }
      } catch (error: any) {
        console.error('Error updating preferences in Firestore:', error);
        if (error.code === 'permission-denied') {
          toast.error('Unable to save preferences. Please check your account permissions.');
        } else {
          toast.error('Failed to update preferences');
        }
        // Revert preferences on error
        setUserPreferences(userPreferences);
      }
    } catch (error) {
      console.error('Error in updateUserPreferences:', error);
      toast.error('Failed to update preferences');
    }
  };

  const handleGithubAuth = async (result: any) => {
    const credential = GithubAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken;
    
    if (token) {
      setGithubToken(token);
      localStorage.setItem('github_token', token);
    } else {
      console.error('No GitHub token found in auth result');
      toast.error('Failed to get GitHub access token');
    }
  };

  const signInWithGithub = async () => {
    try {
      const result = await signInWithPopup(auth, githubProvider);
      await handleGithubAuth(result);
      toast.success('Successfully signed in with GitHub');
    } catch (error: any) {
      console.error('Error signing in with GitHub:', error);
      console.log('Error code:', error.code);
      console.log('Error message:', error.message);
      console.log('Error details:', error.customData);
      
      if (error.code === 'auth/account-exists-with-different-credential' && error.customData?.email) {
        const email = error.customData.email;
        toast.error(`The email "${email}" is already associated with another account. 
          Please sign in with Google using "${email}", then link your GitHub account.`, {
          duration: 8000
        });
        return;
      }
      
      // Only show generic error if we haven't shown a specific error
      toast.error('Failed to sign in with GitHub');
    }
  };

  const linkGithubAccount = async () => {
    if (!user) {
      toast.error('Please sign in first');
      return;
    }

    try {
      const result = await linkWithPopup(user, githubProvider);
      await handleGithubAuth(result);
      toast.success('Successfully linked GitHub account');
    } catch (error: any) {
      console.error('Error linking GitHub account:', error);
      
      if (error.code === 'auth/credential-already-in-use') {
        // Get the existing credential and additional data
        const existingCredential = GithubAuthProvider.credentialFromError(error);
        const githubUsername = error.customData?._tokenResponse?.screenName || 'unknown';
        const existingEmail = error.customData?._tokenResponse?.email;
        
        toast.error(
          `This GitHub account (@${githubUsername}) is already linked with another GitDox account` +
          (existingEmail ? ` (${existingEmail})` : '') +
          '. Please sign out of all accounts and sign in with the account you want to use.',
          { duration: 8000 }
        );
      } else {
        toast.error('Failed to link GitHub account');
      }
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      // Clear GitHub token on sign out
      setGithubToken(null);
      localStorage.removeItem('github_token');
      toast.success('Successfully signed out');
    } catch (error) {
      console.error('Error signing out:', error);
      toast.error('Failed to sign out');
    }
  };

  const handleGoogleSignInPremium = async (user: User) => {
    try {
      const newPreferences = {
        ...userPreferences,
        isPremium: true,
        premiumRequestSent: false
      };

      await setDoc(
        doc(db, 'users', user.uid, 'preferences', 'settings'),
        newPreferences,
        { merge: true }
      );

      setUserPreferences(newPreferences);
      toast.success('Premium access enabled for Google account!');
    } catch (error) {
      console.error('Error setting up Google user premium access:', error);
    }
  };

  const signInWithGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      toast.success('Successfully signed in with Google');
    } catch (error) {
      console.error('Error signing in with Google:', error);
      toast.error('Failed to sign in with Google');
    }
  };

  const requestPremiumAccess = async () => {
    if (!user || !user.email) {
      toast.error('Please sign in with an email account to request premium access');
      return;
    }

    try {
      // Force refresh user and log verification status
      await user.reload();
      const currentUser = auth.currentUser;
      console.log('Current user:', {
        email: currentUser?.email,
        emailVerified: currentUser?.emailVerified,
        providerId: currentUser?.providerData[0]?.providerId
      });

      // Check if there's a recent request timestamp in localStorage
      const lastRequestTime = localStorage.getItem('lastPremiumRequestTime');
      if (lastRequestTime) {
        const timeDiff = Date.now() - parseInt(lastRequestTime);
        // If less than 1 minute has passed since last request
        if (timeDiff < 60000) {
          const waitTime = Math.ceil((60000 - timeDiff) / 1000);
          toast.error(`Please wait ${waitTime} seconds before requesting another verification email`);
          return;
        }
      }

      // Configure actionCodeSettings for email verification - without redirect
      const actionCodeSettings = {
        url: window.location.origin, // Required by Firebase but won't be used
        handleCodeInApp: false
      };

      // Send verification email regardless of provider
      try {
        await sendEmailVerification(currentUser, actionCodeSettings);
        toast.success(
          'Verification email sent! Please check your inbox and spam folder. ' +
          `Email sent to: ${currentUser.email}. ` +
          'After verifying, click "Check Verification Status" to enable premium features.', 
          { duration: 8000 }
        );
      } catch (emailError: any) {
        if (emailError.code === 'auth/missing-android-pkg-name' || 
            emailError.code === 'auth/missing-continue-uri' || 
            emailError.code === 'auth/missing-ios-bundle-id' || 
            emailError.code === 'auth/invalid-continue-uri' || 
            emailError.code === 'auth/unauthorized-continue-uri') {
          console.error('Email verification configuration error:', emailError);
          toast.error('System configuration error. Please contact support.');
          return;
        }
        throw emailError;
      }

      // Store the request timestamp
      localStorage.setItem('lastPremiumRequestTime', Date.now().toString());

      // Update user preferences to mark premium request
      const newPreferences = {
        ...userPreferences,
        premiumRequestSent: true,
        premiumRequestDate: new Date(),
        isPremium: false
      };

      try {
        await setDoc(
          doc(db, 'users', currentUser.uid, 'preferences', 'settings'),
          newPreferences,
          { merge: true }
        );

        setUserPreferences(newPreferences);
      } catch (error: any) {
        console.error('Error updating premium request status:', error);
        if (error.code === 'permission-denied') {
          toast.error('Unable to save premium request status. Please check your account permissions.');
        } else {
          toast.error('Failed to save request status, but verification email was sent.');
        }
      }
    } catch (error: any) {
      console.error('Error requesting premium access:', error);
      handleAuthError(error);
    }
  };

  const checkPremiumVerification = async () => {
    if (!user) return;

    try {
      // Force refresh the user to get latest email verification status
      await user.reload();
      const refreshedUser = auth.currentUser;
      
      console.log('Checking premium verification:', {
        email: refreshedUser?.email,
        emailVerified: refreshedUser?.emailVerified,
        providerId: refreshedUser?.providerData[0]?.providerId,
        currentPreferences: userPreferences
      });

      if (!refreshedUser) {
        toast.error('Unable to verify premium status. Please sign in again.');
        return;
      }

      if (refreshedUser.emailVerified) {
        // Update current user's preferences
        const newPreferences = {
          ...userPreferences,
          isPremium: true,
          premiumRequestSent: false,
          premiumVerificationDate: new Date()
        };

        // Update preferences in Firestore
        await setDoc(
          doc(db, 'users', refreshedUser.uid, 'preferences', 'settings'),
          newPreferences,
          { merge: true }
        );

        // Update local state
        setUserPreferences(newPreferences);
        toast.success('Email verified! Premium access enabled.');
      } else if (!refreshedUser.emailVerified && userPreferences.premiumRequestSent) {
        toast.error(
          'Email not yet verified. Please check your inbox and spam folder, ' +
          'or request a new verification email.',
          { duration: 6000 }
        );
      } else if (!userPreferences.premiumRequestSent) {
        toast.info('Please request premium access to begin verification.');
      }
    } catch (error: any) {
      console.error('Error checking premium verification:', error);
      handleAuthError(error);
    }
  };

  // Add effect to check verification status on auth state change
  useEffect(() => {
    if (user && userPreferences.premiumRequestSent && !userPreferences.isPremium) {
      // Check verification status every 30 seconds while waiting
      const interval = setInterval(() => {
        checkPremiumVerification();
      }, 30000);

      return () => clearInterval(interval);
    }
  }, [user, userPreferences.premiumRequestSent, userPreferences.isPremium]);

  useEffect(() => {
    const storedToken = localStorage.getItem('github_token');
    if (storedToken) {
      setGithubToken(storedToken);
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        await fetchUserPreferences(user.uid);
        // Check premium verification on auth state change
        if (userPreferences.premiumRequestSent) {
          await checkPremiumVerification();
        }
      } else {
        setGithubToken(null);
        localStorage.removeItem('github_token');
        setUserPreferences(defaultPreferences);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const value: AuthContextType = {
    user,
    loading,
    signInWithGoogle,
    signInWithGithub,
    linkGithubAccount,
    signOut,
    isGithubUser,
    githubToken,
    userPreferences,
    updateUserPreferences,
    requestPremiumAccess,
    checkPremiumVerification,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};