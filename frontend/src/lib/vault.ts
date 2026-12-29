/**
 * What an operator keeps on this computer, always sealed with AES-256-GCM.
 * With online accounts the key comes from the account after sign-in, so the sealed data and
 * its key are never stored in the same place. Without them, the password makes the key
 * (PBKDF2, 600,000 rounds). The sealed data itself is never sent anywhere.
 */
const ACCOUNTS = "sevaidesk.accounts";
const ROUNDS = 600_000;

export interface Account {
  id: string;
  name: string;
  centre: string;
  /** Given at sign-up. Settings may hold newer ones. */
  phone?: string;
  state?: string;
  salt: string;
  proof: string;
}
export interface Session {
  account: Account;
  key: CryptoKey;
}

const encode64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const decode64 = (s: string) =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function accounts(): Account[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(ACCOUNTS) ?? "[]");
    return Array.isArray(list) ? (list as Account[]) : [];
  } catch {
    return [];
  }
}
function keep(list: Account[]) {
  if (list.length) localStorage.setItem(ACCOUNTS, JSON.stringify(list));
  else localStorage.removeItem(ACCOUNTS);
}

async function keyFrom(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as BufferSource,
      iterations: ROUNDS,
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** An online account. The key cannot be read back out of the browser's key store. */
export async function cloudSession(profile: {
  id: string;
  name: string;
  centre: string;
  phone?: string;
  state?: string;
  vault_key: string;
}): Promise<Session> {
  const raw = decode64(profile.vault_key) as BufferSource;
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const { id, name, centre, phone, state } = profile;
  return {
    account: { id, name, centre, phone, state, salt: "", proof: "" },
    key,
  };
}

/** The random 12-byte nonce goes in front of the sealed bytes. */
export async function seal(
  key: CryptoKey,
  data: Uint8Array,
): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      data as BufferSource,
    ),
  );
  const out = new Uint8Array(12 + sealed.length);
  out.set(iv);
  out.set(sealed, 12);
  return out;
}
export async function unseal(
  key: CryptoKey,
  data: Uint8Array,
): Promise<Uint8Array> {
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: data.slice(0, 12) },
      key,
      data.slice(12),
    ),
  );
}

export async function createAccount(
  who: { name: string; centre: string; phone: string; state: string },
  password: string,
): Promise<Session> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await keyFrom(password, salt);
  const account: Account = {
    id: crypto.randomUUID(),
    name: who.name.trim(),
    centre: who.centre.trim(),
    phone: who.phone,
    state: who.state,
    salt: encode64(salt),
    proof: encode64(await seal(key, new TextEncoder().encode("sevaidesk"))),
  };
  keep([...accounts(), account]);
  return { account, key };
}

/** null when the password is wrong. */
export async function signIn(
  account: Account,
  password: string,
): Promise<Session | null> {
  const key = await keyFrom(password, decode64(account.salt));
  try {
    await unseal(key, decode64(account.proof));
    return { account, key };
  } catch {
    return null;
  }
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("sevaidesk", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("sealed");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function store<T>(
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction("sealed", mode);
      const r = work(t.objectStore("sealed"));
      t.oncomplete = () => resolve(r.result);
      t.onabort = t.onerror = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export async function put(s: Session, name: string, data: Uint8Array) {
  const sealed = await seal(s.key, data);
  await store("readwrite", (x) => x.put(sealed, `${s.account.id}/${name}`));
}
export async function get(
  s: Session,
  name: string,
): Promise<Uint8Array | null> {
  const found = await store<unknown>("readonly", (x) =>
    x.get(`${s.account.id}/${name}`),
  );
  return found instanceof Uint8Array ? unseal(s.key, found) : null;
}
export function drop(s: Session, name: string) {
  return store("readwrite", (x) => x.delete(`${s.account.id}/${name}`));
}
export async function names(s: Session, prefix: string): Promise<string[]> {
  const own = `${s.account.id}/${prefix}`;
  const keys = await store("readonly", (x) =>
    x.getAllKeys(IDBKeyRange.bound(own, own + "\uffff")),
  );
  return keys.map((k) => String(k).slice(s.account.id.length + 1));
}

/** Removes the account with everything sealed under it. */
export async function deleteAccount(s: Session) {
  await store("readwrite", (x) =>
    x.delete(IDBKeyRange.bound(`${s.account.id}/`, `${s.account.id}/\uffff`)),
  );
  const left = accounts().filter((a) => a.id !== s.account.id);
  keep(left);
  if (!left.length) indexedDB.deleteDatabase("sevaidesk");
}

/** Packs plain values and files into one block of bytes, so they can be sealed together. */
export async function pack(value: unknown): Promise<Uint8Array> {
  const files: Blob[] = [];
  const text = JSON.stringify(value, (_, v: unknown) =>
    v instanceof Blob
      ? { $file: files.push(v) - 1, size: v.size, type: v.type }
      : v,
  );
  const head = new TextEncoder().encode(text);
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, head.length);
  return new Uint8Array(await new Blob([size, head, ...files]).arrayBuffer());
}
export function unpack(data: Uint8Array): unknown {
  const length = new DataView(data.buffer, data.byteOffset).getUint32(0);
  const text = new TextDecoder().decode(data.subarray(4, 4 + length));
  const files: { size: number; type: string }[] = [];
  JSON.parse(text, (_, v) => {
    if (v && typeof v === "object" && "$file" in v) files[v.$file] = v;
    return v;
  });
  let at = 4 + length;
  const blobs = files.map((f) => {
    const blob = new Blob([data.slice(at, at + f.size)], { type: f.type });
    at += f.size;
    return blob;
  });
  return JSON.parse(text, (_, v) =>
    v && typeof v === "object" && "$file" in v ? blobs[v.$file] : v,
  );
}
