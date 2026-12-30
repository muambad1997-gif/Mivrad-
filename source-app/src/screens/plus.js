import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Avatar, Button, Card, Chip, Empty, Field, Header, Popup, Row, SectionTitle, styles as ui } from '../ui';
import { C, REACTIONS, REACTION_LABELS, dateFR, todayISO } from '../api';
import { useApp } from '../store';

// ————— Écran « Plus » : onglets Rapports / Communiqués / Alertes / Profil —————
export function PlusScreen({ tab, setTab, onOpenPersonal }) {
  return (
    <View style={{ flex: 1 }}>
      <Header title="Plus" />
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap' }}>
        {[['rapports', '📊 Rapports'], ['communiques', '📣 Communiqués'], ['alertes', '🔔 Alertes'], ['profil', '👤 Profil']].map(([k, label]) => (
          <Chip key={k} label={label} active={tab === k} onPress={() => setTab(k)} />
        ))}
      </View>
      {tab === 'rapports' && <ReportsTab />}
      {tab === 'communiques' && <AnnouncementsTab />}
      {tab === 'alertes' && <AlertsTab />}
      {tab === 'profil' && <ProfileTab onOpenPersonal={onOpenPersonal} />}
    </View>
  );
}

// ————— RAPPORTS : Mensuel / Trimestriel / Annuel, tableau Présent/Excusé/Absent/%, PDF, WhatsApp —————
function ReportsTab() {
  const { attendance, members } = useApp();
  const [period, setPeriod] = useState('mensuel');
  const [popup, setPopup] = useState(null);

  const periodStart = useMemo(() => {
    const now = new Date();
    if (period === 'mensuel') return new Date(now.getFullYear(), now.getMonth(), 1);
    if (period === 'trimestriel') return new Date(now.getFullYear(), now.getMonth() - 2, 1);
    return new Date(now.getFullYear(), 0, 1);
  }, [period]);

  const rows = useMemo(() => {
    return members.map((m) => {
      let present = 0, excused = 0, absent = 0;
      for (const sheet of attendance) {
        if (new Date(`${String(sheet.date).slice(0, 10)}T12:00:00`) < periodStart) continue;
        const entry = (sheet.entries || []).find((e) => Number(e.memberId) === Number(m.id));
        if (!entry) continue;
        if (entry.status === 'present') present++;
        else if (entry.status === 'excused') excused++;
        else if (entry.status === 'absent') absent++;
      }
      const total = present + excused + absent;
      const pct = total ? Math.round((present / total) * 100) : 0;
      return { member: m, present, excused, absent, total, pct };
    });
  }, [attendance, members, periodStart]);

  const buildReport = () => {
    const lines = [
      `RAPPORT ${period.toUpperCase()} MIVRAD — ${new Date().toLocaleDateString('fr-FR')}`,
      `Membre | Présent | Excusé | Absent | %`,
      ...rows.map((r) => `${r.member.name} | ${r.present} | ${r.excused} | ${r.absent} | ${r.pct}%`),
    ];
    return lines.join('\n');
  };

  const openPdf = async () => {
    // Impression PDF : la fenêtre d'impression du système permet « Enregistrer en PDF ».
    try {
      const { Print } = await import('expo-print');
      const html = `<html><body style="font-family:sans-serif">
        <h1 style="color:#0E2A47">MIVRAD — Rapport ${period}</h1>
        <h3>${new Date().toLocaleDateString('fr-FR')}</h3>
        <table border="1" cellpadding="6" style="border-collapse:collapse;width:100%">
          <tr style="background:#0E2A47;color:#fff"><th>Membre</th><th>Présent</th><th>Excusé</th><th>Absent</th><th>%</th></tr>
          ${rows.map((r) => `<tr><td>${r.member.name}</td><td>${r.present}</td><td>${r.excused}</td><td>${r.absent}</td><td>${r.pct}%</td></tr>`).join('')}
        </table></body></html>`;
      await Print.printToFileAsync({ html });
      setPopup({ title: 'PDF généré', message: 'Le rapport PDF a été créé. Il est disponible dans les fichiers de votre appareil.' });
    } catch (e) {
      setPopup({ title: 'Rapport', message: buildReport() });
    }
  };

  const shareWhatsapp = async () => {
    try {
      const { Share } = await import('react-native');
      await Share.share({ message: buildReport() });
    } catch (_) {}
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row' }}>
        {['mensuel', 'trimestriel', 'annuel'].map((p) => (
          <Chip key={p} label={p.charAt(0).toUpperCase() + p.slice(1)} active={period === p} onPress={() => setPeriod(p)} />
        ))}
      </View>
      <Card>
        <View style={{ flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: C.navy }}>
          <Text style={[st.th, { flex: 2 }]}>Membre</Text>
          <Text style={st.th}>Présent</Text>
          <Text style={st.th}>Excusé</Text>
          <Text style={st.th}>Absent</Text>
          <Text style={st.th}>%</Text>
        </View>
        {rows.map((r, i) => (
          <View key={r.member.id} style={[st.tr, i % 2 && { backgroundColor: '#FBF9F3' }]}>
            <Text style={[st.td, { flex: 2, fontWeight: '700' }]} numberOfLines={1}>{r.member.name}</Text>
            <Text style={[st.td, { color: C.green }]}>{r.present}</Text>
            <Text style={[st.td, { color: C.orange }]}>{r.excused}</Text>
            <Text style={[st.td, { color: C.red }]}>{r.absent}</Text>
            <Text style={[st.td, { fontWeight: '900', color: C.navy }]}>{r.pct}%</Text>
          </View>
        ))}
        {rows.length === 0 && <Empty text="Aucun membre à afficher." />}
      </Card>
      <Button title="📄 Générer le PDF" kind="gold" onPress={openPdf} />
      <Button title="💬 Partager sur WhatsApp" kind="green" onPress={shareWhatsapp} />
      <Popup visible={!!popup} title={popup?.title} message={popup?.message} onClose={() => setPopup(null)} />
    </ScrollView>
  );
}

