import React from 'react';
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { C } from './api';

// ————— Brique visuelle partagée : bleu profond / or / blanc, gros boutons —————

export const Avatar = ({ photo, name, size = 44 }) => {
  const initials = (name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  if (photo) {
    return <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.goldSoft }} />;
  }
  return (
    <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ color: C.white, fontWeight: '800', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
};

export const Button = ({ title, onPress, kind = 'primary', disabled, small }) => {
  const palette = {
    primary: { bg: C.navy, fg: C.white },
    gold: { bg: C.gold, fg: C.navyDark },
    outline: { bg: 'transparent', fg: C.navy, border: C.navy },
    danger: { bg: C.red, fg: C.white },
    green: { bg: C.green, fg: C.white },
  }[kind] || {};
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled}
      onPress={onPress}
      style={[styles.bigButton, { backgroundColor: palette.bg, borderColor: palette.border || 'transparent' }, small && styles.smallButton, disabled && { opacity: 0.5 }]}
    >
      <Text style={[styles.bigButtonText, { color: palette.fg }, small && { fontSize: 13 }]}>{title}</Text>
    </TouchableOpacity>
  );
};

export const Card = ({ children, style }) => <View style={[styles.card, style]}>{children}</View>;

export const Field = ({ label, ...input }) => (
  <View style={{ marginTop: 10 }}>
    {label ? <Text style={styles.label}>{label}</Text> : null}
    <TextInput
      placeholderTextColor="#9AA7B1"
      {...input}
      style={[styles.input, input.style]}
    />
  </View>
);

export const Header = ({ title, onBack, right }) => (
  <View style={styles.header}>
    {onBack ? (
      <TouchableOpacity onPress={onBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
        <Text style={styles.back}>{'‹'}</Text>
      </TouchableOpacity>
    ) : <View style={{ width: 34 }} />}
    <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
    <View style={{ width: 34, alignItems: 'flex-end' }}>{right}</View>
  </View>
);

export const Chip = ({ label, active, onPress, color }) => (
  <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[styles.chip, active && { backgroundColor: color || C.navy, borderColor: color || C.navy }]}>
    <Text style={[styles.chipText, active && { color: C.white }]}>{label}</Text>
  </TouchableOpacity>
);

export const Empty = ({ text }) => <Text style={styles.empty}>{text}</Text>;

export const Banner = ({ error, notice }) => (
  <>
    {error ? (
      <View style={[styles.banner, { backgroundColor: '#F9E9E7' }]}>
        <Text style={[styles.bannerText, { color: C.red }]}>⚠️ {error}</Text>
      </View>
    ) : null}
    {notice ? (
      <View style={[styles.banner, { backgroundColor: '#E7F3EE' }]}>
        <Text style={[styles.bannerText, { color: C.green }]}>✅ {notice}</Text>
      </View>
    ) : null}
  </>
);

export const Loading = () => (
  <View style={{ paddingVertical: 30, alignItems: 'center' }}>
    <ActivityIndicator size="large" color={C.gold} />
  </View>
);

// Fenêtre centrale (alertes personnalisées en français, remplace Alert.alert)
export const Popup = ({ visible, title, message, children, onClose }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.popupOverlay}>
      <View style={styles.popupBox}>
        {title ? <Text style={styles.popupTitle}>{title}</Text> : null}
        {message ? <Text style={styles.popupMessage}>{message}</Text> : null}
        {children}
        <ScrollView>{children}</ScrollView>
        {onClose ? (
          <Button title="Fermer" kind="gold" small onPress={onClose} />
        ) : null}
      </View>
    </View>
  </Modal>
);

export const Row = ({ left, title, subtitle, right, onPress, last }) => {
  const content = (
    <View style={[styles.rowInner, !last && styles.rowBorder]}>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
  return onPress ? <TouchableOpacity activeOpacity={0.7} onPress={onPress}>{content}</TouchableOpacity> : content;
};

export const SectionTitle = ({ children }) => <Text style={styles.sectionTitle}>{children}</Text>;

export const styles = StyleSheet.create({
  avatarFallback: { backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  bigButton: {
    minHeight: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginVertical: 7,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  smallButton: { minHeight: 44, borderRadius: 13, marginVertical: 5 },
  bigButtonText: { fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },
  card: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: C.line,
  },
  label: { fontSize: 12, fontWeight: '700', color: C.ink, marginBottom: 5 },
  input: {
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 13,
    minHeight: 52,
    paddingHorizontal: 14,
    fontSize: 15,
    color: C.ink,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  back: { fontSize: 34, color: C.navy, fontWeight: '700', marginTop: -4 },
  headerTitle: { fontSize: 19, fontWeight: '800', color: C.navy, flex: 1, textAlign: 'center' },
  chip: {
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: C.white,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: C.ink },
  empty: { textAlign: 'center', color: C.muted, paddingVertical: 30, fontSize: 14, lineHeight: 21 },
  banner: { borderRadius: 12, padding: 12, marginVertical: 7 },
  bannerText: { fontWeight: '700', fontSize: 13, lineHeight: 18 },
  popupOverlay: { flex: 1, backgroundColor: 'rgba(9,28,49,0.55)', alignItems: 'center', justifyContent: 'center', padding: 26 },
  popupBox: { width: '100%', backgroundColor: C.white, borderRadius: 20, padding: 20 },
  popupTitle: { fontSize: 18, fontWeight: '800', color: C.navy, marginBottom: 6 },
  popupMessage: { fontSize: 14, color: C.ink, lineHeight: 20, marginBottom: 12 },
  rowInner: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  rowTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  rowSubtitle: { fontSize: 12, color: C.muted, marginTop: 3, lineHeight: 17 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: C.navy, marginTop: 18, marginBottom: 4 },
});
