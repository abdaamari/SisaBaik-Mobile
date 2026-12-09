import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fontFamily, Spacing } from '@/constants/theme';
import { Card } from '@/components/screen';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';

const STEPS = [
  {
    title: 'Penyedia mencatat',
    text: 'Restoran atau katering mengisi makanan yang tersisa, jumlahnya, dan batas waktu layak konsumsinya.',
  },
  {
    title: 'Mitra mengklaim',
    text: 'Mitra penyalur terverifikasi memilih donasi yang bisa dijemput. Satu donasi hanya bisa diklaim satu mitra.',
  },
  {
    title: 'Makanan sampai',
    text: 'Mitra menjemput dan menyalurkannya. Setiap tahap tercatat, dari klaim sampai selesai.',
  },
];

export default function Landing() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile } = useAuth();

  if (status === 'signedIn' && profile) {
    return <Redirect href={ROLE_HOME[profile.role]} />;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.brand}>
          <View style={[styles.mark, { backgroundColor: theme.primary }]}>
            <Ionicons name="leaf" size={22} color={theme.primaryForeground} />
          </View>
          <Text style={[styles.wordmark, { color: theme.text }]}>SisaBaik</Text>
        </View>

        <Text style={[styles.headline, { color: theme.text }]}>
          Jangan buang{'\n'}yang masih baik.
        </Text>
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          SisaBaik mempertemukan restoran, katering, dan toko roti yang punya makanan berlebih dengan mitra
          penyalur terverifikasi, sebelum batas layak konsumsinya habis.
        </Text>

        <Pressable
          onPress={() => router.push('/login')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.buttonLabel, { color: theme.primaryForeground }]}>Masuk</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/register')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            styles.buttonOutline,
            { borderColor: theme.border, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.buttonLabel, { color: theme.text }]}>Daftar sebagai penyedia atau mitra</Text>
        </Pressable>

        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          Pendaftaran gratis dan langsung dari aplikasi ini.
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Langkah donasi</Text>

        {STEPS.map((step, index) => (
          <Card key={step.title}>
            <View style={[styles.number, { backgroundColor: theme.primary }]}>
              <Text style={[styles.numberLabel, { color: theme.primaryForeground }]}>{index + 1}</Text>
            </View>
            <Text style={[styles.stepTitle, { color: theme.text }]}>{step.title}</Text>
            <Text style={[styles.stepText, { color: theme.textSecondary }]}>{step.text}</Text>
          </Card>
        ))}

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Dua tujuan, satu piring.</Text>
          <Text style={[styles.stepText, { color: theme.textSecondary }]}>
            Mendukung SDG 12 (konsumsi dan produksi bertanggung jawab) dan SDG 2 (tanpa kelaparan).
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  mark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    fontFamily,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headline: {
    fontFamily,
    fontSize: 44,
    lineHeight: 46,
    fontWeight: '800',
    letterSpacing: -1.2,
  },
  description: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
  button: {
    borderRadius: 999,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  buttonLabel: {
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
  buttonOutline: {
    borderWidth: 1,
    marginTop: -Spacing.two,
  },
  hint: {
    fontFamily,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  sectionTitle: {
    fontFamily,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  number: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberLabel: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
  },
  stepTitle: {
    fontFamily,
    fontSize: 17,
    fontWeight: '700',
  },
  stepText: {
    fontFamily,
    fontSize: 14,
    lineHeight: 21,
  },
});
