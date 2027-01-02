import crypto from "crypto";

import { env } from "../config/env";
import { logger } from "../utils/logger";
import { hashPassword, timingSafeEqualStrings, verifyPassword } from "../utils/password";
import { appStateStoreService } from "./app-state-store.service";
import { prisma } from "./prisma.service";
import { AppError } from "../middleware/error.middleware";

export type BDRole = "BD Executive" | "BD Manager";
export type AuthRole = "CEO" | "Managing Director" | "Admin" | "TA Manager" | "Recruiter" | "Viewer" | BDRole;

export const isBDRole = (role: string | undefined): role is BDRole =>
  role === "BD Executive" || role === "BD Manager";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  createdAt: string;
}

interface SignedAuthPayload {
  jti: string;
  user: AuthUser;
  createdAt: string;
  expiresAt: string;
}

export const founderRoles = new Set<AuthRole>(["CEO", "Managing Director", "Admin"]);

export const isFounderRole = (role: string | undefined): boolean => {
  return founderRoles.has(normalizeAuthRole(role));
};

const COMPANY_EMAIL_DOMAIN = "@agodly.com";
const SIGNED_TOKEN_VERSION = "v1";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_PREFIX = "auth-session:v2:";
const DEV_SIGNING_SECRET = "agodly-ats-local-dev-secret";

class AuthService {
  async login(email: string, password: string): Promise<{ token: string; user: AuthUser } | null> {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const normalizedPassword = String(password || "");

    const adminUser = this.tryAdminLogin(normalizedEmail, normalizedPassword);
    if (adminUser) {
      return this.createSession(adminUser);
    }

    const stateUser = await this.findPasswordUser(normalizedEmail, normalizedPassword);
    if (stateUser) {
      return this.createSession(stateUser);
    }

    return null;
  }

