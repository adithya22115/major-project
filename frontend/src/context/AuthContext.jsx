import React, { useCallback, useState, useEffect } from 'react';
import api from '../services/api';
import { AuthContext } from './authContextValue';
import {
  updatePincode as apiUpdatePincode,
  updateLocation as apiUpdateLocation,
} from '../services/userService';

// Start the public status request while visitors fill in their credentials.
// Share the in-flight request across StrictMode mounts and reuse its result at sign-in.
let statusRequest;
function loadTestingStatus() {
  if (!statusRequest) {
    statusRequest = api.get('/auth/testing/status', { timeout: 90000 })
      .then(({ data }) => Boolean(data.enabled))
      .catch(() => {
        statusRequest = undefined;
        return false;
      });
  }
  return statusRequest;
}

const buildUserInfoFromResult = (result) => ({
  userId: result.id,
  name: result.name,
  email: result.email,
  role: result.role,
  city: result.city || null,
  state: result.state || null,
  pincode: result.pincode || null,
  latitude: result.latitude || null,
  longitude: result.longitude || null,
  verified: result.isVerified ?? result.verified ?? false,
  isTwoFactorEnabled: result.isTwoFactorEnabled || false,
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingTwoFactorEmail, setPendingTwoFactorEmail] = useState(null);
  const [testingModeEnabled, setTestingModeEnabled] = useState(false);

  const [restoreFailed, setRestoreFailed] = useState(false);

  const clearAuth = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  useEffect(() => {
    // A cached profile is only a hint for the login page. Wait for the server
    // to confirm the current role and approval before mounting private views.
    const controller = new AbortController();
    const restore = async () => {
      try {
        if (!localStorage.getItem('token')) return;
        const { data } = await api.get('/users/profile', { signal: controller.signal });
        if (controller.signal.aborted || !localStorage.getItem('token')) return;
        if (!data?.id || !data.role) throw new Error('Missing profile');
        const profile = buildUserInfoFromResult(data);
        localStorage.setItem('user', JSON.stringify(profile));
        setUser(profile);
      } catch (error) {
        if (controller.signal.aborted) return;
        if ([401, 403].includes(error.response?.status)) clearAuth();
        else setRestoreFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    restore();
    return () => controller.abort();
  }, [clearAuth]);

  useEffect(() => {
    const syncAccount = (event) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === null || (event.key === 'token' && !event.newValue)) {
        setUser(null);
        setPendingTwoFactorEmail(null);
        setRestoreFailed(false);
      } else if (event.key === 'user' && event.newValue && user) {
        try {
          const next = JSON.parse(event.newValue);
          if (next.userId !== user.userId || next.role !== user.role || next.verified !== user.verified) {
            window.location.reload();
          }
        } catch {
          window.location.reload();
        }
      }
    };
    const restoreFromHistory = (event) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('storage', syncAccount);
    window.addEventListener('pageshow', restoreFromHistory);
    return () => {
      window.removeEventListener('storage', syncAccount);
      window.removeEventListener('pageshow', restoreFromHistory);
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    loadTestingStatus().then(enabled => { if (active) setTestingModeEnabled(enabled); });
    return () => { active = false; };
  }, [user?.userId]);

  const login = async (email, password, rememberMe = false) => {
    const response = await api.post('/auth/login', { email, password, rememberMe });
    const data = response.data;

    if (data.twoFactorRequired) {
      setPendingTwoFactorEmail(email);
      return { twoFactorRequired: true, email };
    }

    const userInfo = buildUserInfo(data);
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(userInfo));
    setUser(userInfo);
    return { user: userInfo, token: data.token };
  };

  const verifyTwoFactor = async (code) => {
    if (!pendingTwoFactorEmail) {
      throw new Error('No pending 2FA session');
    }
    const response = await api.post('/auth/verify-2fa', {
      email: pendingTwoFactorEmail,
      code,
    });
    const data = response.data;
    const userInfo = buildUserInfo(data);
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(userInfo));
    setUser(userInfo);
    setPendingTwoFactorEmail(null);
    return { user: userInfo, token: data.token };
  };

  const register = async (formData) => {
    const roleMap = { '1': 'DONOR', '2': 'RECIPIENT', '3': 'PHARMACY', '4': 'DOCTOR' };
    const payload = {
      name: formData.name,
      email: formData.email,
      password: formData.password,
      phone: formData.phone,
      role: roleMap[formData.roleId] || 'DONOR',
      address: formData.address,
      city: formData.city,
      state: formData.state,
      pincode: formData.pincode,
    };

    const response = await api.post('/auth/register', payload);
    const data = response.data;
    const userInfo = buildUserInfo(data);
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(userInfo));
    setUser(userInfo);
    return { user: userInfo, token: data.token };
  };

  const registerDeliveryPartner = async (formData) => {
    const response = await api.post('/auth/register/delivery-partner', {
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      password: formData.password,
    });
    const data = response.data;
    const userInfo = buildUserInfo(data);
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(userInfo));
    setUser(userInfo);
    return { user: userInfo, token: data.token };
  };

  const logout = async () => {
    const token = localStorage.getItem('token');
    clearAuth();
    setPendingTwoFactorEmail(null);
    try {
      if (token) {
        await api.post('/auth/logout', {}, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 5000,
        });
      }
    } catch {
      // Local sign-out is complete even when the server is unavailable.
    } finally {
      window.location.replace('/');
    }
  };

  const updateUserLocation = (city, state, pincode) => {
    setUser((prev) => {
      const updated = { ...prev, city, state, pincode };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  };

  const updateLocation = async (latitude, longitude) => {
    const result = await apiUpdateLocation(latitude, longitude);
    const updated = buildUserInfoFromResult(result);
    localStorage.setItem('user', JSON.stringify(updated));
    setUser(updated);
    return updated;
  };

  const setPincode = async (pincode) => {
    const result = await apiUpdatePincode(pincode);
    const updated = buildUserInfoFromResult(result);
    localStorage.setItem('user', JSON.stringify(updated));
    setUser(updated);
    return updated;
  };

  const buildUserInfo = (data) => ({
    userId: data.userId,
    name: data.name,
    email: data.email,
    role: data.role,
    city: data.city || null,
    state: data.state || null,
    pincode: data.pincode || null,
    latitude: data.latitude || null,
    longitude: data.longitude || null,
    verified: data.verified || false,
  });

  const refreshUser = useCallback(async () => {
    const response = await api.get('/users/profile');
    const updatedUser = buildUserInfoFromResult(response.data);
    localStorage.setItem('user', JSON.stringify(updatedUser));
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const switchTestingRole = async (role, verified = true) => {
    const response = await api.post('/auth/testing/switch-role', { role, verified });
    const data = response.data;
    const userInfo = buildUserInfo(data);
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(userInfo));
    setUser(userInfo);
    return userInfo;
  };

  if (restoreFailed) {
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p>We couldn’t confirm your session. The server may still be starting.</p>
        <button className="rounded-lg bg-emerald-700 px-4 py-2 text-white" onClick={() => window.location.reload()}>Retry</button>
        <button onClick={() => { clearAuth(); setRestoreFailed(false); }}>Sign out</button>
      </div>
    );
  }

  const value = {
    user,
    login,
    register,
    registerDeliveryPartner,
    logout,
    verifyTwoFactor,
    pendingTwoFactorEmail,
    testingModeEnabled,
    switchTestingRole,
    updateUserLocation,
    updateLocation,
    setPincode,
    refreshUser,
    isAuthenticated: !!user,
    loading,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
