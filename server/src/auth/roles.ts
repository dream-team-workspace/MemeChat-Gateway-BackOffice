export const ataraxiaRoles = ["readonly", "publisher", "support", "audit"] as const;
export type AtaraxiaRole = (typeof ataraxiaRoles)[number];

export type OperatorRoleMap = Record<string, AtaraxiaRole[]>;

const knownRoles = new Set<string>(ataraxiaRoles);

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function parseRoleList(value: unknown, source: string): AtaraxiaRole[] {
  const roles = typeof value === "string" ? value.split(/[\s,]+/) : value;
  if (!Array.isArray(roles)) {
    throw new Error(`${source} must contain a list of known Ataraxia roles.`);
  }
  const result = new Set<AtaraxiaRole>();
  for (const role of roles) {
    if (typeof role !== "string") {
      throw new Error(`${source} must contain string Ataraxia roles.`);
    }
    const normalized = role.trim().toLowerCase();
    if (!normalized) continue;
    if (!knownRoles.has(normalized)) {
      throw new Error(`${source} contains unknown Ataraxia role "${role}".`);
    }
    result.add(normalized as AtaraxiaRole);
  }
  if (result.size === 0) {
    throw new Error(`${source} must contain at least one Ataraxia role.`);
  }
  return ataraxiaRoles.filter((role) => result.has(role));
}

/**
 * Trusted server-side operator role map. `ATARAXIA_OPERATOR_ROLES` is a JSON
 * object of verified Access/operator emails to Ataraxia role arrays.
 */
export function parseOperatorRoles(raw: string | undefined): OperatorRoleMap | null {
  if (!raw || !raw.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("ATARAXIA_OPERATOR_ROLES must be valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("ATARAXIA_OPERATOR_ROLES must map operator emails to role arrays.");
  }
  const result: OperatorRoleMap = {};
  for (const [email, roles] of Object.entries(parsed as Record<string, unknown>)) {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      throw new Error("ATARAXIA_OPERATOR_ROLES contains an invalid operator email.");
    }
    result[normalizedEmail] = parseRoleList(roles, `ATARAXIA_OPERATOR_ROLES[${normalizedEmail}]`);
  }
  return result;
}

/** Roles carried by a verified Cloudflare Access token (`roles` or `groups`). */
export function rolesFromClaims(claims: Record<string, unknown> | undefined): AtaraxiaRole[] {
  if (!claims) return [];
  const found = new Set<AtaraxiaRole>();
  for (const value of [claims.roles, claims.groups]) {
    const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    for (const entry of values) {
      if (typeof entry !== "string") continue;
      for (const token of entry.split(/[\s,]+/)) {
        const normalized = token.trim().toLowerCase();
        if (knownRoles.has(normalized)) found.add(normalized as AtaraxiaRole);
      }
    }
  }
  return ataraxiaRoles.filter((role) => found.has(role));
}

/**
 * Resolve Ataraxia operator roles. Explicit server-side mapping wins; local
 * development defaults to all roles; production defaults to read-only unless
 * the verified Access token carries a known role claim.
 */
export function resolveActorRoles(input: {
  email: string;
  claims?: Record<string, unknown>;
  isProduction: boolean;
  operatorRoles: OperatorRoleMap | null;
}): AtaraxiaRole[] {
  if (input.operatorRoles) {
    return input.operatorRoles[normalizeEmail(input.email)] ?? [];
  }
  if (!input.isProduction) return [...ataraxiaRoles];
  const claimed = rolesFromClaims(input.claims);
  return claimed.length ? claimed : ["readonly"];
}
