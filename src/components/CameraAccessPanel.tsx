import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { livekitRequest } from '../services/livekitService';
import { colors } from '../theme/colors';

interface Member { uid: string; email: string; status: string }
interface Access { role: string; status: string; members: Member[] }
interface ShareInvite { code: string; token: string; expiresAt: number }
const labels: Record<string, string> = {
  none: 'Chưa có quyền xem camera',
  pending: 'Yêu cầu đang chờ chủ camera duyệt',
  invited: 'Bạn có lời mời xem camera',
  active: 'Được phép xem camera',
  rejected: 'Yêu cầu bị từ chối',
  revoked: 'Quyền xem đã bị thu hồi',
  declined: 'Đã từ chối lời mời',
};

export function CameraAccessPanel({ onChanged }: { onChanged: () => void }) {
  const { user } = useApp();
  return <AccessPanel key={user.id} uid={user.id} onChanged={onChanged} />;
}

function AccessPanel({ uid, onChanged }: { uid: string; onChanged: () => void }) {
  const [access, setAccess] = useState<Access | null>(null);
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState<ShareInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const loadedUid = useRef('');

  const run = useCallback(async (action?: string, targetUid?: string) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      if (action) {
        const result = await livekitRequest<{ disconnectPending?: boolean }>(
          'access',
          uid,
          controller.signal,
          'CAM-01',
          { action, ...(targetUid ? { targetUid } : {}) },
        );
        setMessage(result.disconnectPending
          ? 'Đã chặn token mới. Đang thử lại việc ngắt phiên LiveKit.'
          : 'Đã cập nhật quyền.');
        onChanged();
      }
      setAccess(await livekitRequest<Access>('access', uid, controller.signal));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không tải được quyền camera.');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }, [busy, onChanged, uid]);

  useEffect(() => {
    if (loadedUid.current === uid) return;
    loadedUid.current = uid;
    void run();
  }, [run, uid]);

  const createInvite = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const created = await livekitRequest<ShareInvite>(
        'share-invites',
        uid,
        controller.signal,
        'CAM-01',
        { action: 'create' },
      );
      setInvite(created);
      setMessage('Link và mã chỉ dùng được một lần, có hiệu lực trong 24 giờ.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không tạo được lời mời chia sẻ.');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  const redeemCode = async () => {
    if (busy) return;
    const normalizedCode = code.replace(/[\s-]/g, '').toUpperCase();
    if (!normalizedCode) {
      setMessage('Nhập mã chia sẻ do chủ camera gửi.');
      return;
    }
    setBusy(true);
    setMessage('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      await livekitRequest<{ ok: boolean }>(
        'share-invites',
        uid,
        controller.signal,
        'CAM-01',
        { action: 'redeem', code: normalizedCode },
      );
      setCode('');
      try {
        setAccess(await livekitRequest<Access>('access', uid, controller.signal));
        setMessage('Đã nhận quyền xem camera. Mở mục Camera để xem trực tiếp.');
      } catch (error) {
        setMessage(`Đã nhận quyền xem, nhưng chưa tải lại được trạng thái: ${error instanceof Error ? error.message : 'Vui lòng thử lại.'}`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không nhận được lời mời chia sẻ.');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  const shareUrl = invite ? `fallguard://share/${invite.token}` : '';
  const shareInvite = () => {
    if (!invite) return;
    void Share.share({
      message: `Mời bạn xem camera gia đình trong FallGuard.\nMã chia sẻ: ${invite.code}\nMở link: ${shareUrl}\nMã hết hạn sau 24 giờ và chỉ dùng một lần.`,
    }).catch(error => {
      setMessage(error instanceof Error ? error.message : 'Không mở được mục chia sẻ.');
    });
  };

  const button = (title: string, action?: string, targetUid?: string) => (
    <TouchableOpacity
      disabled={busy}
      accessibilityRole="button"
      style={[styles.button, busy && styles.disabled]}
      onPress={() => void run(action, targetUid)}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Camera gia đình · CAM-01</Text>
      {access && <Text style={styles.description}>
        {access.role === 'owner' ? 'Bạn là chủ camera.' : labels[access.status] || labels.none}
      </Text>}
      {!access && <Text style={styles.description}>{busy ? 'Đang tải trạng thái quyền…' : 'Chưa tải được trạng thái quyền.'}</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}

      {access?.role === 'owner' && <>
        <Text style={styles.subheading}>Chia sẻ camera với người thân</Text>
        <Text style={styles.description}>Tạo link hoặc mã. Người nhận cần đăng nhập ứng dụng để nhận quyền xem.</Text>
        <TouchableOpacity
          disabled={busy}
          accessibilityRole="button"
          style={[styles.button, busy && styles.disabled]}
          onPress={() => void createInvite()}
        >
          <Text style={styles.buttonText}>{busy ? 'Đang xử lý…' : 'Tạo link và mã chia sẻ'}</Text>
        </TouchableOpacity>
        {invite && <>
          <Text style={styles.label}>Mã chia sẻ</Text>
          <Text selectable style={styles.credential}>{invite.code}</Text>
          <Text style={styles.label}>Link mở trong FallGuard</Text>
          <Text selectable style={styles.link}>{shareUrl}</Text>
          <TouchableOpacity
            disabled={busy}
            accessibilityRole="button"
            style={[styles.secondaryButton, busy && styles.disabled]}
            onPress={shareInvite}
          >
            <Text style={styles.secondaryButtonText}>Chia sẻ link và mã…</Text>
          </TouchableOpacity>
        </>}
        {access.members.map(member => <View key={member.uid} style={styles.member}>
          <Text style={styles.memberText}>{member.email || member.uid} — {labels[member.status] || member.status}</Text>
          <View style={styles.row}>
            {member.status === 'pending' && <>
              {button('Chấp nhận yêu cầu', 'approve', member.uid)}
              {button('Từ chối', 'reject', member.uid)}
            </>}
            {['active', 'invited', 'revoked'].includes(member.status) &&
              button(member.status === 'revoked' ? 'Thử ngắt phiên lại' : 'Thu hồi quyền', 'revoke', member.uid)}
          </View>
        </View>)}
      </>}

      {access && access.role !== 'owner' && access.status !== 'active' && <>
        <Text style={styles.subheading}>Nhận lời mời chia sẻ</Text>
        <TextInput
          style={styles.input}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          placeholder="Nhập mã 10 ký tự"
          accessibilityLabel="Mã chia sẻ camera"
          editable={!busy}
        />
        <TouchableOpacity
          disabled={busy}
          accessibilityRole="button"
          style={[styles.button, busy && styles.disabled]}
          onPress={() => void redeemCode()}
        >
          <Text style={styles.buttonText}>{busy ? 'Đang xử lý…' : 'Nhận quyền xem camera'}</Text>
        </TouchableOpacity>
        {['none', 'rejected', 'declined'].includes(access.status) &&
          button('Hoặc gửi yêu cầu cho chủ camera', 'request')}
        {access.status === 'invited' && (
          <View style={styles.row}>
            {button('Chấp nhận lời mời', 'accept')}
            {button('Từ chối', 'decline')}
          </View>
        )}
        {access.status === 'revoked' && <Text style={styles.description}>Bạn cần mã chia sẻ mới từ chủ camera.</Text>}
      </>}

      <TouchableOpacity
        disabled={busy}
        accessibilityRole="button"
        style={styles.refresh}
        onPress={() => void run()}
      >
        <Text style={styles.refreshText}>Làm mới trạng thái quyền</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', padding: 16, borderRadius: 16, gap: 10, marginVertical: 12 },
  title: { fontWeight: '700', fontSize: 16, color: colors.textPrimary },
  subheading: { fontWeight: '700', fontSize: 14, color: colors.textPrimary, marginTop: 6 },
  description: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  message: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: -6 },
  credential: { color: colors.primary, fontSize: 24, fontWeight: '800', letterSpacing: 2 },
  link: { color: colors.primary, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { backgroundColor: colors.primary, padding: 12, borderRadius: 10, minHeight: 44, justifyContent: 'center' },
  buttonText: { color: '#fff', textAlign: 'center', fontWeight: '600' },
  secondaryButton: { backgroundColor: colors.primarySurface, padding: 12, borderRadius: 10, minHeight: 44, justifyContent: 'center' },
  secondaryButtonText: { color: colors.primary, textAlign: 'center', fontWeight: '700' },
  disabled: { opacity: 0.6 },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 10, padding: 12, fontSize: 16, color: colors.textPrimary, minHeight: 48 },
  member: { paddingVertical: 10, gap: 8, borderTopWidth: 1, borderColor: colors.divider },
  memberText: { color: colors.textPrimary, fontSize: 13 },
  refresh: { alignSelf: 'flex-start', paddingVertical: 8 },
  refreshText: { color: colors.primary, fontWeight: '600', fontSize: 13 },
});
