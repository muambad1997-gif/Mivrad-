import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Avatar, Button, Card, Field, Header, Row, SectionTitle, styles as ui } from '../ui';
import { C, COUNTRY_CODES } from '../api';
import { useApp } from '../store';

// ————— Écran 1 : Logo —————
export function WelcomeScreen({ go }) {
  const pulse = useRef(new Animated.Value(0.85)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.85, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ])).start();
  }, [pulse]);
  return (
    <View style={st.welcome}>
      <View style={{ alignItems: 'center' }}>
        <Animated.View style={[st.logoRing, { transform: [{ scale: pulse }] }]}>
          <Text style={st.logoIcon}>📖</Text>
        </Animated.View>
        <Text style={st.brand}>MIVRAD</Text>
        <Text style={st.slogan}>Gestion de département —{'\n'}église, ONG, entreprise</Text>
      </View>
      <View style={{ width: '100%' }}>
        <Button title="Créer un compte" kind="gold" onPress={() => go('signup')} />
        <Button title="Connexion" onPress={() => go('login')} />
      </View>
    </View>
  );
}

// ————— Inscription : nom, photo, téléphone (+243), PIN 4 chiffres —————
export function SignupScreen({ go }) {
  const { register, flash } = useApp();
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState('');
  const [cc, setCc] = useState('+243');
  const [phoneRest, setPhoneRest] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const photoInput = useRef(null);
  // Sélection de photo : saisie d'une URL (compatible Expo Web + natif sans dépendance).
  const askPhoto = () => {
    setPhoto('');
    setError('');
    // Formulaire simple : l'utilisateur colle le lien de sa photo.
    setAskPhotoUrl(true);
  };
  const [askPhotoUrl, setAskPhotoUrl] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');

  const submit = async () => {
    setError('');
    const digits = phoneRest.replace(/\D/g, '');
    if (!name.trim()) return setError('Entrez votre nom complet.');
    if (digits.length < 8 || digits.length > 12) return setError('Numéro de téléphone invalide (ex : 810000001).');
    if (!/^\d{4}$/.test(pin)) return setError('Le mot de passe doit être un code à 4 chiffres.');
    setBusy(true);
    try {
      await register({ name: name.trim(), phone: `${cc}${digits}`, pin, photo: photoUrl || photo });
      flash('Compte créé. Bienvenue !');
      go('afterAuth');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <View style={st.safe}>
      <Header title="Créer un compte" onBack={() => go('welcome')} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginVertical: 10 }}>
          <TouchableOpacity onPress={askPhoto} activeOpacity={0.8}>
            {photoUrl || photo ? (
              <Avatar photo={photoUrl || photo} name={name} size={92} />
            ) : (
              <View style={[st.photoSlot, { width: 92, height: 92, borderRadius: 46 }]}>
                <Text style={{ fontSize: 30 }}>📷</Text>
                <Text style={{ fontSize: 10, color: C.muted, fontWeight: '700' }}>Photo</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
        <Field label="Nom complet" value={name} onChangeText={setName} placeholder="Ex : Jean Mbala" />
        <Text style={ui.label}>Téléphone</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ width: 150 }}>
            <TextInput
              value={cc}
              onChangeText={setCc}
              placeholder="+243"
              keyboardType="phone-pad"
              style={[ui.input, { backgroundColor: C.goldSoft, fontWeight: '800', color: C.navy }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextInput
              value={phoneRest}
              onChangeText={setPhoneRest}
              placeholder="810000001"
              keyboardType="phone-pad"
              style={ui.input}
            />
          </View>
        </View>
        <Field
          label="Mot de passe (4 chiffres)"
          value={pin}
          onChangeText={(v) => /^\d{0,4}$/.test(v) && setPin(v)}
          placeholder="••••"
          secureTextEntry
          keyboardType="number-pad"
          maxLength={4}
        />
        {!!error && <Text style={st.error}>{error}</Text>}
        <Button title={busy ? 'Création…' : 'Créer mon compte'} kind="gold" disabled={busy} onPress={submit} />
        <TouchableOpacity onPress={() => go('login')}>
          <Text style={st.switchText}>Déjà inscrit ? Connexion</Text>
        </TouchableOpacity>
      </ScrollView>
      <PhotoUrlModal
        visible={askPhotoUrl}
        value={photoUrl}
        onChange={setPhotoUrl}
        onClose={() => setAskPhotoUrl(false)}
        onDone={() => { setPhoto(photoUrl); setAskPhotoUrl(false); }}
      />
    </View>
  );
}

function PhotoUrlModal({ visible, value, onChange, onClose, onDone }) {
  return (
    <View>
      {visible && (
        <View style={st.modalOverlay}>
          <Card>
            <Text style={ui.popupTitle}>Photo de profil</Text>
            <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18, marginBottom: 8 }}>
              Collez le lien (https) de votre photo, ou laissez vide pour utiliser vos initiales.
            </Text>
            <TextInput
              value={value}
              onChangeText={onChange}
              placeholder="https://…/ma-photo.jpg"
              autoCapitalize="none"
              style={ui.input}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <View style={{ flex: 1 }}><Button title="Annuler" kind="outline" small onPress={onClose} /></View>
              <View style={{ flex: 1 }}><Button title="Utiliser" kind="gold" small onPress={onDone} /></View>
            </View>
          </Card>
        </View>
      )}
    </View>
  );
}

