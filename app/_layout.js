import { Stack } from 'expo-router';
import { AuthProvider } from '../context/AuthContext';
import { SpotsProvider } from '../context/SpotsContext';
import { ChatProvider } from '../context/ChatContext';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <SpotsProvider>
          <ChatProvider>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0A0A0A' } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="auth" options={{ headerShown: false }} />
              <Stack.Screen name="post/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="friends" options={{ headerShown: false }} />
              <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="dm/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="navigate/[id]" options={{ headerShown: false }} />
            </Stack>
          </ChatProvider>
        </SpotsProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
