import '../global.css';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAdminSessionStore } from '@/features/admin-session/viewmodel/useAdminSessionStore';
import { useDeviceStore } from '@/features/device-setup/viewmodel/useDeviceStore';
import { appForeground } from '@/services/signal';
import { ThemeProvider, useSchemeName } from '@/ui/theme-provider';

void SplashScreen.preventAutoHideAsync();

type Route = '/' | '/setup' | '/punch';

/** Screens reachable while the phone is assigned (the redirect leaves them alone). */
const ASSIGNED_ROUTES = ['/punch', '/employees', '/pending', '/batches'];

/**
 * The visible route follows the device state:
 *   assigned                      → /punch (works offline, no admin needed)
 *   unassigned + admin signed in  → /setup (pick the support point)
 *   unassigned                    → / (admin login)
 */
function useFlowRedirect() {
  const status = useDeviceStore((s) => s.status);
  const adminSignedIn = useAdminSessionStore((s) => s.token !== null);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'booting') return;
    void SplashScreen.hideAsync();
    const target: Route = status === 'assigned' ? '/punch' : adminSignedIn ? '/setup' : '/';
    const current = `/${segments[0] ?? ''}`;
    if (status === 'assigned' && ASSIGNED_ROUTES.includes(current)) return;
    if (current !== target) router.replace(target);
  }, [status, adminSignedIn, segments, router]);
}

function Navigator() {
  const scheme = useSchemeName();
  useFlowRedirect();

  useEffect(() => {
    void useDeviceStore.getState().restore();
    // Viewmodels do not import react-native: the view turns AppState into a signal.
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') appForeground.emit();
    });
    return () => sub.remove();
  }, []);

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: 'transparent' } }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <Navigator />
    </ThemeProvider>
  );
}
