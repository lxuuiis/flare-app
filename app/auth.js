import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Alert,
} from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

// ─── Social provider icons as SVG-like text combos ─────────────────────────
function GoogleIcon() {
  return (
    <View style={socialStyles.iconWrapper}>
      <Text style={[socialStyles.iconLetter, { color: '#EA4335' }]}>G</Text>
    </View>
  );
}

function AppleIcon() {
  return (
    <View style={socialStyles.iconWrapper}>
      <Ionicons name="logo-apple" size={20} color="#fff" />
    </View>
  );
}

export default function AuthScreen() {
  const router = useRouter();
  const { login, register } = useAuth();

  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);

  async function handleSubmit() {
    setError('');
    if (!username.trim() || !password.trim()) {
      setError('Please fill in all fields.');
      return;
    }
    if (mode === 'register' && !displayName.trim()) {
      setError('Please enter a display name.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password, displayName.trim());
      }
      router.replace('/(tabs)');
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleSocialLogin(provider) {
    Alert.alert(
      `${provider} Sign-In`,
      `${provider} login wird bald verfügbar sein! 🚀`,
      [{ text: 'OK', style: 'default' }]
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient
        colors={['#0D0A1A', '#06060B', '#06060B']}
        style={StyleSheet.absoluteFillObject}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />

      {/* Purple glow orb top */}
      <View style={styles.glowOrb} pointerEvents="none" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo */}
          <View style={styles.logoContainer}>
            <View style={styles.logoIconWrapper}>
              <Text style={styles.logoEmoji}>🔥</Text>
            </View>
            <Text style={styles.logoText}>flare</Text>
            <Text style={styles.tagline}>discover what's around you</Text>
          </View>

          {/* Social sign-in buttons */}
          <View style={styles.socialContainer}>
            <TouchableOpacity
              style={styles.socialBtn}
              onPress={() => handleSocialLogin('Google')}
              activeOpacity={0.8}
            >
              <GoogleIcon />
              <Text style={styles.socialBtnText}>
                {mode === 'login' ? 'Continue with Google' : 'Sign up with Google'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.socialBtn, styles.socialBtnApple]}
              onPress={() => handleSocialLogin('Apple')}
              activeOpacity={0.8}
            >
              <AppleIcon />
              <Text style={styles.socialBtnText}>
                {mode === 'login' ? 'Continue with Apple' : 'Sign up with Apple'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Mode toggle */}
          <View style={styles.toggleContainer}>
            <TouchableOpacity
              style={[styles.toggleButton, mode === 'login' && styles.toggleActive]}
              onPress={() => { setMode('login'); setError(''); setShowEmailForm(false); }}
            >
              <Text style={[styles.toggleText, mode === 'login' && styles.toggleTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleButton, mode === 'register' && styles.toggleActive]}
              onPress={() => { setMode('register'); setError(''); setShowEmailForm(false); }}
            >
              <Text style={[styles.toggleText, mode === 'register' && styles.toggleTextActive]}>
                Register
              </Text>
            </TouchableOpacity>
          </View>

          {/* Email/username form – collapsed by default, expand on tap */}
          {!showEmailForm ? (
            <TouchableOpacity
              style={styles.showFormBtn}
              onPress={() => setShowEmailForm(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="mail-outline" size={16} color="#6B7280" />
              <Text style={styles.showFormText}>
                {mode === 'login' ? 'Sign in with username' : 'Register with username'}
              </Text>
              <Ionicons name="chevron-down" size={14} color="#6B7280" />
            </TouchableOpacity>
          ) : (
            <View style={styles.form}>
              <TextInput
                style={styles.input}
                placeholder="Username"
                placeholderTextColor="#4B4B6A"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {mode === 'register' && (
                <TextInput
                  style={styles.input}
                  placeholder="Display Name"
                  placeholderTextColor="#4B4B6A"
                  value={displayName}
                  onChangeText={setDisplayName}
                  autoCorrect={false}
                />
              )}

              <TextInput
                style={styles.input}
                placeholder="Password"
                placeholderTextColor="#4B4B6A"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <TouchableOpacity
                style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                onPress={handleSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>
                    {mode === 'login' ? 'Sign In' : 'Create Account'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.legalText}>
            By continuing you agree to our{' '}
            <Text style={styles.legalLink}>Terms of Service</Text>
            {' '}and{' '}
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const socialStyles = StyleSheet.create({
  iconWrapper: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  iconLetter: {
    fontSize: 18,
    fontWeight: '800',
  },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#06060B' },
  flex: { flex: 1 },
  glowOrb: {
    position: 'absolute',
    top: -80,
    alignSelf: 'center',
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(124,58,237,0.18)',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 28,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 44,
  },
  logoIconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: 'rgba(124,58,237,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(124,58,237,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  logoEmoji: { fontSize: 36 },
  logoText: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -2,
    color: '#8B5CF6',
  },
  tagline: {
    color: '#A1A1B5',
    fontSize: 15,
    marginTop: 6,
    textAlign: 'center',
  },

  // Social buttons
  socialContainer: {
    gap: 12,
    marginBottom: 24,
  },
  socialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#18181F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  socialBtnApple: {
    backgroundColor: '#1A1A1A',
    borderColor: 'rgba(255,255,255,0.12)',
  },
  socialBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.1,
  },

  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  dividerText: {
    color: '#4B4B6A',
    fontSize: 13,
    fontWeight: '500',
  },

  // Toggle
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#12121F',
    borderRadius: 16,
    padding: 4,
    marginBottom: 16,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 13,
  },
  toggleActive: {
    backgroundColor: '#7C3AED',
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  toggleText: {
    color: '#A1A1B5',
    fontWeight: '600',
    fontSize: 15,
  },
  toggleTextActive: { color: '#FFFFFF', fontWeight: '700' },

  // Show form button
  showFormBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  showFormText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '500',
  },

  // Form
  form: { gap: 0, marginTop: 4 },
  input: {
    backgroundColor: '#12121F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 16,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 12,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
  },
  submitButton: {
    backgroundColor: '#7C3AED',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 4,
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 20,
    elevation: 12,
  },
  submitButtonDisabled: { opacity: 0.55 },
  submitText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 17,
    letterSpacing: 0.3,
  },

  // Legal
  legalText: {
    color: '#4B4B6A',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 18,
  },
  legalLink: {
    color: '#7C3AED',
    fontWeight: '600',
  },
});
