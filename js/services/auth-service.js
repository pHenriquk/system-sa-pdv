import {
  addRecord,
  countRecords,
  closeDatabase,
  getByIndex,
  getById,
} from "./database.js";

const SESSION_KEY = "system-sa-session";
const PASSWORD_ITERATIONS = 180_000;

function ensurePasswordCrypto() {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "A autenticação local requer HTTPS ou acesso por localhost em um navegador atualizado.",
    );
  }
}

async function derivePassword(password, salt) {
  ensurePasswordCrypto();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return new Uint8Array(bits);
}

function matchesHash(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export async function hasUsers() {
  return (await countRecords("users")) > 0;
}

export async function createFirstAdmin({ name, email, password }) {
  if (await hasUsers()) {
    throw new Error("A configuração inicial já foi concluída. Entre com sua conta.");
  }
  if (!name.trim() || !email.trim()) {
    throw new Error("Informe seu nome e e-mail.");
  }
  if (password.length < 10) {
    throw new Error("Use uma senha com pelo menos 10 caracteres.");
  }

  ensurePasswordCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await derivePassword(password, salt);
  const user = {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    role: "Administrador",
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  const id = await addRecord("users", user);
  const account = publicUser({ ...user, id });
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(account));
  return account;
}

export async function signIn(email, password) {
  ensurePasswordCrypto();
  const user = await getByIndex("users", "email", email.trim().toLowerCase());
  if (!user) throw new Error("E-mail ou senha incorretos.");

  const candidate = await derivePassword(password, user.salt);
  if (!matchesHash(candidate, new Uint8Array(user.passwordHash))) {
    throw new Error("E-mail ou senha incorretos.");
  }

  const account = publicUser(user);
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(account));
  return account;
}

export async function getCurrentUser() {
  const stored = sessionStorage.getItem(SESSION_KEY);
  if (!stored) return null;

  let session;
  try {
    session = JSON.parse(stored);
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }

  if (!Number.isSafeInteger(session?.id)) {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }

  const user = await getById("users", session.id);
  if (!user) {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
  return publicUser(user);
}

export function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
  closeDatabase();
}
