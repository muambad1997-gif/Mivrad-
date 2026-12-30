import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Avatar, Button, Card, Chip, Empty, Field, Header, Popup, Row, SectionTitle, styles as ui } from '../ui';
import { C, dateFR, money, todayISO } from '../api';
import { useApp } from '../store';

const STATUS_LABEL = { present: 'Présent', excused: 'Excusé', absent: 'Absent' };
const STATUS_COLOR = { present: C.green, excused: C.orange, absent: C.red };

// ————— ACCUEIL —————
export function HomeScreen({ go }) {
  const { user, department, members, activities, announcements, finance, isResponsible, refresh } = useApp();
  const [copied, setCopied] = useState('');
  // Données fraîches à l'ouverture de l'accueil (nouveaux membres, activités, communiqués).
  useEffect(() => { refresh(); }, [refresh]);
  const sorted = useMemo(() => [...activities].sort((a, b) => String(a.date).localeCompare(String(b.date))), [activities]);
  const nextActivity = sorted.find((a) => String(a.date) >= todayISO()) || sorted[0];

  const copy = async (text) => {
    try {
      const { Clipboard } = await import('react-native');
      await Clipboard.setString(text);
      setCopied(text); setTimeout(() => setCopied(''), 2500);
    } catch (_) { setCopied(text); }
  };
  const share = async (text) => {
    try {
      const { Share } = await import('react-native');
      await Share.share({ message: `Rejoins le département « ${department?.name} » de ${department?.organization} sur MIVRAD avec le code : ${text}` });
    } catch (_) {}
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={st.eyebrow}>{(department?.organization || '').toUpperCase()}</Text>
          <Text style={st.hello}>Bonjour {user?.name?.split(' ')[0]} 👋</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>{department?.name}</Text>
        </View>
        <Avatar photo={user?.photo} name={user?.name} size={52} />
      </View>

      <Card style={{ marginTop: 14 }}>
        <Row title="👥 Membres" subtitle={`${members.length} membre(s) enregistré(s)`} onPress={() => go('members')} last />
      </Card>
      <Card>
        <Text style={ui.popupTitle}>Prochaine activité</Text>
        {nextActivity ? (
          <>
            <Text style={{ fontSize: 16, fontWeight: '800', color: C.navy }}>{nextActivity.name}</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginTop: 3 }}>{dateFR(nextActivity.date)} · {nextActivity.place || 'lieu à préciser'}</Text>
            <Button title="Voir les activités" kind="outline" small onPress={() => go('activities')} />
          </>
        ) : (
          <Empty text="Aucune activité planifiée pour le moment." />
        )}
      </Card>
      <Card>
        <Text style={ui.popupTitle}>Derniers communiqués</Text>
        {announcements.length ? announcements.slice(0, 2).map((a) => (
          <Row key={a.id} title={a.title} subtitle={a.message?.slice(0, 70)} onPress={() => go('plus')} last={a === announcements.slice(0, 2)[1]} />
        )) : <Empty text="Aucun communiqué." />}
        {announcements.length ? <Button title="Tout voir" kind="outline" small onPress={() => go('plus')} /> : null}
      </Card>

      {isResponsible && department?.linkageCode ? (
        <Card style={{ borderColor: C.gold, borderWidth: 2 }}>
          <Text style={ui.popupTitle}>Responsable — code de liaison</Text>
          <View style={st.codeBanner}>
            <Text style={st.codeBannerText}>{department.linkageCode}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title={copied === department.linkageCode ? '✓ Copié' : 'Copier'} kind="gold" small onPress={() => copy(department.linkageCode)} /></View>
            <View style={{ flex: 1 }}><Button title="WhatsApp" kind="green" small onPress={() => share(department.linkageCode)} /></View>
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}
// Σ soldes FC/$ à partir des écritures (entrée +, sortie −).
const financeBalanceHelper = (finance) =>
  finance.map((f) => ({ currency: f.currency === 'USD' ? 'USD' : 'FC', signed: (f.kind === 'sortie' ? -1 : 1) * (Number(f.amount) || 0) }));

// ————— MEMBRES —————
export function MembersScreen({ go }) {
  const { members, user, isResponsible, refresh, flash } = useApp();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [popup, setPopup] = useState(null);
  const [nominee, setNominee] = useState(null); // { member, role }

  const filtered = members.filter((m) => m.name?.toLowerCase().includes(search.toLowerCase()));
  const meIsTarget = selected?.id === user?.id;

  // Nomination par rôle : appliquée immédiatement + alerte au membre.
  const assignRole = async (member, role) => {
    try {
      const { api } = await import('../api');
      if (role === 'membre') await api(`/members/${member.id}/revoke`, { method: 'POST', body: {} });
      else await api(`/members/${member.id}/role`, { method: 'POST', body: { role } });
      await refresh();
      setNominee(null); setSelected(null);
      flash(role === 'responsable' ? `${member.name} est maintenant Responsable.` : role === 'membre' ? `Droits de ${member.name} retirés — accès fermé immédiatement.` : `${member.name} est maintenant ${ROLE_LABELS[role]}.`);
    } catch (e) { setPopup({ title: 'Erreur', message: e.message }); }
  };

  const removeMember = async (member) => {
    try {
      const { api } = await import('../api');
      await api(`/members/${member.id}/remove`, { method: 'POST', body: {} });
      await refresh();
      setSelected(null);
      flash(`${member.name} a été retiré du département.`);
    } catch (e) { setPopup({ title: 'Erreur', message: e.message }); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Membres" />
      <View style={{ paddingHorizontal: 20 }}>
        <TextInput value={search} onChangeText={setSearch} placeholder="🔍 Rechercher un membre…" style={ui.input} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {filtered.length === 0 && <Empty text="Aucun membre trouvé. Partagez le code de liaison pour inviter des gens." />}
        {filtered.map((m) => (
          <Card key={m.id}>
            <Row
              left={<Avatar photo={m.photo} name={m.name} />}
              title={`${m.name} — N°${m.number}`}
              subtitle={roleLabel(m)}
              right={<Text style={{ color: C.gold, fontWeight: '900' }}>›</Text>}
              onPress={() => setSelected(m)}
            />
          </Card>
        ))}
      </ScrollView>

      <Popup visible={!!selected} title={selected?.name} onClose={() => setSelected(null)}>
        {selected && (
          <View>
            <Text style={{ color: C.muted, fontSize: 13, marginBottom: 4 }}>{roleLabel(selected)}</Text>
            <Text style={{ fontSize: 14, color: C.ink }}>📞 {selected.phone}</Text>
            {isResponsible && !meIsTarget && !selected.pending ? (
              <View style={{ marginTop: 12 }}>
                <Text style={ui.label}>Responsable uniquement — nomination</Text>
                <Button title="⭐ Nommer (choisir un rôle)" kind="gold" small onPress={() => { setNominee({ member: selected }); setSelected(null); }} />
                <Button title="🔒 Retirer les droits (→ Membre)" kind="outline" small onPress={() => assignRole(selected, 'membre')} />
                <Button title="🗑 Supprimer du département" kind="danger" small onPress={() => removeMember(selected)} />
              </View>
            ) : null}
          </View>
        )}
      </Popup>

      <Popup
        visible={!!nominee?.member}
        title={`Nommer ${nominee?.member?.name}`}
        message="Choisissez le rôle — appliqué immédiatement, le membre reçoit une alerte."
        onClose={() => setNominee(null)}
      >
        {nominee?.member && (
          <View>
            {[
              ['responsable', '⭐ Responsable', 'Voit tout : caisse, présences, publications, activités, nominations, suppression'],
              ['caissier', '💰 Caissier', 'Seulement la caisse : cotisations, contributions, sorties justifiées'],
              ['communicateur', '📣 Communicateur', 'Publie et modifie communiqués, crée activités et calendrier'],
              ['rappel', '🔔 Chargé de rappel', 'Voit membres et absents, envoie rappels, fait les présences'],
              ['membre', '👤 Membre', 'Voit département, communiqués, activités, rapports — caisse cachée'],
            ].map(([role, label, desc]) => (
              <TouchableOpacity
                key={role}
                onPress={() => assignRole(nominee.member, role)}
                style={[st.roleOption, nominee.member.deptRole === role && { borderColor: C.gold, borderWidth: 2 }]}
              >
                <Text style={{ fontWeight: '800', color: C.navy, fontSize: 14 }}>{label}</Text>
                <Text style={{ fontSize: 11, color: C.muted, marginTop: 2, lineHeight: 15 }}>{desc}</Text>
              </TouchableOpacity>
            ))}
            <Button title="Annuler" kind="outline" small onPress={() => setNominee(null)} />
          </View>
        )}
      </Popup>
    </View>
  );
}
const ROLE_LABELS = { responsable: 'Responsable', caissier: 'Caissier', communicateur: 'Communicateur', rappel: 'Chargé de rappel', membre: 'Membre' };
const roleLabel = (m) => m.pending ? `Collaborateur (à inviter)` : ROLE_LABELS[m.deptRole] || (m.role === 'responsible' ? 'Responsable' : `Membre N°${m.number}`);

// ————— ACTIVITÉS —————
export function ActivitiesScreen({ go }) {
  const { activities, attendance, members, canAttendance, can, isResponsible, refresh, flash } = useApp();
  const [creating, setCreating] = useState(false);
  const [remindFor, setRemindFor] = useState(null);
  const [remindText, setRemindText] = useState('');
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [place, setPlace] = useState('');
  const [selected, setSelected] = useState(null);
  const [checks, setChecks] = useState({});
  const [statuses, setStatuses] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [claimFor, setClaimFor] = useState(null);
  const [claimText, setClaimText] = useState('');

  const openActivity = (activity) => {
    setSelected(activity);
    // « Qui a travaillé » : tous les membres cochables ; présences ensuite.
    const prev = attendance.find((a) => a.activity === activity.name && a.date === activity.date);
    const initialChecks = {};
    const initialStatuses = {};
    for (const m of members) {
      const entry = prev?.entries?.find((e) => Number(e.memberId) === Number(m.id));
      if (entry) {
        initialChecks[m.id] = entry.status === 'present';
        initialStatuses[m.id] = entry.status;
      } else {
        initialChecks[m.id] = false;
        initialStatuses[m.id] = null;
      }
    }
    setChecks(initialChecks);
    setStatuses(initialStatuses);
  };

  const saveWorkers = () => {
    flash('Qui a travaillé sauvegardé. Passez maintenant aux présences.');
  };

  const saveAttendance = async () => {
    setBusy(true); setError('');
    try {
      const { api } = await import('../api');
      const entries = members.map((m) => ({
        memberId: m.id,
        status: statuses[m.id] || (checks[m.id] ? 'present' : null),
      })).filter((e) => e.status);
      if (!entries.length) throw new Error('Cochez au moins un membre (Présent / Excusé / Absent).');
      await api('/attendance', { method: 'POST', body: { activity: selected.name, date: selected.date, entries } });
      // Alertes selon statut : Félicitations / Alerte absent / Excuse enregistrée.
      const praise = entries.filter((e) => e.status === 'present').length;
      const absents = entries.filter((e) => e.status === 'absent').length;
      const excused = entries.filter((e) => e.status === 'excused').length;
      flash(`Présences enregistrées ✅ Félicitations aux ${praise} présent(s), alerte pour ${absents} absent(s), excuse enregistrée pour ${excused}.`);
      await refresh();
      setSelected(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const createActivity = async () => {
    setBusy(true); setError('');
    try {
      const { api } = await import('../api');
      await api('/activities', { method: 'POST', body: { name: name.trim(), date, place: place.trim() } });
      flash('Activité créée.');
      setCreating(false); setName(''); setPlace(''); setDate(todayISO());
      await refresh();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const sendClaim = async () => {
    try {
      const { api } = await import('../api');
      await api('/reclamations', { method: 'POST', body: { kind: 'reclamation', message: `Erreur sur « ${claimFor.name} » (${dateFR(claimFor.date)}) : ${claimText}` } });
      setClaimFor(null); setClaimText('');
      flash('Réclamation envoyée. Les responsables vont corriger.');
    } catch (e) { setError(e.message); }
  };

  if (creating) {
    return (
      <View style={{ flex: 1 }}>
        <Header title="Nouvelle activité" onBack={() => setCreating(false)} />
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Field label="Nom (ex : Répétition, Prière)" value={name} onChangeText={setName} placeholder="Répétition" />
          <Field label="Date" value={date} onChangeText={setDate} placeholder="2026-01-15" />
          <Field label="Lieu" value={place} onChangeText={setPlace} placeholder="Salle principale" />
          {!!error && <Text style={st.errorText}>{error}</Text>}
          <Button title="Créer l’activité" kind="gold" disabled={busy} onPress={createActivity} />
        </ScrollView>
      </View>
    );
  }

  const sendReminder = async () => {
    try {
      const { api } = await import('../api');
      await api('/reminders', { method: 'POST', body: { message: `${remindFor.name} — ${remindText}` } });
      setRemindFor(null); setRemindText('');
      flash('Rappel envoyé — alerte à tous les membres.');
    } catch (e) { flash(e.message); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Activités" right={canAttendance ? <TouchableOpacity onPress={() => setCreating(true)}><Text style={{ color: C.gold, fontSize: 26, fontWeight: '900' }}>＋</Text></TouchableOpacity> : null} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {activities.length === 0 && <Empty text="Aucune activité. Touchez ＋ pour en créer une." />}
        {[...activities].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((a) => (
          <Card key={a.id}>
            <Row
              title={a.name}
              subtitle={`${dateFR(a.date)} · ${a.place || 'lieu à préciser'}`}
              right={<Text style={{ color: C.gold, fontWeight: '900' }}>›</Text>}
              onPress={() => canAttendance && openActivity(a)}
            />
            {canAttendance && <Text style={{ fontSize: 11, color: C.muted, marginTop: -4 }}>Touchez pour gérer présences</Text>}
            {can('remind') && (
              <TouchableOpacity onPress={() => setRemindFor(a)}>
                <Text style={st.claimLink}>🔔 Envoyer un rappel à tous</Text>
              </TouchableOpacity>
            )}
          </Card>
        ))}
      </ScrollView>

      <Popup visible={!!remindFor} title={`Rappel — ${remindFor?.name}`} message="Le rappel part comme alerte à tous les membres du département." onClose={() => setRemindFor(null)}>
        <TextInput value={remindText} onChangeText={setRemindText} placeholder="Ex : soyez ponctuels, apportez vos frais…" multiline style={[ui.input, { height: 90 }]} />
        <Button title="🔔 Envoyer le rappel" kind="gold" onPress={sendReminder} />
      </Popup>

      <Popup visible={!!selected} title={selected?.name} message={selected ? `${dateFR(selected.date)} · ${selected.place || ''}` : ''} onClose={() => setSelected(null)}>
        {selected && (
          <ScrollView style={{ maxHeight: 420 }}>
            <SectionTitle>1. Qui a travaillé ? (cochez tous les membres)</SectionTitle>
            {members.map((m) => (
              <Row key={m.id}
                left={<TouchableOpacity onPress={() => setChecks((c) => ({ ...c, [m.id]: !c[m.id] }))}><Text style={{ fontSize: 22 }}>{checks[m.id] ? '☑️' : '⬜'}</Text></TouchableOpacity>}
                title={m.name}
                subtitle={STATUS_LABEL[statuses[m.id]] || ''}
              />
            ))}
            <Button title="Sauvegarder les travailleurs" kind="outline" small onPress={saveWorkers} />
            <SectionTitle>2. Présences : Présent / Excusé / Absent</SectionTitle>
            {members.map((m) => (
              <View key={m.id} style={{ marginBottom: 8 }}>
                <Text style={{ fontWeight: '700', fontSize: 13, color: C.ink }}>{m.name}</Text>
                <View style={{ flexDirection: 'row', marginTop: 4 }}>
                  {['present', 'excused', 'absent'].map((s) => (
                    <Chip key={s} label={STATUS_LABEL[s]} active={statuses[m.id] === s} color={STATUS_COLOR[s]} onPress={() => {
                      setStatuses((prev) => ({ ...prev, [m.id]: prev[m.id] === s ? null : s }));
                      setChecks((c) => ({ ...c, [m.id]: s === 'present' }));
                    }} />
                  ))}
                </View>
              </View>
            ))}
            {!!error && <Text style={st.errorText}>{error}</Text>}
            <Button title={busy ? 'Enregistrement…' : 'Enregistrer les présences'} kind="gold" disabled={busy} onPress={saveAttendance} />
            <TouchableOpacity onPress={() => { setClaimFor(selected); setSelected(null); }}>
              <Text style={st.claimLink}>⚠️ Réclamer si erreur</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </Popup>

      <Popup visible={!!claimFor} title="Réclamer une correction" message="Expliquez l'erreur aux responsables (ex : j'étais présent, erreur de coche)." onClose={() => setClaimFor(null)}>
        <TextInput value={claimText} onChangeText={setClaimText} placeholder="Votre message…" multiline style={[ui.input, { height: 90 }]} />
        <Button title="Envoyer la réclamation" kind="gold" onPress={sendClaim} />
      </Popup>
    </View>
  );
}

// ————— CALENDRIER —————
export function CalendarScreen({ go }) {
  const { activities, attendance, members, canAttendance, refresh, flash } = useApp();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selectedDate, setSelectedDate] = useState(null);
  const [fillMode, setFillMode] = useState(null); // { date } remplir en retard
  const [fillName, setFillName] = useState('');
  const [fillPlace, setFillPlace] = useState('');
  const [fillStatuses, setFillStatuses] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const firstDay = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7; // lundi = 0
  const iso = (day) => `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const byDate = useMemo(() => {
    const map = {};
    for (const a of activities) { (map[String(a.date).slice(0, 10)] ||= []).push(a); }
    return map;
  }, [activities]);
  const today = todayISO();

  const shift = (delta) => setCursor((c) => {
    const d = new Date(c.y, c.m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  const openDate = (day) => {
    const dateStr = iso(day);
    setSelectedDate(dateStr);
  };

  const saveRetroFill = async () => {
    setBusy(true); setError('');
    try {
      const { api } = await import('../api');
      const created = await api('/activities', { method: 'POST', body: { name: fillName.trim(), date: fillMode.date, place: fillPlace.trim() } });
      const entries = members.map((m) => ({ memberId: m.id, status: fillStatuses[m.id] || null })).filter((e) => e.status);
      if (entries.length) {
        await api('/attendance', { method: 'POST', body: { activity: fillName.trim(), date: fillMode.date, entries } });
      }
      flash('Activité passée enregistrée avec présences.');
      setFillMode(null); setFillName(''); setFillPlace(''); setFillStatuses({});
      await refresh();
      setSelectedDate(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const dayCells = [];
  for (let i = 0; i < firstDay; i++) dayCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) dayCells.push(d);

  const selActivities = selectedDate ? (byDate[selectedDate] || []) : [];
  const selPast = selectedDate && selectedDate < today;
  const selFuture = selectedDate && selectedDate > today;

  return (
    <View style={{ flex: 1 }}>
      <Header title="Calendrier" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <TouchableOpacity onPress={() => shift(-1)}><Text style={st.monthArrow}>‹</Text></TouchableOpacity>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.navy }}>{monthNames[cursor.m]} {cursor.y}</Text>
            <TouchableOpacity onPress={() => shift(1)}><Text style={st.monthArrow}>›</Text></TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <Text key={i} style={st.dayHead}>{d}</Text>)}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {dayCells.map((day, i) => {
              if (!day) return <View key={`e${i}`} style={st.dayCell} />;
              const dateStr = iso(day);
              const has = !!byDate[dateStr];
              const isToday = dateStr === today;
              return (
                <TouchableOpacity key={dateStr} onPress={() => openDate(day)} style={st.dayCell}>
                  <View style={[st.dayInner, has && { backgroundColor: C.gold }, isToday && !has && { backgroundColor: C.navy }]}>
                    <Text style={[st.dayText, (has || isToday) && { color: C.white, fontWeight: '900' }]}>{day}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>
        <Text style={{ fontSize: 12, color: C.muted, textAlign: 'center', marginTop: 6 }}>
          🟡 jour d'activité · touchez une date pour voir, remplir en retard ou créer
        </Text>

        {selectedDate && (
          <Card style={{ marginTop: 14, borderColor: C.gold, borderWidth: 2 }}>
            <Text style={ui.popupTitle}>{dateFR(selectedDate)}</Text>
            {selActivities.length ? (
              selActivities.map((a) => {
                const sheet = attendance.find((x) => x.activity === a.name && x.date === a.date);
                return (
                  <View key={a.id} style={{ marginBottom: 10 }}>
                    <Text style={{ fontWeight: '800', color: C.navy, fontSize: 15 }}>{a.name} — {a.place || ''}</Text>
                    {sheet?.entries?.length ? sheet.entries.map((e) => {
                      const m = members.find((x) => x.id === e.memberId);
                      return <Text key={e.memberId} style={{ fontSize: 13, color: STATUS_COLOR[e.status] }}>• {m?.name || `Membre #${e.memberId}`} : {STATUS_LABEL[e.status]}</Text>;
                    }) : <Text style={{ fontSize: 12, color: C.muted }}>Présences non enregistrées</Text>}
                  </View>
                );
              })
            ) : selPast && canAttendance ? (
              <>
                <Text style={{ color: C.muted, fontSize: 13 }}>Date passée sans activité — remplir en retard :</Text>
                <Field label="Nom de l’activité" value={fillName} onChangeText={setFillName} placeholder="Répétition" />
                <Field label="Lieu" value={fillPlace} onChangeText={setFillPlace} placeholder="Salle…" />
                {members.map((m) => (
                  <View key={m.id} style={{ marginBottom: 6 }}>
                    <Text style={{ fontWeight: '700', fontSize: 13 }}>{m.name}</Text>
                    <View style={{ flexDirection: 'row', marginTop: 3 }}>
                      {['present', 'excused', 'absent'].map((s) => (
                        <Chip key={s} label={STATUS_LABEL[s]} active={fillStatuses[m.id] === s} color={STATUS_COLOR[s]} onPress={() => setFillStatuses((p) => ({ ...p, [m.id]: p[m.id] === s ? null : s }))} />
                      ))}
                    </View>
                  </View>
                ))}
                {!!error && <Text style={st.errorText}>{error}</Text>}
                <Button title={busy ? 'Enregistrement…' : 'Enregistrer en retard'} kind="gold" disabled={busy || !fillName.trim()} onPress={saveRetroFill} />
              </>
            ) : selPast ? (
              <Text style={{ color: C.muted, fontSize: 13 }}>Activité passée non enregistrée.</Text>
            ) : (
              <>
                <Text style={{ color: C.muted, fontSize: 13 }}>Date future — créez l’activité :</Text>
                <Field label="Nom" value={fillName} onChangeText={setFillName} placeholder="Répétition" />
                <Field label="Lieu" value={fillPlace} onChangeText={setFillPlace} placeholder="Lieu…" />
                {!!error && <Text style={st.errorText}>{error}</Text>}
                <Button title="Créer l’activité" kind="gold" disabled={busy || !fillName.trim()} onPress={async () => {
                  setBusy(true); setError('');
                  try {
                    const { api } = await import('../api');
                    await api('/activities', { method: 'POST', body: { name: fillName.trim(), date: selectedDate, place: fillPlace.trim() } });
                    flash('Activité créée au calendrier.');
                    setFillName(''); setFillPlace(''); setSelectedDate(null);
                    await refresh();
                  } catch (e) { setError(e.message); } finally { setBusy(false); }
                }} />
              </>
            )}
            <Button title="Fermer" kind="outline" small onPress={() => setSelectedDate(null)} />
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

// ————— FINANCES : Caisse / Cotisation / Contribution + Sorties —————
export function FinanceScreen({ go }) {
  const { finance, members, canFinance, canSeeFinance, refresh, flash } = useApp();
  const [tab, setTab] = useState('caisse');
  const [memberId, setMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('FC');
  const [justification, setJustification] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const balances = useMemo(() => {
    const b = { FC: 0, USD: 0 };
    for (const f of finance) {
      const cur = f.currency === 'USD' ? 'USD' : 'FC';
      b[cur] += (f.kind === 'sortie' ? -1 : 1) * (Number(f.amount) || 0);
    }
    return b;
  }, [finance]);

  const save = async () => {
    setError('');
    const value = Number(amount.replace(',', '.'));
    if (!value || value <= 0) return setError('Entrez un montant valide.');
    if (tab === 'sortie' && !justification.trim()) return setError('La justification est obligatoire pour une sortie.');
    setBusy(true);
    try {
      const { api } = await import('../api');
      await api('/finance', {
        method: 'POST',
        body: {
          kind: tab,
          memberId: memberId ? Number(memberId) : undefined,
          amount: value,
          currency,
          date: todayISO(),
          justification: justification.trim() || undefined,
        },
      });
      flash(`Enregistré : ${money(value, currency)} (${tab}). La personne concernée reçoit l'alerte montant/date.`);
      setAmount(''); setMemberId(''); setJustification('');
      await refresh();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  // Membre simple : caisse cachée complètement.
  if (!canSeeFinance) {
    return (
      <View style={{ flex: 1 }}>
        <Header title="Finances" />
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Card>
            <Text style={{ fontSize: 44, textAlign: 'center' }}>🔒</Text>
            <Text style={{ textAlign: 'center', color: C.muted, fontSize: 14, lineHeight: 22, marginTop: 8 }}>
              La caisse est visible uniquement par le Responsable et le Caissier.{'\n'}Vous pouvez consulter les communiqués, activités et rapports.
            </Text>
          </Card>
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <Header title="Finances" />
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap' }}>
        {canFinance ? [['caisse', '🏦 Caisse'], ['cotisation', '💰 Cotisation'], ['contribution', '🎁 Contribution'], ['sortie', '📤 Sortie']].map(([k, label]) => (
          <Chip key={k} label={label} active={tab === k} color={k === 'sortie' ? C.red : C.navy} onPress={() => setTab(k)} />
        )) : null}
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Card style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: C.muted, letterSpacing: 1 }}>SOLDE FC</Text>
            <Text style={{ fontSize: 20, fontWeight: '900', color: balances.FC >= 0 ? C.green : C.red }}>{money(balances.FC, 'FC')}</Text>
          </View>
          <View style={{ width: 1, backgroundColor: C.line }} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: C.muted, letterSpacing: 1 }}>SOLDE $</Text>
            <Text style={{ fontSize: 20, fontWeight: '900', color: balances.USD >= 0 ? C.green : C.red }}>{money(balances.USD, '$')}</Text>
          </View>
        </Card>

        {canFinance ? (
          <Card>
            <Text style={ui.popupTitle}>{tab === 'sortie' ? 'Sortie d’argent' : `Nouvelle ${tab === 'caisse' ? 'caisse' : tab}`}</Text>
            {tab !== 'sortie' && (
              <>
                <Text style={ui.label}>Pour quel membre ?</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {members.map((m) => (
                    <Chip key={m.id} label={m.name.split(' ')[0]} active={memberId === String(m.id)} onPress={() => setMemberId(String(m.id))} />
                  ))}
                </View>
              </>
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Field label="Montant" value={amount} onChangeText={setAmount} placeholder="5000" keyboardType="numeric" />
              </View>
              <View style={{ width: 90 }}>
                <Text style={ui.label}>Devise</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {['FC', 'USD'].map((cur) => (
                    <Chip key={cur} label={cur} active={currency === cur} onPress={() => setCurrency(cur)} />
                  ))}
                </View>
              </View>
            </View>
            {tab === 'sortie' && (
              <Field label="Justification (obligatoire)" value={justification} onChangeText={setJustification} placeholder="Ex : achat eau, transport…" />
            )}
            {!!error && <Text style={st.errorText}>{error}</Text>}
            <Button title={busy ? 'Enregistrement…' : tab === 'sortie' ? 'Enregistrer la sortie' : 'Enregistrer'} kind={tab === 'sortie' ? 'danger' : 'gold'} disabled={busy} onPress={save} />
          </Card>
        ) : (
          <Card><Text style={{ color: C.muted, fontSize: 13 }}>Vous consultez la caisse (lecture). Seuls le Responsable et le Caissier enregistrent les mouvements.</Text></Card>
        )}

        <SectionTitle>Historique</SectionTitle>
        {finance.length === 0 && <Empty text="Aucune opération encore enregistrée." />}
        {[...finance].sort((a, b) => Number(b.id) - Number(a.id)).map((f) => (
          <Card key={f.id}>
            <Row
              title={`${f.kind === 'sortie' ? '📤' : '📥'} ${money(f.amount, f.currency)}`}
              subtitle={`${f.kind === 'sortie' ? 'Sortie' : f.kind} · ${dateFR(f.date)}${f.justification ? ` · ${f.justification}` : ''}${f.memberId ? ` · ${members.find((m) => m.id === f.memberId)?.name || ''}` : ''}`}
              right={<Text style={{ fontWeight: '900', color: f.kind === 'sortie' ? C.red : C.green }}>{f.kind === 'sortie' ? '−' : '+'}</Text>}
            />
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  roleOption: { borderWidth: 1.5, borderColor: C.line, borderRadius: 14, padding: 12, marginVertical: 6, backgroundColor: C.white },
  eyebrow: { fontSize: 10, letterSpacing: 2, color: C.gold, fontWeight: '800' },
  hello: { fontSize: 22, fontWeight: '900', color: C.navy, marginTop: 2 },
  codeBanner: { backgroundColor: C.navy, borderRadius: 14, alignItems: 'center', paddingVertical: 12, marginVertical: 10 },
  codeBannerText: { color: C.white, fontSize: 30, fontWeight: '900', letterSpacing: 10 },
  monthArrow: { fontSize: 30, color: C.navy, fontWeight: '700', paddingHorizontal: 14 },
  dayHead: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 11, fontWeight: '800', color: C.muted, paddingVertical: 6 },
  dayCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 },
  dayInner: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 13, color: C.ink },
  errorText: { color: C.red, fontWeight: '700', fontSize: 13, marginVertical: 6, lineHeight: 18 },
  claimLink: { color: C.orange, fontWeight: '800', textAlign: 'center', marginTop: 10, textDecorationLine: 'underline' },
});
