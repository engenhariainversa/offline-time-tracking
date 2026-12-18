// `ui` project: the screen rendered with jest-expo, real store over the mock transport.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAdminSessionStore } from '../viewmodel/useAdminSessionStore';
import { AdminLoginScreen } from './admin-login-screen';

beforeEach(() => useAdminSessionStore.getState().logout());

test('an empty form asks for the credentials', async () => {
  await render(<AdminLoginScreen />); // RNTL 14: render is async
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Enter the admin email and password.')).toBeTruthy();
});

test('valid credentials sign the admin in', async () => {
  await render(<AdminLoginScreen />);
  await fireEvent.changeText(screen.getByLabelText('Admin email'), 'admin@ott.local');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'admin123');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(useAdminSessionStore.getState().admin?.email).toBe('admin@ott.local'));
});
