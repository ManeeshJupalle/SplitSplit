import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authAPI, User, SignupData, LoginData, VerifyOtpData, ResendOtpData, SignupResponse } from '../utils/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (data: LoginData) => Promise<{ requiresVerification?: boolean; email?: string }>;
  signup: (data: SignupData) => Promise<SignupResponse>;
  verifyOtp: (data: VerifyOtpData) => Promise<void>;
  resendOtp: (data: ResendOtpData) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Initialize auth state from localStorage
  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));

        // Verify token is still valid
        try {
          const { user: currentUser } = await authAPI.getCurrentUser();
          setUser(currentUser);
          localStorage.setItem('user', JSON.stringify(currentUser));
        } catch (error) {
          // Token invalid, clear auth
          console.error('Token validation failed:', error);
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setToken(null);
          setUser(null);
        }
      }

      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (data: LoginData): Promise<{ requiresVerification?: boolean; email?: string }> => {
    try {
      const response = await authAPI.login(data);
      const { token: newToken, user: newUser } = response;

      setToken(newToken);
      setUser(newUser);

      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(newUser));
      return {};
    } catch (error: any) {
      console.error('Login failed:', error);
      // Check if it's unverified user error
      if (error.response?.data?.requiresVerification) {
        return {
          requiresVerification: true,
          email: error.response.data.email
        };
      }
      throw new Error(error.response?.data?.error || 'Login failed');
    }
  };

  const signup = async (data: SignupData): Promise<SignupResponse> => {
    try {
      const response = await authAPI.signup(data);
      // Signup now returns requiresVerification instead of token
      return response;
    } catch (error: any) {
      console.error('Signup failed:', error);
      throw new Error(error.response?.data?.error || 'Signup failed');
    }
  };

  const verifyOtp = async (data: VerifyOtpData): Promise<void> => {
    try {
      const response = await authAPI.verifyOtp(data);
      const { token: newToken, user: newUser } = response;

      setToken(newToken);
      setUser(newUser);

      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(newUser));
    } catch (error: any) {
      console.error('OTP verification failed:', error);
      throw new Error(error.response?.data?.error || 'OTP verification failed');
    }
  };

  const resendOtp = async (data: ResendOtpData): Promise<void> => {
    try {
      await authAPI.resendOtp(data);
    } catch (error: any) {
      console.error('Resend OTP failed:', error);
      throw new Error(error.response?.data?.error || 'Failed to resend OTP');
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  const value: AuthContextType = {
    user,
    token,
    loading,
    login,
    signup,
    verifyOtp,
    resendOtp,
    logout,
    isAuthenticated: !!token && !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
