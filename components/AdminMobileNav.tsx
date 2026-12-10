import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';

type AdminModule = 'people' | 'accounts' | 'academic' | 'enrollments';

const items: { key: AdminModule; label: string; route: '/people' | '/accounts' | '/academic?section=periods' | '/academic?section=enrollments' }[] = [
  { key: 'people', label: 'Personas', route: '/people' },
  { key: 'accounts', label: 'Cuentas', route: '/accounts' },
  { key: 'academic', label: 'Oferta académica', route: '/academic?section=periods' },
  { key: 'enrollments', label: 'Matrículas', route: '/academic?section=enrollments' },
];

export function AdminMobileNav({ active }: { active: AdminModule }) {
  const router = useRouter();

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.items}>
      {items.map(item => {
        const selected = active === item.key;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => router.push(item.route)}
            style={[styles.item, selected && styles.itemActive]}
          >
            <Text style={[styles.label, selected && styles.labelActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { width: '100%', maxHeight: 52, backgroundColor: '#f3f6fb' },
  items: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 8 },
  item: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: '#dbe4ef', borderRadius: 18, backgroundColor: '#fff' },
  itemActive: { borderColor: '#b8d4f4', backgroundColor: '#e9f3ff' },
  label: { color: '#687b94', fontSize: 10, fontWeight: '700' },
  labelActive: { color: '#1e5d9f', fontWeight: '800' },
});