// ————— Connexion : téléphone + 4 chiffres —————
export function LoginScreen({ go }) {
  const { login, flash } = useApp();
  const [cc, setCc] = useState('+243');
  const [phoneRest, setPhoneRest] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setError('');
    const digits = phoneRest.replace(/\D/g, '');
    if (digits.length < 8) return setError('Numéro de téléphone invalide.');
    if (!/^\d{4}$/.test(pin)) return setError('Entrez votre code à 4 chiffres.');
    setBusy(true);
    try {
      const user = await login(`${cc}${digits}`, pin);
      flash(`Bienvenue ${user.name.split(' ')[0]} !`);
      go('afterAuth');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <View style={st.safe}>
      <Header title="Connexion" onBack={() => go('welcome')} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={st.intro}>Entrez votre téléphone et votre code à 4 chiffres.</Text>
        <Text style={ui.label}>Téléphone</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ width: 150 }}>
            <TextInput value={cc} onChangeText={setCc} keyboardType="phone-pad" style={[ui.input, { backgroundColor: C.goldSoft, fontWeight: '800', color: C.navy }]} />
          </View>
          <View style={{ flex: 1 }}>
            <TextInput value={phoneRest} onChangeText={setPhoneRest} placeholder="810000001" keyboardType="phone-pad" style={ui.input} />
          </View>
        </View>
        <Field
          label="Code à 4 chiffres"
          value={pin}
          onChangeText={(v) => /^\d{0,4}$/.test(v) && setPin(v)}
          placeholder="••••"
          secureTextEntry
          keyboardType="number-pad"
          maxLength={4}
        />
        {!!error && <Text style={st.error}>{error}</Text>}
        <Button title={busy ? 'Connexion…' : 'Se connecter'} kind="gold" disabled={busy} onPress={submit} />
        <TouchableOpacity onPress={() => go('signup')}>
          <Text style={st.switchText}>Nouveau ici ? Créer un compte</Text>
        </TouchableOpacity>
        <Card style={{ marginTop: 22, backgroundColor: '#FBF8EF' }}>
          <Text style={{ fontWeight: '800', color: C.navy, marginBottom: 6 }}>Comptes de démonstration</Text>
          <Text style={{ fontSize: 12, color: C.ink, lineHeight: 19 }}>
            Responsable : +243 810000001 · code 2468{'\n'}Membre : +243 820000002 · code 1357
          </Text>
        </Card>
      </ScrollView>
    </View>
  );
}

// ————— Après connexion : HUB À 4 OPTIONS —————
// 1-Créer un département 2-Rejoindre (code liaison, entrée directe)
// 3-Liste de mes départements (nombre, créés/rejoints, clic=entrer)
// 4-Continuer avec le compte personnel (amis/messages hors département)
export function AfterAuthScreen({ go }) {
  const { user, myDepartments, refresh, badges } = useApp();
  useEffect(() => { refresh(); }, [refresh]);
  return (
    <View style={st.safe}>
      <Header title={`Bonjour ${user?.name?.split(' ')[0] || ''}`} right={<Text style={{ fontSize: 26 }}>👋</Text>} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
        <Text style={st.hubIntro}>Que voulez-vous faire ?</Text>

        <TouchableOpacity style={st.hubCard} activeOpacity={0.85} onPress={() => go('createDept')}>
          <Text style={st.hubNum}>1</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.hubTitle}>Créer un département</Text>
            <Text style={st.hubSub}>Vous serez Responsable N°1, code de liaison automatique</Text>
          </View>
          <Text style={st.hubArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={st.hubCard} activeOpacity={0.85} onPress={() => go('joinDept')}>
          <Text style={st.hubNum}>2</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.hubTitle}>Rejoindre un département</Text>
            <Text style={st.hubSub}>Code de liaison à 4 chiffres = entrée directe</Text>
          </View>
          <Text style={st.hubArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={st.hubCard} activeOpacity={0.85} onPress={() => go('myDepts')}>
          <Text style={st.hubNum}>3</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.hubTitle}>Mes départements ({myDepartments.count})</Text>
            <Text style={st.hubSub}>Déjà créés ou rejoints — toucher pour entrer</Text>
          </View>
          <Text style={st.hubArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[st.hubCard, { borderColor: C.gold, borderWidth: 2 }]} activeOpacity={0.85} onPress={() => go('personal')}>
          <Text style={[st.hubNum, { backgroundColor: C.gold, color: C.navyDark }]}>4</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.hubTitle}>Continuer avec le compte personnel</Text>
            <Text style={st.hubSub}>Personnes, invitations, amis, messages</Text>
          </View>
          {(badges.messages > 0 || badges.requests > 0) && (
            <View style={st.hubBadge}>
              <Text style={st.hubBadgeText}>{badges.messages + badges.requests}</Text>
            </View>
          )}
          <Text style={st.hubArrow}>›</Text>
        </TouchableOpacity>

        <Button title="Déconnexion" kind="outline" small onPress={() => go('welcome')} />
      </ScrollView>
    </View>
  );
}

