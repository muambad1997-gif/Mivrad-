import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Avatar, Button, Card, Chip, Empty, Header, Popup, Row, SectionTitle, styles as ui } from '../ui';
import { C } from '../api';
import { useApp } from '../store';

// ————— ESPACE PERSONNEL (hors département) —————
// Personnes / Invitations / Mes amis / Messages. Chat texte/photos/fichiers/PDF entre amis uniquement.
export function PersonalScreen({ go, backTo }) {
  const [tab, setTab] = useState('personnes');
  const [chatWith, setChatWith] = useState(null);
  const { badges } = useApp();
  if (chatWith) return <ChatScreen withUser={chatWith} onBack={() => setChatWith(null)} />;
  return (
    <View style={{ flex: 1 }}>
      <Header title="Espace personnel" onBack={() => go(backTo || 'afterAuth')} />
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap' }}>
        {[['personnes', '👤 Personnes'], ['invitations', `✉️ Invitations${badges.requests ? ` (${badges.requests})` : ''}`], ['amis', '🫂 Mes amis'], ['messages', `💬 Messages${badges.messages ? ` (${badges.messages})` : ''}`]].map(([k, label]) => (
          <Chip key={k} label={label} active={tab === k} onPress={() => setTab(k)} />
        ))}
      </View>
      {tab === 'personnes' && <PeopleTab />}
      {tab === 'invitations' && <RequestsTab go={go} setTab={setTab} />}
      {tab === 'amis' && <FriendsTab setTab={setTab} openChat={setChatWith} />}
      {tab === 'messages' && <ConversationsTab setTab={setTab} openChat={setChatWith} />}
    </View>
  );
}

// ————— Personnes : liste visible de tous les comptes, Ajouter en ami —————
function PeopleTab() {
  const { flash } = useApp();
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const { api } = await import('../api');
      const data = await api(`/people${search ? `?search=${encodeURIComponent(search)}` : ''}`);
      setPeople(data.data);
    } catch (e) { flash(e.message); } finally { setBusy(false); }
  }, [search, flash]);
  useEffect(() => { load(); }, [load]);

  const addFriend = async (person) => {
    try {
      const { api } = await import('../api');
      const res = await api('/friend-requests', { method: 'POST', body: { userId: person.id } });
      flash(res.status === 'accepted' ? `Vous êtes maintenant ami avec ${person.name} !` : `Demande envoyée à ${person.name}.`);
      load();
    } catch (e) { flash(e.message); }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20 }}>
        <TextInput value={search} onChangeText={setSearch} placeholder="🔍 Rechercher une personne…" style={ui.input} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {busy && <Loading />}
        {people.map((p) => (
          <Card key={p.id}>
            <Row
              left={<Avatar photo={p.photo} name={p.name} />}
              title={p.name}
              subtitle={`📞 ${p.phone}${p.friendship ? friendshipLabel(p.friendship) : ''}`}
              right={
                !p.friendship || p.friendship.status === 'refused' ? (
                  <Button title="＋ Ajouter en ami" small kind="gold" onPress={() => addFriend(p)} />
                ) : p.friendship.status === 'pending' ? (
                  <Text style={{ color: p.friendship.outgoing ? C.orange : C.navy, fontWeight: '700', fontSize: 11 }}>
                    {p.friendship.outgoing ? '⏳ En attente' : 'Demande reçue'}
                  </Text>
                ) : (
                  <Text style={{ color: C.green, fontWeight: '800', fontSize: 12 }}>✓ Ami</Text>
                )
              }
            />
          </Card>
        ))}
        {!busy && people.length === 0 && <Empty text="Aucune personne trouvée." />}
      </ScrollView>
    </View>
  );
}
const friendshipLabel = (f) => f.status === 'accepted' ? ' · Ami' : f.status === 'pending' ? (f.outgoing ? ' · En attente' : ' · A accepté ?') : '';