// ————— COMMUNIQUÉS : responsable envoie, tous réagissent, responsable voit —————
function AnnouncementsTab() {
  const { announcements, can, user, refresh, flash } = useApp();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const react = async (announcement, reaction) => {
    try {
      const { api } = await import('../api');
      await api(`/announcements/${announcement.id}/reactions`, { method: 'POST', body: { reaction } });
      flash('Réaction envoyée.');
      await refresh();
    } catch (e) { setError(e.message); }
  };
  const sendComment = async () => {
    if (!comment.trim()) return;
    try {
      const { api } = await import('../api');
      await api(`/announcements/${selected.id}/reactions`, { method: 'POST', body: { comment: comment.trim() } });
      setComment('');
      flash('Commentaire envoyé.');
      await refresh();
    } catch (e) { setError(e.message); }
  };
  const publish = async () => {
    setError('');
    if (!title.trim() || !message.trim()) return setError('Titre et message obligatoires.');
    setBusy(true);
    try {
      const { api } = await import('../api');
      await api('/announcements', { method: 'POST', body: { title: title.trim(), message: message.trim(), date: todayISO() } });
      flash('Communiqué publié — tous les membres reçoivent l’alerte.');
      setCreating(false); setTitle(''); setMessage('');
      await refresh();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1 }}>
      {can('publish') && !creating && (
        <View style={{ paddingHorizontal: 20 }}>
          <Button title="＋ Nouveau communiqué" kind="gold" small onPress={() => setCreating(true)} />
        </View>
      )}
      {creating ? (
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Field label="Titre" value={title} onChangeText={setTitle} placeholder="Réunion importante" />
          <Field label="Message" value={message} onChangeText={setMessage} placeholder="Votre message aux membres…" multiline />
          {!!error && <Text style={st.err}>{error}</Text>}
          <Button title={busy ? 'Publication…' : 'Publier (alerte à tous)'} kind="gold" disabled={busy} onPress={publish} />
          <Button title="Annuler" kind="outline" small onPress={() => setCreating(false)} />
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          {announcements.length === 0 && <Empty text="Aucun communiqué pour le moment." />}
          {announcements.map((a) => {
            const mine = a.reactions?.[user?.id];
            const count = Object.keys(a.reactions || {}).length;
            return (
              <Card key={a.id}>
                <Row title={a.title} subtitle={a.message} right={count ? <Text style={{ fontWeight: '800', color: C.gold }}>{count} ✔</Text> : null} onPress={() => setSelected(a)} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
                  {REACTIONS.map((r) => (
                    <Chip key={r.key} label={`${r.icon}`} active={mine?.reaction === r.key} onPress={() => react(a, r.key)} />
                  ))}
                </View>
                {mine?.reaction && <Text style={{ fontSize: 11, color: C.green, fontWeight: '700' }}>Vous : {REACTION_LABELS[mine.reaction]}</Text>}
              </Card>
            );
          })}
        </ScrollView>
      )}

      <Popup visible={!!selected} title={selected?.title} onClose={() => setSelected(null)}>
        {selected && (
          <ScrollView style={{ maxHeight: 440 }}>
            <Text style={{ fontSize: 14, color: C.ink, lineHeight: 21 }}>{selected.message}</Text>
            <Text style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{dateFR(selected.date)}</Text>
            <Text style={ui.label}>Votre commentaire</Text>
            <TextInput value={comment} onChangeText={setComment} placeholder="Écrire un commentaire…" style={ui.input} />
            <Button title="Envoyer le commentaire" kind="outline" small onPress={sendComment} />
            {can('publish') && (
              <>
                <SectionTitle>Réponses des membres</SectionTitle>
                {Object.entries(selected.reactions || {}).length === 0 && <Text style={{ color: C.muted, fontSize: 13 }}>Aucune réaction pour l'instant.</Text>}
                {Object.entries(selected.reactions || {}).map(([uid, r]) => {
                  const member = [{ id: user?.id, name: user?.name }, ...[]].find((x) => x.id === uid)?.name;
                  return (
                    <Row key={uid} title={member || `Membre #${uid}`} subtitle={`${REACTION_LABELS[r.reaction] || ''}${r.comment ? ` — « ${r.comment} »` : ''}`} last />
                  );
                })}
              </>
            )}
            {!!error && <Text style={st.err}>{error}</Text>}
          </ScrollView>
        )}
      </Popup>
    </View>
  );
}

