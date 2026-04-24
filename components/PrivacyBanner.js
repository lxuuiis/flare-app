import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// Module-level flag — survives re-renders but resets on app restart
let _acknowledged = false;

export function usePrivacyBanner() {
  const [visible, setVisible] = useState(!_acknowledged);
  const dismiss = () => {
    _acknowledged = true;
    setVisible(false);
  };
  return { visible, dismiss };
}

export default function PrivacyBanner({ visible, onDismiss }) {
  if (!visible) return null;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
    >
      <Pressable style={styles.overlay} onPress={onDismiss}>
        <Pressable style={styles.card}>
          <LinearGradient
            colors={['#1A0A2E', '#0D0D15']}
            style={StyleSheet.absoluteFill}
            borderRadius={28}
          />

          {/* Icon */}
          <View style={styles.iconWrap}>
            <LinearGradient colors={['#FF5C00', '#CC3D00']} style={styles.iconGrad}>
              <Text style={styles.iconEmoji}>🛡️</Text>
            </LinearGradient>
          </View>

          <Text style={styles.title}>Deine Privatsphäre zählt</Text>
          <Text style={styles.body}>
            Flare hilft dir, coole Orte zu entdecken und zu teilen – aber bitte{' '}
            <Text style={styles.bold}>teile niemals dein Zuhause, deinen Arbeitsplatz oder persönliche Orte</Text>{' '}
            öffentlich. Poste nur Orte, die du wirklich teilen möchtest.
          </Text>

          {/* Tips */}
          <View style={styles.tipsCard}>
            <View style={styles.tipRow}>
              <Ionicons name="people-outline" size={16} color="#FF5C00" />
              <Text style={styles.tipText}>
                Stelle Spots auf <Text style={styles.tipBold}>Nur Freunde</Text>, um die Sichtbarkeit einzuschränken
              </Text>
            </View>
            <View style={[styles.tipRow, { marginTop: 10 }]}>
              <Ionicons name="eye-off-outline" size={16} color="#FF5C00" />
              <Text style={styles.tipText}>
                Du hast die Kontrolle über deine Sichtbarkeit – bleib sicher 🔒
              </Text>
            </View>
          </View>

          <TouchableOpacity style={styles.btn} onPress={onDismiss} activeOpacity={0.85}>
            <LinearGradient colors={['#FF5C00', '#CC3D00']} style={styles.btnGrad}>
              <Text style={styles.btnText}>Verstanden 🔥</Text>
            </LinearGradient>
          </TouchableOpacity>

          <Text style={styles.sub}>Dieser Hinweis erscheint einmal pro Sitzung</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: '#111118',
    borderRadius: 28,
    padding: 28,
    borderWidth: 1,
    borderColor: '#2A1A4A',
    overflow: 'hidden',
  },
  iconWrap: {
    marginBottom: 20,
    alignSelf: 'flex-start',
  },
  iconGrad: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: { fontSize: 28 },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  body: {
    color: '#9CA3AF',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
  },
  bold: { color: '#E5E7EB', fontWeight: '600' },
  tipsCard: {
    backgroundColor: 'rgba(255,92,0,0.08)',
    borderRadius: 14,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,92,0,0.10)',
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  tipText: { color: '#C4B5FD', fontSize: 13, flex: 1, lineHeight: 18 },
  tipBold: { fontWeight: '700', color: '#DDD6FE' },
  btn: { borderRadius: 14, overflow: 'hidden', marginBottom: 12 },
  btnGrad: { paddingVertical: 16, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  sub: { color: '#4B5563', fontSize: 12, textAlign: 'center' },
});
