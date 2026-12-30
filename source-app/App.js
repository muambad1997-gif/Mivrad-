import React, { useEffect, useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { C } from './src/api';
import { AppProvider, useApp } from './src/store';
import { WelcomeScreen, SignupScreen, LoginScreen, AfterAuthScreen, CreateDeptScreen, JoinDeptScreen, MyDepartmentsScreen } from './src/screens/onboarding';
import { PersonalScreen, ChatScreen } from './src/screens/personal';
import { HomeScreen, MembersScreen, ActivitiesScreen, CalendarScreen, FinanceScreen } from './src/screens/main';
import { PlusScreen } from './src/screens/plus';

// MIVRAD — gestion de département (église / ONG / entreprise).
// Nav bas : Accueil | Membres | Activités | Calendrier | Finances | Plus(+badge Alertes)
const TABS = [
  ['home', 'Accueil', '🏠'],
  ['members', 'Membres', '👥'],
  ['activities', 'Activités', '📋'],
  ['calendar', 'Calendrier', '📅'],
  ['finance', 'Finances', '💰'],
  ['plus', 'Plus', '⋯'],
];

function Shell() {
  const { user, department, error, notice, loading, refresh, badges, canSeeFinance } = useApp();
  const [route, setRoute] = useState('home');
  const [plusTab, setPlusTab] = useState('rapports');
  const [stack, setStack] = useState(null); // welcome/signup/login/afterAuth/createDept/joinDept/myDepts/personal/chat
  const [chatWith, setChatWith] = useState(null);

  const go = (r) => setStack(r);
  const inDepartment = !!user && !!department;
  // En entrant dans un département, toujours repartir de l'Accueil (évite de tomber sur un vieil onglet).
  useEffect(() => { if (inDepartment) setRoute('home'); }, [inDepartment]);

  // Avant connexion : onboarding.
  if (!user) {
    return (
      <SafeAreaView style={s.root}>
        <StatusBar barStyle="light-content" backgroundColor={C.navy} />
        {stack === 'signup' ? <SignupScreen go={go} />
          : stack === 'login' ? <LoginScreen go={go} />
          : <WelcomeScreen go={go} />}
      </SafeAreaView>
    );
  }

  // Connecté : flux créer/rejoindre/hub/espace personnel (l'écran contrôlu sa sortie).
  if (stack === 'createDept' || stack === 'joinDept' || stack === 'myDepts' || stack === 'afterAuth' || stack === 'welcome') {
    const screens = {
      createDept: <CreateDeptScreen go={go} />,
      joinDept: <JoinDeptScreen go={go} />,
      myDepts: <MyDepartmentsScreen go={go} />,
      afterAuth: <AfterAuthScreen go={go} />,
      welcome: <AfterAuthScreen go={go} />,
    };
    return <SafeAreaView style={s.root}><StatusBar barStyle="dark-content" backgroundColor={C.cream} />{screens[stack]}</SafeAreaView>;
  }
  // Espace personnel (option 4) — accessible hors département ET depuis un département.
  if (stack === 'personal') {
    return (
      <SafeAreaView style={s.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.cream} />
        <PersonalScreen go={go} backTo={inDepartment ? 'main' : 'afterAuth'} />
      </SafeAreaView>
    );
  }
  // Chat 1-à-1 (amis uniquement).
  if (stack === 'chat' && chatWith) {
    return (
      <SafeAreaView style={s.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.cream} />
        <ChatScreen withUser={chatWith} onBack={() => setStack('personal')} />
      </SafeAreaView>
    );
  }

  // Connecté, sans département et pas de flux : hub à 4 options.
  if (!inDepartment) {
    return (
      <SafeAreaView style={s.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.cream} />
        <AfterAuthScreen go={go} />
      </SafeAreaView>
    );
  }

  // Département actif : app principale avec nav bas + badges.
  const banners = (
    <>
      {!!error && <View style={s.errBanner}><Text style={s.errText}>⚠️ {error}</Text></View>}
      {!!notice && <View style={s.okBanner}><Text style={s.okText}>✅ {notice}</Text></View>}
      {loading && <View style={s.loadingBar}><Text style={s.loadingText}>Chargement…</Text></View>}
    </>
  );

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="dark-content" backgroundColor={C.cream} />
      <View style={{ flex: 1 }}>
        {route === 'home' && <><HomeScreen go={(r) => { setRoute(r); refresh(); }} />{banners}</>}
        {route === 'members' && <MembersScreen go={setRoute} />}
        {route === 'activities' && <ActivitiesScreen go={setRoute} />}
        {route === 'calendar' && <CalendarScreen go={setRoute} />}
        {route === 'finance' && <FinanceScreen go={setRoute} />}
        {route === 'plus' && <PlusScreen tab={plusTab} setTab={setPlusTab} onOpenPersonal={() => setStack('personal')} />}
      </View>
      <View style={s.nav}>
        {TABS.filter(([key]) => key !== 'finance' || canSeeFinance || true).map(([key, label, icon]) => (
          <TouchableOpacity key={key} style={s.navItem} onPress={() => { setRoute(key); refresh(); }} activeOpacity={0.7}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[s.navIcon, route === key && s.navIconActive]}>{icon}</Text>
              {key === 'plus' && badges.alerts > 0 && <View style={s.navBadge}><Text style={s.navBadgeText}>{badges.alerts}</Text></View>}
            </View>
            <Text style={[s.navLabel, route === key && s.navLabelActive]}>{label}</Text>
            {route === key && <View style={s.navDot} />}
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream },
  nav: {
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.line,
    flexDirection: 'row',
    paddingVertical: 6,
  },
  navItem: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  navIcon: { fontSize: 19, opacity: 0.55 },
  navIconActive: { opacity: 1 },
  navBadge: { backgroundColor: C.red, minWidth: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, marginLeft: -4, marginTop: -6 },
  navBadgeText: { color: C.white, fontSize: 9, fontWeight: '900' },
  navLabel: { fontSize: 9.5, color: C.muted, fontWeight: '700', marginTop: 2 },
  navLabelActive: { color: C.navy, fontWeight: '900' },
  navDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: C.gold, marginTop: 3 },
  errBanner: { position: 'absolute', top: 0, left: 12, right: 12, backgroundColor: '#C25450', borderRadius: 12, padding: 10, zIndex: 20 },
  errText: { color: C.white, fontWeight: '800', fontSize: 12, textAlign: 'center' },
  okBanner: { position: 'absolute', top: 0, left: 12, right: 12, backgroundColor: C.green, borderRadius: 12, padding: 10, zIndex: 20 },
  okText: { color: C.white, fontWeight: '800', fontSize: 12, textAlign: 'center' },
  loadingBar: { position: 'absolute', top: 0, left: 12, right: 12, backgroundColor: 'rgba(14,42,71,0.85)', borderRadius: 12, paddingVertical: 8, zIndex: 20 },
  loadingText: { color: C.gold, fontWeight: '800', fontSize: 12, textAlign: 'center' },
});