  // A signed token also needs a live grant. Each login owns a distinct row,
  // so a concurrent logout cannot overwrite a different session's revocation.
  async getSession(token: string, { requireActive = true } = {}): Promise<AuthSession | null> {
    const cleanToken = token.trim();
    const payload = this.decodeSignedPayload(cleanToken);
    if (!payload?.user || !payload.createdAt || !payload.jti) return null;
    const expiresAt = Date.parse(payload.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
    const user = this.normalizeSignedUser(payload.user);
    if (!user) return null;
    try {
      const grant = await prisma.runtimeState.findUnique({
        where: { key: SESSION_PREFIX + payload.jti }, select: { value: true }
      });
      if (grant?.value !== expiresAt) return null;

      // Signed roles are a snapshot. Check the current directory even for ATS
      // tokens, since a user may have moved into or out of BD since login.
      if (user.id === "usr-admin") {
        if (user.role !== "Managing Director" || user.email !== env.adminEmail.trim().toLowerCase() || !env.adminPassword) return null;
      } else {
        const account = await this.currentAccount(user.email, user.id);
        if (!account || account.role !== user.role || ((requireActive || isBDRole(user.role)) && !account.active)) {
          await this.logout(cleanToken);
          return null;
        }
      }
    } catch {
      throw new AppError("Session verification unavailable. Please retry.", 503);
    }
    return { token: cleanToken, user, createdAt: payload.createdAt };
  }

  async logout(token: string): Promise<void> {
    const payload = this.decodeSignedPayload(token.trim());
    if (!payload?.jti) return;
    try {
      await prisma.runtimeState.deleteMany({ where: { key: SESSION_PREFIX + payload.jti } });
    } catch {
      throw new AppError("Sign-out could not be saved. Please retry.", 503);
    }
  }

  private tryAdminLogin(normalizedEmail: string, normalizedPassword: string): AuthUser | null {
    const adminEmail = String(env.adminEmail || "").trim().toLowerCase();
    const adminPassword = String(env.adminPassword || "");

    if (!adminEmail || !adminPassword) return null;
    if (!timingSafeEqualStrings(normalizedEmail, adminEmail)) return null;
    if (!timingSafeEqualStrings(normalizedPassword, adminPassword)) return null;

    return {
      id: "usr-admin",
      name: "Admin User",
      email: adminEmail,
      role: "Managing Director"
    };
  }

  private async createSession(user: AuthUser): Promise<{ token: string; user: AuthUser }> {
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    const jti = crypto.randomUUID();
    const token = this.createSignedToken({
      jti,
      user,
      createdAt,
      expiresAt
    });

    try {
      await prisma.$transaction([
        prisma.runtimeState.deleteMany({ where: {
          key: { startsWith: SESSION_PREFIX }, updatedAt: { lt: new Date(Date.now() - SESSION_TTL_MS) }
        } }),
        prisma.runtimeState.create({ data: { key: SESSION_PREFIX + jti, value: Date.parse(expiresAt) } })
      ]);
    } catch {
      throw new AppError("Sign-in is temporarily unavailable. Please retry.", 503);
    }
    return { token, user };
  }

  private createSignedToken(payload: SignedAuthPayload): string {
    const encodedPayload = this.encodeBase64Url(JSON.stringify(payload));
    const signature = this.signPayload(encodedPayload);
    return `${SIGNED_TOKEN_VERSION}.${encodedPayload}.${signature}`;
  }

  private decodeSignedPayload(token: string): SignedAuthPayload | null {
    const [version, encodedPayload, signature] = token.split(".");
    if (version !== SIGNED_TOKEN_VERSION || !encodedPayload || !signature) return null;

    const expectedSignature = this.signPayload(encodedPayload);
    if (!this.safeEqual(signature, expectedSignature)) return null;

    try {
      return JSON.parse(this.decodeBase64Url(encodedPayload)) as SignedAuthPayload;
    } catch {
      return null;
    }
  }

  private normalizeSignedUser(user: Partial<AuthUser>): AuthUser | null {
    const email = String(user.email || "").trim().toLowerCase();
    const id = String(user.id || email).trim();
    if (!email || !id) return null;

    return {
      id,
      name: String(user.name || email.split("@")[0]),
      email,
      role: normalizeAuthRole(user.role)
    };
  }

  private signPayload(encodedPayload: string): string {
    return crypto.createHmac("sha256", this.getSigningSecret()).update(encodedPayload).digest("base64url");
  }

  private getSigningSecret(): string {
    if (env.authTokenSecret) return env.authTokenSecret;
    if (env.isProduction) {
      // Should be unreachable: startup fails fast when this is missing in production.
      throw new Error("AUTH_TOKEN_SECRET is not configured");
    }
    return DEV_SIGNING_SECRET;
  }

  private safeEqual(left: string, right: string): boolean {
    return timingSafeEqualStrings(left, right);
  }

  private encodeBase64Url(value: string): string {
    return Buffer.from(value, "utf8").toString("base64url");
  }

  private decodeBase64Url(value: string): string {
    return Buffer.from(value, "base64url").toString("utf8");
  }

  /** Hash and store a stored user's password server-side. Returns false if not found. */
  async setUserPassword(identifier: { id?: string; email?: string }, newPassword: string): Promise<boolean> {
    return appStateStoreService.setUserPassword(identifier, hashPassword(newPassword));
  }

  private async currentAccount(email: string, expectedId?: string) {
    // Read the committed directory across workers. Keep large upload histories
    // and other unrelated ATS collections out of the per-request check.
    const [directory] = await prisma.$queryRaw<{ users: string | null }[]>`
      SELECT json_extract(value, '$.users') AS users FROM RuntimeState WHERE key = 'app-state'`;
    const users: Record<string, unknown>[] = !directory && !expectedId
      ? await appStateStoreService.getUsers() // Initial sign-in can import a legacy file.
      : JSON.parse(directory?.users ?? "[]");
    if (!Array.isArray(users)) return null;
    const matches = users.filter(item => String(item?.email || "").trim().toLowerCase() === email);
    if (matches.length !== 1) return null;
    const record = matches[0];
    const id = String(record.id || email).trim();
    if (!id || id === "usr-admin" || (expectedId && id !== expectedId)) return null;
    if (users.some(item => item !== record && String(item?.id || "").trim() === id)) return null;
    const role = normalizeAuthRole(String(record.role || ""));
    const status = record.status ?? (isBDRole(role) ? "" : "Active");
    return { id, role, record, active: String(status).trim().toLowerCase() === "active" };
  }

  private async findPasswordUser(email: string, password: string): Promise<AuthUser | null> {
    if (!email.endsWith(COMPANY_EMAIL_DOMAIN)) return null;

    const account = await this.currentAccount(email);
    if (!account?.active) return null;
    const { id, role, record } = account;

    const storedHash = String(record.passwordHash || "").trim();
    if (!storedHash) return null;

    const { valid, needsUpgrade } = verifyPassword(password, storedHash);
    if (!valid) return null;

    if (needsUpgrade) {
      // We have the plaintext at login, so transparently migrate legacy SHA-256
      // hashes to scrypt. Best-effort: never block a valid login on a write error.
      try {
        await this.setUserPassword({ id: String(record.id || ""), email }, password);
      } catch (error) {
        logger.warn("Failed to upgrade legacy password hash", {
          email,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    return {
      id,
      name: String(record.name || email.split("@")[0]),
      email,
      role
    };
  }
}

const normalizeAuthRole = (role: string | undefined): AuthRole => {
  const normalized = String(role || "Recruiter").trim();
  if (/^BD\s+Executive$/i.test(normalized)) return "BD Executive";
  if (/^BD\s+Manager$/i.test(normalized)) return "BD Manager";
  if (normalized === "CEO") return "CEO";
  if (normalized === "MD" || normalized === "Managing Director") return "Managing Director";
  if (normalized === "Admin") return "Admin";
  if (normalized === "TA Manager") return "TA Manager";
  if (normalized === "Viewer") return "Viewer";
  return "Recruiter";
};

export const authService = new AuthService();
