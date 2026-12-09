import { getPrisma } from "../../shared/db.ts";

export function findMemberByUserId(accountUserId: string) {
  return getPrisma().appMember.findUnique({ where: { accountUserId } });
}

export function findAdminMember() {
  return getPrisma().appMember.findFirst({ where: { role: "admin" } });
}

export function listMembers() {
  return getPrisma().appMember.findMany({
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });
}

export function createMember(data: {
  accountUserId: string;
  email: string | null;
  name: string | null;
  role: "admin" | "moderator";
}) {
  return getPrisma().appMember.create({ data });
}

export function updateMemberProfile(
  accountUserId: string,
  data: { email: string | null; name: string | null },
) {
  return getPrisma().appMember.update({
    where: { accountUserId },
    data,
  });
}

export function deleteMember(accountUserId: string) {
  return getPrisma().appMember.delete({ where: { accountUserId } });
}

/// Demotes `from` before promoting `to`: the single-admin partial unique index
/// rejects a transaction that would briefly hold two admins.
export function transferAdmin(
  fromAccountUserId: string,
  toAccountUserId: string,
) {
  return getPrisma().$transaction(async (tx) => {
    await tx.appMember.update({
      where: { accountUserId: fromAccountUserId },
      data: { role: "moderator" },
    });
    return tx.appMember.update({
      where: { accountUserId: toAccountUserId },
      data: { role: "admin" },
    });
  });
}
