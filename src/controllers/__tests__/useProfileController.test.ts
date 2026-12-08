import { act, renderHook } from '@testing-library/react-native';

import { fetchPersonProfile, updateOwnProfile } from '@/api/peopleApi';
import { useProfileController } from '@/controllers/useProfileController';
import { useSettingsController } from '@/controllers/useSettingsController';
import { pickAvatarImage } from '@/services/avatarService';
import { useAuthStore } from '@/store/useAuthStore';
import { PersonProfile } from '@/types/domain';

jest.mock('@/constants/config', () => ({ HAS_FIREBASE_CONFIG: true, PROFILE: { maxNameChars: 60 } }));
jest.mock('@/api/peopleApi', () => ({
  fetchPersonProfile: jest.fn(),
  updateOwnProfile: jest.fn(async () => undefined),
}));
jest.mock('@/services/avatarService', () => ({ pickAvatarImage: jest.fn() }));
jest.mock('@/services/authService', () => ({ currentUserEmail: jest.fn(() => 'pooja@site.com') }));
jest.mock('@/controllers/useAuthController', () => ({ performSignOut: jest.fn(async () => undefined) }));
jest.mock('@/controllers/useSettingsController', () => ({ useSettingsController: jest.fn() }));

const me: PersonProfile = {
  id: 'worker-9',
  name: 'Pooja Devi',
  role: 'Helper',
  appRole: 'worker',
  color: '#a142f4',
};

describe('useProfileController', () => {
  const refreshSettings = jest.fn(async () => undefined);
  beforeEach(() => {
    jest.clearAllMocks();
    (updateOwnProfile as jest.Mock).mockResolvedValue(undefined);
    refreshSettings.mockResolvedValue(undefined);
    jest.mocked(useSettingsController).mockReturnValue({
      version: '1.0.0',
      location: null,
      onLocationAction: jest.fn(async () => undefined),
      notificationAccess: null,
      notificationsOn: false,
      setNotifications: jest.fn(async () => undefined),
      busy: false,
      refresh: refreshSettings,
    });
    useAuthStore.setState({ profile: me });
  });

  it('shows the signed-in email', () => {
    const { result } = renderHook(() => useProfileController());
    expect(result.current.email).toBe('pooja@site.com');
  });

  it('reloads the signed-in profile from the server so dashboard edits are shown', async () => {
    const latest = { ...me, email: 'crew@example.com', phone: '+9779800000000' };
    jest.mocked(fetchPersonProfile).mockResolvedValueOnce(latest);
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.refresh());

    expect(fetchPersonProfile).toHaveBeenCalledWith(me.id, 'server');
    expect(refreshSettings).toHaveBeenCalledTimes(1);
    expect(result.current.profile).toEqual(latest);
    expect(result.current.refreshing).toBe(false);
  });

  it('keeps the current profile when a refresh fails', async () => {
    jest.mocked(fetchPersonProfile).mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.refresh());

    expect(result.current.profile).toEqual(me);
    expect(result.current.error).toContain("Couldn't refresh");
    expect(result.current.refreshing).toBe(false);
  });

  it('ignores overlapping refreshes and clears the spinner when the request finishes', async () => {
    let resolveProfile!: (profile: PersonProfile) => void;
    jest.mocked(fetchPersonProfile).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveProfile = resolve;
        })
    );
    const { result } = renderHook(() => useProfileController());
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.refresh();
    });
    expect(result.current.refreshing).toBe(true);

    await act(() => result.current.refresh());
    expect(fetchPersonProfile).toHaveBeenCalledTimes(1);
    expect(refreshSettings).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveProfile(me);
      await pending;
    });
    expect(result.current.refreshing).toBe(false);
  });

  it('does not overwrite a profile saved while a refresh was in flight', async () => {
    let resolveProfile!: (profile: PersonProfile) => void;
    jest.mocked(fetchPersonProfile).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveProfile = resolve;
        })
    );
    const { result } = renderHook(() => useProfileController());
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.refresh();
    });
    const edited = { ...me, name: 'New local name' };
    act(() => useAuthStore.getState().setProfile(edited));
    await act(async () => {
      resolveProfile(me);
      await pending;
    });
    expect(result.current.profile).toEqual(edited);
    expect(result.current.refreshing).toBe(false);
  });

  it('reports settings refresh failures and clears the spinner', async () => {
    jest.mocked(fetchPersonProfile).mockResolvedValueOnce(me);
    refreshSettings.mockRejectedValueOnce(new Error('settings unavailable'));
    const { result } = renderHook(() => useProfileController());
    await act(() => result.current.refresh());
    expect(result.current.error).toContain("Couldn't refresh");
    expect(result.current.refreshing).toBe(false);
  });

  it('saves a new name, trimmed, and shows it once stored', async () => {
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.saveName('  Pooja D.  '));

    expect(updateOwnProfile).toHaveBeenCalledWith('worker-9', { name: 'Pooja D.' });
    expect(useAuthStore.getState().profile?.name).toBe('Pooja D.');
  });

  it('does not write an unchanged or blank name', async () => {
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.saveName('Pooja Devi'));
    await act(() => result.current.saveName('   '));

    expect(updateOwnProfile).not.toHaveBeenCalled();
  });

  it('keeps the old name on screen and says so when saving fails', async () => {
    (updateOwnProfile as jest.Mock).mockRejectedValue(new Error('permission-denied'));
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.saveName('Someone Else'));

    expect(useAuthStore.getState().profile?.name).toBe('Pooja Devi');
    expect(result.current.error).toBeTruthy();
    expect(result.current.saving).toBe(false);
  });

  it('saves a picked photo', async () => {
    (pickAvatarImage as jest.Mock).mockResolvedValue('data:image/jpeg;base64,AAA');
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.changeAvatar());

    expect(updateOwnProfile).toHaveBeenCalledWith('worker-9', { avatar: 'data:image/jpeg;base64,AAA' });
    expect(useAuthStore.getState().profile?.avatar).toBe('data:image/jpeg;base64,AAA');
  });

  it('changes nothing when the picker is cancelled', async () => {
    (pickAvatarImage as jest.Mock).mockResolvedValue(null);
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.changeAvatar());

    expect(updateOwnProfile).not.toHaveBeenCalled();
  });

  it('removes the photo by storing an empty value (Firestore rejects undefined)', async () => {
    useAuthStore.setState({ profile: { ...me, avatar: 'data:image/jpeg;base64,AAA' } });
    const { result } = renderHook(() => useProfileController());

    await act(() => result.current.removeAvatar());

    expect(updateOwnProfile).toHaveBeenCalledWith('worker-9', { avatar: '' });
    expect(useAuthStore.getState().profile?.avatar).toBe('');
  });
});
