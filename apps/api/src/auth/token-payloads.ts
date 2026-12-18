/** Admin and device tokens share JWT_SECRET; `typ` keeps one from being accepted as the other. */
export interface AdminTokenPayload {
  typ: 'admin';
  sub: string; // admin user id
  cid: string; // company id
}

export interface DeviceTokenPayload {
  typ: 'device';
  sub: string; // device id
  ver: number; // devices.token_version at issue time
}

export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}