// ————— Option 3 : liste de mes départements — clic = entrer —————
export function MyDepartmentsScreen({ go }) {
  const { myDepartments, refresh, refreshBadges } = useApp();
  const [busy, setBusy] = useState(false);
  useEffect(() => { refresh(); }, [refresh]);
  const enter = async (deptId) => {
    setBusy(true);
    try {
      const { api } = await import('../api');
      await api('/auth/switch-department', { method: 'POST', body: { departmentId: deptId } });
      await refresh(); refreshBadges();
      go('main');
    } catch (e) { alert(e.message); } finally { setBusy(false); }
  };
  return (
    <View style={st.safe}>
      <Header title="Mes départements" onBack={() => go('afterAuth')} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
        {myDepartments.data.length === 0 && (
          <Card><Text style={{ color: C.muted, fontSize: 13, lineHeight: 20 }}>Aucun département encore. Créez le premier (option 1) ou rejoignez-en un avec un code (option 2).</Text></Card>
        )}
        {myDepartments.data.map((d) => (
          <TouchableOpacity key={d.id} activeOpacity={0.85} onPress={() => enter(d.id)}>
            <Card style={d.current ? { borderColor: C.gold, borderWidth: 2 } : null}>
              <Row
                left={<Text style={{ fontSize: 30 }}>{d.orgType === 'église' ? '⛪' : d.orgType === 'ONG' ? '🤝' : '🏢'}</Text>}
                title={d.name}
                subtitle={`${d.organization} · ${d.relation === 'créé' ? 'créé par vous' : 'rejoint'}${d.current ? ' · actuel' : ''}`}
                right={<Text style={{ color: C.gold, fontWeight: '900', fontSize: 20 }}>›</Text>}
              />
            </Card>
          </TouchableOpacity>
        ))}
        {busy && <ActivityIndicator color={C.gold} />}
      </ScrollView>
    </View>
  );
}