// ————— ALERTES (badge disparaît à la lecture) —————
function AlertsTab() {
  const { alerts, user, isResponsible, refresh, flash, refreshBadges } = useApp();
  const [ackPopup, setAckPopup] = useState(null);
  const acknowledge = async (alertId, answer) => {
    try {
      const { api } = await import('../api');
      await api(`/alerts/${alertId}/acknowledge`, { method: 'POST', body: { answer } });
      setAckPopup(null);
      flash(answer === 'accepte' ? "J'accepte — vous êtes Responsable !" : 'Merci envoyé.');
      await refresh();
    } catch (e) { flash(e.message); }
  };
  // Ouvrir les alertes = les marquer lues → badge Plus disparaît.
  useEffect(() => {
    (async () => {
      try {
        const { api } = await import('../api');
        await api('/alerts/read', { method: 'POST', body: {} });
        refreshBadges();
      } catch (_) {}
    })();
  }, [refreshBadges]);
  const ICONS = { finance: '💰', nomination: '⭐', reaction: '💬', reclamation: '⚠️', presence: '✅', rappel: '🔔' };
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      {alerts.length === 0 && <Empty text="Aucune alerte. Les présences, finances, nominations et communiqués apparaîtront ici." />}
      {alerts.map((a) => (
        <Card key={a.id}>
          <Row
            left={<Text style={{ fontSize: 26 }}>{ICONS[a.kind] || '🔔'}</Text>}
            title={a.title}
            subtitle={`${a.message}${a.date ? ` · ${a.date}` : ''}`}
          />
          {a.kind === 'nomination' && Number(a.nomineeId) === Number(user?.id) && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <View style={{ flex: 1 }}><Button title="Merci je suis content 😊" kind="outline" small onPress={() => acknowledge(a.id, 'merci')} /></View>
              <View style={{ flex: 1 }}><Button title="J'accepte ✅" kind="gold" small onPress={() => acknowledge(a.id, 'accepte')} /></View>
            </View>
          )}
          {isResponsible && a.kind === 'reclamation' && (
            <Text style={{ color: C.orange, fontSize: 12, fontWeight: '700', marginTop: 4 }}>Réclamation à corriger dans Activités → présences.</Text>
          )}
        </Card>
      ))}
      <Popup visible={!!ackPopup} title={ackPopup?.title} onClose={() => setAckPopup(null)} />
    </ScrollView>
  );
}