// ————— Invitations : accepte / refuse —————
function RequestsTab({ go, setTab }) {
  const { refreshBadges, flash } = useApp();
  const [data, setData] = useState({ incoming: [], outgoing: [], friends: [] });
  const load = useCallback(async () => {
    try {
      const { api } = await import('../api');
      setData(await api('/friend-requests'));
      refreshBadges();
    } catch (e) { flash(e.message); }
  }, [refreshBadges, flash]);
  useEffect(() => { load(); }, [load]);

  const answer = async (id, ok) => {
    try {
      const { api } = await import('../api');
      await api(`/friend-requests/${id}/${ok ? 'accept' : 'refuse'}`, { method: 'POST', body: {} });
      flash(ok ? 'Invitation acceptée — vous êtes amis !' : 'Invitation refusée.');
      load();
    } catch (e) { flash(e.message); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <SectionTitle>Invitations reçues</SectionTitle>
      {data.incoming.length === 0 && <Empty text="Aucune invitation reçue." />}
      {data.incoming.map((r) => (
        <Card key={r.id}>
          <Row left={<Avatar photo={r.from.photo} name={r.from.name} />} title={r.from.name} subtitle={`📞 ${r.from.phone}`} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title="✓ Accepter" kind="green" small onPress={() => answer(r.id, true)} /></View>
            <View style={{ flex: 1 }}><Button title="✕ Refuser" kind="outline" small onPress={() => answer(r.id, false)} /></View>
          </View>
        </Card>
      ))}
      <SectionTitle>Invitations envoyées (en attente)</SectionTitle>
      {data.outgoing.length === 0 && <Empty text="Aucune invitation en attente." />}
      {data.outgoing.map((r) => (
        <Card key={r.id}>
          <Row left={<Avatar photo={r.to.photo} name={r.to.name} />} title={r.to.name} subtitle="En attente de réponse…" right={<Text>⏳</Text>} />
        </Card>
      ))}
    </ScrollView>
  );
}

// ————— Mes amis —————
function FriendsTab({ setTab, openChat }) {
  const { flash } = useApp();
  const [friends, setFriends] = useState([]);
  const load = useCallback(async () => {
    try {
      const { api } = await import('../api');
      const data = await api('/friend-requests');
      setFriends(data.friends);
    } catch (e) { flash(e.message); }
  }, [flash]);
  useEffect(() => { load(); }, [load]);
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      {friends.length === 0 && <Empty text="Aucun ami pour le moment. Ajoutez des personnes dans l'onglet Personnes." />}
      {friends.map((f) => (
        <Card key={f.id}>
          <Row
            left={<Avatar photo={f.photo} name={f.name} />}
            title={f.name}
            subtitle={`📞 ${f.phone}`}
            right={<Button title="💬 Écrire" small kind="gold" onPress={() => openChat(f)} />}
          />
        </Card>
      ))}
    </ScrollView>
  );
}

// ————— Conversations (badge non-lus par conversation) —————
function ConversationsTab({ setTab, openChat }) {
  const [convos, setConvos] = useState([]);
  const { flash } = useApp();
  const load = useCallback(async () => {
    try {
      const { api } = await import('../api');
      const data = await api('/messages');
      setConvos(data.data);
    } catch (e) { flash(e.message); }
  }, [flash]);
  useEffect(() => { load(); }, [load]);
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      {convos.length === 0 && <Empty text="Aucune conversation. Écrivez à un ami depuis Mes amis ou Personnes." />}
      {convos.map((c) => (
        <Card key={c.userId}>
          <Row
            left={<Avatar photo={c.photo} name={c.name} />}
            title={c.name}
            subtitle={`${c.hasAttachment ? '📎 ' : ''}${c.lastBody || ''}`}
            right={
              c.unread ? (
                <View style={st.badge}><Text style={st.badgeText}>{c.unread}</Text></View>
              ) : null
            }
            onPress={async () => {
              // Ouvrir la conversation marque lu → badge disparaît.
              try {
                const { api } = await import('../api');
                await api(`/messages?with=${c.userId}`);
              } catch (_) {}
              openChat({ id: c.userId, name: c.name, photo: c.photo });
            }}
          />
        </Card>
      ))}
    </ScrollView>
  );
}

export const Loading = () => (
  <View style={{ paddingVertical: 30, alignItems: 'center' }}>
    <ActivityIndicator size="large" color={C.gold} />
  </View>
);

