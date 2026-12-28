const DB_NAME = 'spendglow_local_db';
const DB_VERSION = 1;

export interface UserProfile {
  userId: string;
  username: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
}

export interface TxRecord {
  id: string;
  userId: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  date: string;
}

export interface BudgetRecord {
  key: string; // `${userId}:${month}`
  userId: string;
  month: string;
  monthlyBudget: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('users')) {
        const u = db.createObjectStore('users', { keyPath: 'userId' });
        u.createIndex('by_username', 'username', { unique: true });
      }
      if (!db.objectStoreNames.contains('transactions')) {
        const t = db.createObjectStore('transactions', { keyPath: 'id' });
        t.createIndex('by_user', 'userId', { unique: false });
      }
      if (!db.objectStoreNames.contains('budgets')) {
        db.createObjectStore('budgets', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function hashPassword(plain: string): Promise<string> {
  const buf = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function registerUser(
  username: string,
  displayName: string,
  password: string
): Promise<UserProfile> {
  const cleanUser = username.trim().toLowerCase();
  const existing = await findUserByUsername(cleanUser);
  if (existing) {
    throw new Error('Username already exists on this device.');
  }

  const profile: UserProfile = {
    userId: `usr-${crypto.randomUUID()}`,
    username: cleanUser,
    displayName: displayName.trim() || cleanUser,
    passwordHash: await hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('users', 'readwrite');
    tx.objectStore('users').put(profile);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return profile;
}

export async function findUserByUsername(
  username: string
): Promise<UserProfile | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('users', 'readonly');
    const idx = tx.objectStore('users').index('by_username');
    const req = idx.get(username.trim().toLowerCase());
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function loginUser(
  username: string,
  password: string
): Promise<UserProfile> {
  const user = await findUserByUsername(username);
  if (!user) throw new Error('Account not found on this device.');
  const hash = await hashPassword(password);
  if (hash !== user.passwordHash) throw new Error('Incorrect password.');
  return user;
}

export async function getUserTransactions(userId: string): Promise<TxRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readonly');
    const idx = tx.objectStore('transactions').index('by_user');
    const req = idx.getAll(userId);
    req.onsuccess = () => {
      const rows = (req.result as TxRecord[]) ?? [];
      rows.sort((a, b) => b.date.localeCompare(a.date));
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putTransaction(record: TxRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readwrite');
    tx.objectStore('transactions').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTransactionById(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readwrite');
    tx.objectStore('transactions').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getUserBudget(
  userId: string,
  month: string
): Promise<number | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('budgets', 'readonly');
    const req = tx.objectStore('budgets').get(`${userId}:${month}`);
    req.onsuccess = () => resolve(req.result?.monthlyBudget ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function setUserBudget(
  userId: string,
  month: string,
  monthlyBudget: number
): Promise<void> {
  const db = await openDb();
  const record: BudgetRecord = {
    key: `${userId}:${month}`,
    userId,
    month,
    monthlyBudget,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('budgets', 'readwrite');
    tx.objectStore('budgets').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}