// ————— PROFIL —————
function ProfileTab({ onOpenPersonal }) {
  const { user, department, deptRole, logout, refresh, flash } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [photoUrl, setPhotoUrl] = useState(user?.photo || '');
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null);

  const save = async () => {
    setBusy(true);
    try {
      const { api } = await import('../api');
      await api('/auth/me', { method: 'PATCH', body: { name: name.trim(), photo: photoUrl } });
      await refresh();
      setEditing(false);
      flash('Profil mis à jour.');
    } catch (e) { setPopup({ title: 'Erreur', message: e.message }); } finally { setBusy(false); }
  };

  const leave = async () => {
    try {
      const { api } = await import('../api');
      await api('/auth/leave-department', { method: 'POST', body: {} });
      await refresh();
      flash('Vous avez quitté le département. Vous pouvez rejoindre un autre code.');
    } catch (e) { setPopup({ title: 'Information', message: e.message }); }
  };

  const ROLE_LABELS = { responsable: '⭐ Responsable', caissier: '💰 Caissier', communicateur: '📣 Communicateur', rappel: '🔔 Chargé de rappel', membre: '👤 Membre' };
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <Card style={{ alignItems: 'center' }}>
        <Avatar photo={user?.photo} name={user?.name} size={96} />
        <Text style={{ fontSize: 20, fontWeight: '900', color: C.navy, marginTop: 10 }}>{user?.name}</Text>
        <Text style={{ color: C.muted, fontSize: 14, marginTop: 2 }}>📞 {user?.phone}</Text>
        <View style={[st.roleBadge, deptRole === 'responsable' && { backgroundColor: C.gold }]}>
          <Text style={[st.roleText, deptRole === 'responsable' && { color: C.navyDark }]}>
            {ROLE_LABELS[deptRole] || 'Membre'}
          </Text>
        </View>
        {department && <Text style={{ color: C.muted, fontSize: 12, marginTop: 8 }}>{department.organization} · {department.name}</Text>}
      </Card>
      {editing ? (
        <Card>
          <Field label="Nom" value={name} onChangeText={setName} />
          <Field label="Photo (lien https)" value={photoUrl} onChangeText={setPhotoUrl} autoCapitalize="none" placeholder="https://…" />
          <Button title={busy ? 'Enregistrement…' : 'Enregistrer'} kind="gold" disabled={busy} onPress={save} />
          <Button title="Annuler" kind="outline" small onPress={() => setEditing(false)} />
        </Card>
      ) : (
        <Button title="✏️ Modifier mon profil" kind="gold" onPress={() => { setName(user?.name || ''); setPhotoUrl(user?.photo || ''); setEditing(true); }} />
      )}
      {deptRole !== 'responsable' && department ? <Button title="🚪 Quitter le département" kind="danger" onPress={leave} /> : null}
      {!department ? (
        <Card><Text style={{ color: C.muted, fontSize: 13 }}>Vous n'êtes dans aucun département. Rejoignez-en un avec un code à 4 chiffres depuis l'accueil.</Text></Card>
      ) : null}
      <Button title="💬 Espace personnel (amis, messages)" kind="gold" onPress={onOpenPersonal} />
      <Button title="Déconnexion" kind="outline" onPress={logout} />
      <Popup visible={!!popup} title={popup?.title} message={popup?.message} onClose={() => setPopup(null)} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  th: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '900', color: C.navy },
  tr: { flexDirection: 'row', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  td: { flex: 1, textAlign: 'center', fontSize: 12, color: C.ink },
  roleBadge: { backgroundColor: C.navy, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, marginTop: 10 },
  roleText: { color: C.white, fontWeight: '800', fontSize: 12 },
  err: { color: C.red, fontWeight: '700', fontSize: 13, marginVertical: 6, lineHeight: 18 },
});
