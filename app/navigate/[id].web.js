import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch } from '../../utils/api';

const PRIMARY = '#FF5C00';
const BG = '#0A0A0A';
const CARD = '#1A1A1A';

export default function NavigateScreenWeb() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [spot, setSpot] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch(`/spots/${id}`)
      .then(setSpot)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  function openGoogleMaps() {
    if (!spot) return;
    const lat = spot.lat ?? spot.latitude;
    const lng = spot.lng ?? spot.longitude;
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Ionicons name="arrow-back" size={22} color="#fff" />
      </TouchableOpacity>

      {loading ? (
        <ActivityIndicator color={PRIMARY} size="large" />
      ) : spot ? (
        <View style={styles.card}>
          <Text style={styles.title}>{spot.title || 'Spot'}</Text>
          <Text style={styles.sub}>Navigation ist nur auf dem Handy verfügbar.</Text>
          <TouchableOpacity style={styles.btn} onPress={openGoogleMaps}>
            <Ionicons name="navigate" size={18} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.btnText}>In Google Maps öffnen</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Text style={styles.sub}>Spot nicht gefunden.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backBtn: {
    position: 'absolute',
    top: 48,
    left: 20,
    backgroundColor: CARD,
    borderRadius: 20,
    padding: 10,
  },
  card: {
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    maxWidth: 400,
    width: '100%',
  },
  title: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  sub: {
    color: '#888',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
  },
  btn: {
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  btnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
});
