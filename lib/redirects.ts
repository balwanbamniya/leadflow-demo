type Role = "owner" | "staff" | "customer";

export function homeFor(role: Role | null | undefined) {
  return role === "customer" ? "/customer-portal" : "/dashboard";
}

/**
 * Where to land after sign-in: the `?next=` path the proxy captured, but only
 * a same-site path inside the area this role can open — never an absolute or
 * protocol-relative URL (open redirect), never the other role's area.
 */
export function postLoginPath(
  next: string | null | undefined,
  role: Role | null | undefined,
) {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\")
  ) {
    return homeFor(role);
  }
  const isPortalPath =
    next === "/customer-portal" || next.startsWith("/customer-portal/");
  return isPortalPath === (role === "customer") ? next : homeFor(role);
}
