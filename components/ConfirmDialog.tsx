import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({ visible, title, message, confirmLabel = 'Confirmar', destructive = false, onCancel, onConfirm }: Props) {
  const [scale] = useState(() => new Animated.Value(0.96));
  useEffect(() => {
    if (visible) Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 3 }).start();
    else scale.setValue(0.96);
  }, [visible, scale]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View accessibilityViewIsModal style={[styles.dialog, { transform: [{ scale }] }]}>
          <View style={[styles.icon, destructive && styles.iconDanger]}><Text style={[styles.iconText, destructive && styles.iconTextDanger]}>{destructive ? '!' : '?'}</Text></View>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancelar" onPress={onCancel} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={confirmLabel} onPress={onConfirm} style={({ pressed }) => [styles.confirm, destructive && styles.confirmDanger, pressed && styles.pressed]}><Text style={styles.confirmText}>{confirmLabel}</Text></Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(12, 27, 48, 0.48)' },
  dialog: { width: '100%', maxWidth: 430, padding: 26, borderRadius: 20, backgroundColor: '#fff', shadowColor: '#102642', shadowOpacity: 0.2, shadowRadius: 28, shadowOffset: { width: 0, height: 16 }, elevation: 16 },
  icon: { width: 42, height: 42, marginBottom: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eaf3ff' },
  iconDanger: { backgroundColor: '#fff0ee' }, iconText: { color: '#2873b9', fontSize: 21, fontWeight: '800' }, iconTextDanger: { color: '#c54e48' },
  title: { color: '#1a304d', fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  message: { marginTop: 8, color: '#65758b', fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 24 },
  cancel: { minWidth: 104, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: '#dbe3ec', borderRadius: 11, backgroundColor: '#fff' },
  confirm: { minWidth: 118, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, borderRadius: 11, backgroundColor: '#1f5f9c' },
  confirmDanger: { backgroundColor: '#b94340' }, cancelText: { color: '#42566f', fontSize: 13, fontWeight: '700' }, confirmText: { color: '#fff', fontSize: 13, fontWeight: '800' }, pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
});