// ————— Créer département (organisation, département, coordonnées, confirmation, collaborateurs) —————
export function CreateDeptScreen({ go }) {
  const { refresh, setDepartment } = useApp();
  const [organization, setOrganization] = useState('');
  const [orgType, setOrgType] = useState('église');
  const [name, setName] = useState('');
  const [contacts, setContacts] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [collaborators, setCollaborators] = useState([{ name: '', phone: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  const submit = async () => {
    setError('');
    if (!organization.trim() || !name.trim() || !contacts.trim()) return setError('Remplissez l’organisation, le département et vos coordonnées.');
    if (!/^\d{4}$/.test(confirmPin)) return setError('Confirmez avec votre code à 4 chiffres.');
    setBusy(true);
    try {
      const { api } = await import('../api');
      const data = await api('/departments', {
        method: 'POST',
        body: {
          organization: organization.trim(), orgType, name: name.trim(), contacts: contacts.trim(), confirmPin,
          collaborators: collaborators.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), phone: `${c.phone.startsWith('+') ? '' : '+243'}${c.phone.replace(/\D/g, '')}` })).filter((c) => c.phone.length > 8),
        },
      });
      setCreated(data.data);
      await refresh();
      setDepartment(data.data);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  if (created) return <WelcomeReveal organization={created.organization} departmentName={created.name} code={created.linkageCode} onDone={() => go('main')} />;

  return (
    <View style={st.safe}>
      <Header title="Créer un département" onBack={() => go('afterAuth')} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Field label="Nom de l’organisation" value={organization} onChangeText={setOrganization} placeholder="Ex : Église La Grâce" />
        <Text style={ui.label}>Type d’organisation</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {['église', 'ONG', 'entreprise'].map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setOrgType(t)}
              style={[st.typeChip, orgType === t && { backgroundColor: C.navy, borderColor: C.navy }]}
            >
              <Text style={[st.typeChipText, orgType === t && { color: C.white }]}>{t === 'église' ? '⛪ Église' : t === 'ONG' ? '🤝 ONG' : '🏢 Entreprise'}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Field label="Nom du département" value={name} onChangeText={setName} placeholder="Ex : Département Chorale" />
        <Field label="Mes coordonnées" value={contacts} onChangeText={setContacts} placeholder="Téléphone, adresse…" />
        <Field
          label="Confirmez votre code à 4 chiffres"
          value={confirmPin}
          onChangeText={(v) => /^\d{0,4}$/.test(v) && setConfirmPin(v)}
          placeholder="••••"
          secureTextEntry
          keyboardType="number-pad"
          maxLength={4}
        />
        <SectionTitle>Ajouter des collaborateurs (optionnel)</SectionTitle>
        {collaborators.map((c, i) => (
          <Card key={i}>
            <Text style={{ fontWeight: '800', color: C.navy, marginBottom: 4 }}>Collaborateur {i + 1}</Text>
            <TextInput value={c.name} onChangeText={(v) => setCollaborators((arr) => arr.map((x, j) => (j === i ? { ...x, name: v } : x)))} placeholder="Nom" style={ui.input} />
            <TextInput value={c.phone} onChangeText={(v) => setCollaborators((arr) => arr.map((x, j) => (j === i ? { ...x, phone: v } : x)))} placeholder="Téléphone +243…" keyboardType="phone-pad" style={[ui.input, { marginTop: 8 }]} />
            {collaborators.length > 1 && (
              <TouchableOpacity onPress={() => setCollaborators((arr) => arr.filter((_, j) => j !== i))}>
                <Text style={{ color: C.red, fontWeight: '700', marginTop: 8 }}>✕ Retirer</Text>
              </TouchableOpacity>
            )}
          </Card>
        ))}
        <TouchableOpacity onPress={() => setCollaborators((arr) => [...arr, { name: '', phone: '' }])}>
          <Text style={{ color: C.navy, fontWeight: '800', marginTop: 4 }}>+ Ajouter un collaborateur</Text>
        </TouchableOpacity>
        {!!error && <Text style={st.error}>{error}</Text>}
        <Button title={busy ? 'Création…' : 'Valider — obtenir le code de liaison'} kind="gold" disabled={busy} onPress={submit} />
        <Text style={{ fontSize: 11, color: C.muted, textAlign: 'center', marginTop: 4 }}>
          Vous serez Responsable N°1. Les collaborateurs seront N°2, N°3…
        </Text>
      </ScrollView>
    </View>
  );
}

// ————— Écran 3-4 secondes : organisation + Bienvenue dans le département de X —————
export function WelcomeReveal({ organization, departmentName, code, onDone }) {
  const fade = useRef(new Animated.Value(0)).current;
  // Timer stable : le timeout ne doit pas être réarmé par les re-renders.
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => doneRef.current(), 3600);
    return () => clearTimeout(t);
  }, [fade]);
  return (
    <View style={st.reveal}>
      <Animated.View style={{ alignItems: 'center', opacity: fade }}>
        <Text style={st.revealOrg}>{organization}</Text>
        <Text style={st.revealWelcome}>Bienvenue dans le département</Text>
        <Text style={st.revealDept}>« {departmentName} »</Text>
        {code ? (
          <View style={st.codeBox}>
            <Text style={{ color: C.goldSoft, fontSize: 12, letterSpacing: 1 }}>CODE DE LIAISON</Text>
            <Text style={st.codeText}>{code}</Text>
            <Text style={{ color: C.goldSoft, fontSize: 10 }}>À partager avec vos membres</Text>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

// ————— Rejoindre : taper le code = entrée directe —————
export function JoinDeptScreen({ go }) {
  const { refresh, flash } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [joined, setJoined] = useState(null);

  const lookup = async (value) => {
    const v = value.replace(/\D/g, '');
    setCode(v);
    setPreview(null); setError('');
    if (v.length !== 4) return;
    setBusy(true);
    try {
      const { api } = await import('../api');
      const data = await api(`/departments/by-code/${v}`);
      setPreview(data.data);
    } catch (e) { setError('Code inconnu. Vérifiez les 4 chiffres auprès de votre responsable.'); } finally { setBusy(false); }
  };

  const join = async () => {
    setBusy(true); setError('');
    try {
      const { api } = await import('../api');
      const data = await api('/auth/join-department', { method: 'POST', body: { linkageCode: code } });
      await refresh();
      setJoined(data.department);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  if (joined) {
    return <WelcomeReveal organization={joined.organization} departmentName={joined.name} onDone={() => go('main')} />;
  }

  return (
    <View style={st.safe}>
      <Header title="Rejoindre un département" onBack={() => go('afterAuth')} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Text style={st.intro}>Tapez le code de liaison à 4 chiffres que le responsable vous a donné.</Text>
        <View style={st.codeInputWrap}>
          <TextInput
            value={code}
            onChangeText={lookup}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="••••"
            secureTextEntry
            style={st.codeInput}
          />
        </View>
        {busy && <ActivityIndicator color={C.gold} style={{ marginTop: 12 }} />}
        {!!preview && (
          <Card style={{ marginTop: 14, borderColor: C.gold }}>
            <Text style={{ color: C.muted, fontSize: 11, letterSpacing: 1 }}>ORGANISATION</Text>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.navy }}>{preview.organization}</Text>
            <Text style={{ color: C.ink, marginTop: 2 }}>Département « {preview.name} »</Text>
            <Button title="Entrer dans ce département" kind="gold" onPress={join} />
          </Card>
        )}
        {!!error && <Text style={st.error}>{error}</Text>}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.cream },
  welcome: { flex: 1, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'space-between', padding: 30, paddingTop: 90, paddingBottom: 50 },
  logoRing: { width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(212,169,68,0.14)', borderWidth: 3, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  logoIcon: { fontSize: 52 },
  brand: { color: C.white, fontSize: 42, fontWeight: '900', letterSpacing: 10, marginTop: 24 },
  slogan: { color: C.goldSoft, fontSize: 14, textAlign: 'center', marginTop: 10, lineHeight: 21 },
  intro: { color: C.muted, fontSize: 14, lineHeight: 21, marginBottom: 8 },
  photoSlot: { backgroundColor: C.white, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  error: { color: C.red, fontWeight: '700', fontSize: 13, marginTop: 10, lineHeight: 18 },
  switchText: { color: C.navy, fontWeight: '800', textAlign: 'center', marginTop: 16, textDecorationLine: 'underline' },
  typeChip: { borderWidth: 2, borderColor: C.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.white },
  typeChipText: { fontWeight: '800', fontSize: 13, color: C.ink },
  hubIntro: { fontSize: 15, fontWeight: '800', color: C.navy, marginBottom: 10 },
  hubCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: 18, padding: 16, marginVertical: 7, gap: 12, borderWidth: 1, borderColor: C.line, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  hubNum: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.navy, color: C.white, fontWeight: '900', fontSize: 17, textAlign: 'center', lineHeight: 38, overflow: 'hidden' },
  hubTitle: { fontSize: 15, fontWeight: '800', color: C.navy },
  hubSub: { fontSize: 12, color: C.muted, marginTop: 3, lineHeight: 16 },
  hubArrow: { color: C.gold, fontSize: 24, fontWeight: '900' },
  hubBadge: { backgroundColor: C.red, minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  hubBadgeText: { color: C.white, fontSize: 12, fontWeight: '900' },
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(9,28,49,0.6)', alignItems: 'center', justifyContent: 'center', padding: 26, zIndex: 10 },
  codeInputWrap: { alignItems: 'center', marginVertical: 20 },
  codeInput: { fontSize: 44, fontWeight: '900', letterSpacing: 18, textAlign: 'center', color: C.navy, backgroundColor: C.white, borderRadius: 18, borderWidth: 2, borderColor: C.gold, width: 240, height: 90, paddingVertical: 8 },
  reveal: { flex: 1, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', padding: 30 },
  revealOrg: { color: C.gold, fontSize: 20, fontWeight: '800', textAlign: 'center', letterSpacing: 1, marginBottom: 18 },
  revealWelcome: { color: C.white, fontSize: 22, fontWeight: '700', textAlign: 'center', lineHeight: 32 },
  revealDept: { color: C.gold, fontSize: 30, fontWeight: '900', textAlign: 'center', marginTop: 6 },
  codeBox: { marginTop: 30, alignItems: 'center', borderWidth: 2, borderColor: C.gold, borderRadius: 16, padding: 16, backgroundColor: 'rgba(212,169,68,0.08)' },
  codeText: { color: C.white, fontSize: 38, fontWeight: '900', letterSpacing: 10, marginVertical: 4 },
});
