const autoUser = {
  uid: 'auto_cloud_user',
  email: 'user@jamiyati.app',
  emailVerified: true,
  displayName: 'عضو',
};

export const db: any = {};
export const auth: any = { currentUser: autoUser };
export const googleProvider: any = {};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo?: any[];
  };
}

export function handleFirestoreError(
  error: unknown,
  _operationType: OperationType,
  _path: string | null
): void {
  console.warn('Cloud notice:', error);
}

export async function testFirestoreConnection(): Promise<boolean> {
  return true;
}
