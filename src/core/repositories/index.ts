import { getActiveBackendProvider } from '../config/env';
import type { PortalBackend } from './interfaces';
import { localBackend } from './local/localBackend';
import { firebaseBackend } from './firebase/firebaseBackend';

export const portalBackend: PortalBackend =
  getActiveBackendProvider() === 'firebase' ? firebaseBackend : localBackend;