// ————— Chat 1-à-1 : texte/photos/fichiers/PDF, temps réel (polling 2 s), badge —————
export function ChatScreen({ withUser, onBack }) {
  const { refreshBadges, flash } = useApp();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState(null);
  const listRef = useRef(null);
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const { api } = await import('../api');
      const data = await api(`/messages?with=${withUser.id}`);
      setMessages(data.data);
      refreshBadges();
    } catch (e) { /* ami requis : géré en amont */ }
  }, [withUser.id, refreshBadges]);

  // Temps réel : rechargement toutes les 2 s + à l'ouverture (notification immédiate).
  useEffect(() => { load(); const t = setInterval(load, 2000); return () => clearInterval(t); }, [load]);

  const send = async (attachment = null) => {
    const body = text.trim();
    if (!body && !attachment) return;
    setSending(true);
    try {
      const { api } = await import('../api');
      await api('/messages', { method: 'POST', body: { to: withUser.id, body: body || undefined, attachment } });
      setText('');
      await load();
      setTimeout(() => listRef.current?.scrollToEnd?.({ animated: true }), 300);
    } catch (e) { flash(e.message); } finally { setSending(false); }
  };

  // Photo/fichier : saisie d'un lien https (compatible web + natif sans dépendance) ou data URI court.
  const askAttachment = () => {
    setPreview({ type: 'photo' });
  };

  const sendLink = async (kind) => {
    const url = linkText.trim();
    if (!url) { setPreview(null); return; }
    const isPdf = url.toLowerCase().includes('.pdf');
    await send(attachmentFor(url, isPdf ? 'pdf' : kind));
    setPreview(null);
    setLinkText('');
  };
  const [linkText, setLinkText] = useState('');
  const attachmentFor = (url, kind) => JSON.stringify({ kind, url });

  const openAttachment = (att) => {
    try {
      const a = typeof att === 'string' ? JSON.parse(att) : att;
      const { Linking } = require('react-native');
      Linking.openURL(a.url).catch(() => flash('Impossible d\'ouvrir le fichier.'));
    } catch (_) {}
  };
  const renderAttachment = (att) => {
    try {
      const a = typeof att === 'string' ? JSON.parse(att) : att;
      if (a.kind === 'photo') return <Image source={{ uri: a.url }} style={{ width: 220, height: 150, borderRadius: 12, marginTop: 4 }} />;
      return (
        <TouchableOpacity onPress={() => openAttachment(att)} style={st.fileChip}>
          <Text style={{ fontSize: 22 }}>📎</Text>
          <Text style={{ color: C.navy, fontWeight: '800', fontSize: 12, flex: 1 }} numberOfLines={1}>{a.kind === 'pdf' ? 'Document PDF' : 'Fichier'}</Text>
        </TouchableOpacity>
      );
    } catch (_) { return null; }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <Header title={withUser.name} onBack={onBack} />
      <ScrollView ref={listRef} contentContainerStyle={{ padding: 16, paddingBottom: 20 }}>
        {messages.length === 0 && <Empty text="Dites bonjour 👋 — vos messages sont privés et instantanés." />}
        {messages.map((m) => (
          <View key={m.id} style={[st.bubble, m.fromMe ? st.mine : st.theirs]}>
            {!!m.body && <Text style={[st.bubbleText, m.fromMe && { color: C.white }]}>{m.body}</Text>}
            {m.attachment ? renderAttachment(m.attachment) : null}
          </View>
        ))}
      </ScrollView>
      <View style={st.composer}>
        <TouchableOpacity onPress={askAttachment} style={st.attachBtn}><Text style={{ fontSize: 20 }}>📎</Text></TouchableOpacity>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Message rapide…"
          multiline
          style={st.composerInput}
        />
        <TouchableOpacity disabled={sending} onPress={() => send()} style={st.sendBtn}>
          <Text style={{ color: C.white, fontWeight: '900', fontSize: 15 }}>{sending ? '…' : '➤'}</Text>
        </TouchableOpacity>
      </View>

      <Popup visible={!!preview} title="Envoyer une pièce jointe" message="Collez le lien (https) de la photo, du fichier ou du PDF à envoyer." onClose={() => setPreview(null)}>
        <TextInput value={linkText} onChangeText={setLinkText} placeholder="https://…/photo.jpg ou /document.pdf" autoCapitalize="none" style={ui.input} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <View style={{ flex: 1 }}><Button title="📷 Comme photo" small kind="gold" onPress={() => sendLink('photo')} /></View>
          <View style={{ flex: 1 }}><Button title="📄 Comme fichier" small kind="outline" onPress={() => sendLink('file')} /></View>
        </View>
      </Popup>
    </View>
  );
}

const st = StyleSheet.create({
  badge: { backgroundColor: C.red, minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  badgeText: { color: C.white, fontSize: 11, fontWeight: '900' },
  bubble: { maxWidth: '80%', borderRadius: 16, paddingVertical: 9, paddingHorizontal: 13, marginVertical: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.navy, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, color: C.ink, lineHeight: 19 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', padding: 10, gap: 8, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  attachBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' },
  composerInput: { flex: 1, minHeight: 42, maxHeight: 100, backgroundColor: C.cream, borderRadius: 21, paddingHorizontal: 15, paddingVertical: 10, fontSize: 14, color: C.ink },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.goldSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, marginTop: 4, maxWidth: 220 },
});
