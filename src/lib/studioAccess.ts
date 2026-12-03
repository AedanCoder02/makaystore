/**
 * Who may edit the Studio: admins, and back-office accounts an admin granted
 * the 'studio' permission. Reads Clerk publicMetadata (role, roles[],
 * permissions[]), which only the backend admin API can write. Shared by the
 * save endpoint, the Studio page and the seller sidebar so all three agree.
 */
export function canEditStudio(meta: Record<string, unknown> | null | undefined): boolean {
  const role = meta?.role as string | undefined;
  const roles = (meta?.roles as string[] | undefined) ?? [];
  const permissions = (meta?.permissions as string[] | undefined) ?? [];
  if (role === 'admin' || roles.includes('admin')) return true;
  const staff = ['seller', 'worker', 'supervisor'];
  const isStaff = (!!role && staff.includes(role)) || roles.some(r => staff.includes(r));
  return isStaff && permissions.includes('studio');
}
