import { Role } from "@/types/user";

export function chatRoleKey(role: number): string {
  switch (role) {
    case Role.SuperAdmin:
      return "superAdmin";
    case Role.Admin:
      return "admin";
    case Role.Supervisor:
      return "supervisor";
    case Role.Tutor:
      return "tutor";
    case Role.Student:
      return "student";
    default:
      return "unknown";
  }
}

export function canCreateChat(role: number): boolean {
  return role === Role.Admin || role === Role.Supervisor;
}
