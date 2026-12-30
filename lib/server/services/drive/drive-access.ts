import { AppError } from "../../middleware/error.middleware";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import type { DriveFolderMapping } from "./drive-config";

export type Staff = Record<string, unknown>;
const active = (record: Staff) => String(record.status || "").trim().toLowerCase() === "active";

export function verifyDriveAccess(user: AuthenticatedRequest["authUser"], users: Staff[], folders: DriveFolderMapping[]) {
  const executives = users.filter((record) => record.id === user.id);
  const staff = executives[0];
  const role = staff?.role === "MD" ? "Managing Director" : staff?.role;
  if (user.id === "usr-admin" || executives.length !== 1 || !active(staff) ||
      !["CEO", "Managing Director"].includes(user.role) || role !== user.role ||
      !user.email || String(staff.email || "").trim().toLowerCase() !== user.email.toLowerCase()) {
    throw new AppError("Active executive account required", 403);
  }
  for (const folder of folders) {
    const owners = users.filter((record) => record.id === folder.ownerUserId);
    if (owners.length !== 1 || !active(owners[0]) || !["Recruiter", "TA Manager"].includes(String(owners[0].role))) {
      throw new AppError("Drive folder ownership mapping requires review", 503);
    }
  }
}
