// The client singleton. `src/services` never imports react-native: platform and version come from
// expo-application / expo-device (mocked under Jest).
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { createApiClient } from './client';
import { API_MODE, API_URL } from './config';
import { createMockTransport } from './mock';
import { FetchTransport } from './transport';

const platform = Device.osName === 'iOS' ? 'ios' : 'android';
const appHeader = `${platform}/${Application.nativeApplicationVersion ?? '0'}+${Application.nativeBuildVersion ?? '0'}`;

export const api = createApiClient({
  transport: API_MODE === 'http' ? new FetchTransport() : createMockTransport(),
  baseUrl: API_URL,
  appHeader,
});

export { ApiError, errorMessage } from './errors';
