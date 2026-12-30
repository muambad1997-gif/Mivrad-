import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setToken } from './api';

// Contexte global : session, département courant, ressources, badges temps réel.
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [department, setDepartment] = useState(null);
  const [members, setMembers] = useState([]);
  const [activities, setActivities] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [finance, setFinance] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [badges, setBadges] = useState({ messages: 0, alerts: 0, requests: 0 });
  const [myDepartments, setMyDepartments] = useState({ data: [], count: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const badgesTimer = useRef(null);

  const flash = useCallback((message) => {
    setNotice(message);
    setTimeout(() => setNotice((n) => (n === message ? '' : n)), 4000);
  }, []);

  const refreshBadges = useCallback(async () => {
    try {
      const b = await api('/badges');
      setBadges(b);
    } catch (_) { /* silencieux : badges décoratifs */ }
  }, []);

  // Temps réel : polling léger toutes les 3 s quand connecté (notifications badge immédiates).
  useEffect(() => {
    if (!user) { clearInterval(badgesTimer.current); return; }
    refreshBadges();
    badgesTimer.current = setInterval(refreshBadges, 3000);
    return () => clearInterval(badgesTimer.current);
  }, [user, refreshBadges]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const me = await api('/auth/me');
      setUser(me.user);
      setDepartment(me.department);
      try { const md = await api('/my-departments'); setMyDepartments({ data: md.data, count: md.count }); } catch (_) {}
      if (!me.department) {
        setMembers([]); setActivities([]); setAttendance([]); setFinance([]); setAnnouncements([]); setAlerts([]);
        setLoading(false);
        return;
      }
      const results = await Promise.allSettled([
        api('/members'), api('/activities'), api('/attendance'), api('/finance'), api('/announcements'), api('/alerts'),
      ]);
      const pick = (i, fallback = []) => (results[i].status === 'fulfilled' ? results[i].value.data : fallback);
      setMembers(pick(0)); setActivities(pick(1)); setAttendance(pick(2));
      setFinance(pick(3)); setAnnouncements(pick(4)); setAlerts(pick(5));
      if (results[3].status === 'rejected') setError(''); // caisse cachée pour les membres : silencieux
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (phone, pin) => {
    const data = await api('/auth/login', { method: 'POST', body: { phone, pin } });
    setToken(data.token);
    setUser(data.user);
    await refresh();
    return data.user;
  }, [refresh]);

  const register = useCallback(async (payload) => {
    const data = await api('/auth/register', { method: 'POST', body: payload });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    setToken('');
    setUser(null); setDepartment(null);
    setMembers([]); setActivities([]); setAttendance([]); setFinance([]); setAnnouncements([]); setAlerts([]);
    setBadges({ messages: 0, alerts: 0, requests: 0 });
    setError(''); setNotice('');
  }, []);

  // Droits concrets par rôle départemental (responsable/caissier/communicateur/rappel/membre).
  const deptRole = user?.deptRole || (user?.role === 'responsible' ? 'responsable' : 'membre');
  const can = useCallback((area) => {
    if (deptRole === 'responsable') return true;
    if (deptRole === 'caissier') return area === 'finance';
    if (deptRole === 'communicateur') return ['publish', 'activities', 'attendance'].includes(area);
    if (deptRole === 'rappel') return ['attendance', 'remind'].includes(area);
    return false;
  }, [deptRole]);
  const canSeeFinance = deptRole === 'responsable' || deptRole === 'caissier';

  const value = useMemo(() => ({
    user, setUser, department, setDepartment,
    members, activities, attendance, finance, announcements, alerts,
    badges, setBadges, myDepartments, setMyDepartments,
    loading, error, notice, setError, notice_: notice,
    flash, refresh, refreshBadges, login, register, logout,
    isResponsible: deptRole === 'responsable',
    deptRole, can, canSeeFinance,
    permissions: user?.permissions || null,
    canAttendance: can('attendance'),
    canFinance: can('finance'),
  }), [user, department, members, activities, attendance, finance, announcements, alerts, badges, myDepartments, loading, error, notice, flash, refresh, refreshBadges, login, register, logout, deptRole, can, canSeeFinance]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
