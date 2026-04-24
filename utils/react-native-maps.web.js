// Web stub for react-native-maps – native map not available in browser
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const Stub = ({ children, style }) => (
  <View style={[styles.stub, style]}>
    <Text style={styles.text}>🗺 Map only available on mobile</Text>
    {children}
  </View>
);

const styles = StyleSheet.create({
  stub: { flex: 1, backgroundColor: '#1a1a1a', alignItems: 'center', justifyContent: 'center' },
  text: { color: '#888', fontSize: 14 },
});

export default Stub;
export const Marker = () => null;
export const Polyline = () => null;
export const PROVIDER_DEFAULT = null;
export const PROVIDER_GOOGLE = null;
