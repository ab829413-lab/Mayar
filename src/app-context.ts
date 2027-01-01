import { createContext, useContext } from 'react';
import type { PaymentConfig } from './lib/licensing';
import type { Box } from './lib/model';

export interface Person { uid: string; email: string | null; displayName: string | null }
export interface App {
  box: Box;
  user: Person | null;
  /** النسخة الكاملة مفعّلة على هذا الحساب. */
  active: boolean;
  admin: boolean;
  pay: PaymentConfig;
  setPay: (p: PaymentConfig) => void;
  busy: boolean;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  /** هل يستطيع بدء ورقة جديدة؟ */
  canStart: boolean;
}
export const Ctx = createContext<App | null>(null);
export const useApp = (): App => useContext(Ctx)!;
