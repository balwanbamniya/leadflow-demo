import { asc, inArray, sql } from "drizzle-orm";
import {
  changeTeamRole,
  deactivateTeamMember,
  reactivateTeamMember,
  resendInvite,
} from "@/actions/staff";
import { ExecutiveAvatar } from "@/components/brand/executive-avatar";
import { MutationForm } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { leads, user } from "@/db/schema";
import { requireOwner } from "@/lib/dal";
import { InviteDialog } from "./_components/invite-dialog";

type Member = Omit<typeof user.$inferSelect, "digestSentOn"> & {
  openLeads: number;
};

function statusOf(member: Member) {
  if (member.deactivatedAt)
    return { label: "Deactivated", variant: "neutral" as const };
  if (!member.emailVerified)
    return { label: "Invited", variant: "warning" as const };
  return { label: "Active", variant: "success" as const };
}

function MemberActions({
  member,
  isSelf,
}: {
  member: Member;
  isSelf: boolean;
}) {
  if (isSelf) {
    return <span className="text-xs text-muted-foreground">You</span>;
  }
  if (member.deactivatedAt) {
    return (
      <MutationForm
        action={reactivateTeamMember.bind(null, member.id)}
        label="Reactivate"
        successMessage={`${member.name} can sign in again`}
        variant="ghost"
      />
    );
  }
  const nextRole = member.role === "owner" ? "staff" : "owner";
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {!member.emailVerified && (
        <MutationForm
          action={resendInvite.bind(null, member.id)}
          label="Resend invite"
          successMessage="Invitation resent"
          variant="ghost"
        />
      )}
      <MutationForm
        action={changeTeamRole.bind(null, member.id, nextRole)}
        label={nextRole === "owner" ? "Make owner" : "Make staff"}
        successMessage={`${member.name} is now ${nextRole}`}
        variant="ghost"
      />
      <MutationForm
        action={deactivateTeamMember.bind(null, member.id)}
        label="Deactivate"
        successMessage={`${member.name} deactivated — open work handed back`}
        variant="ghost"
      />
    </div>
  );
}

/** Owner-only: who's on the team, and what they can do. */
export default async function StaffPage() {
  const me = await requireOwner();

  const members: Member[] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      role: user.role,
      deactivatedAt: user.deactivatedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      // Select-list SQL renders columns unqualified, so the outer row is named explicitly.
      openLeads: sql<number>`(
        select count(*)::int from ${leads}
        where ${leads.assignedTo} = "user"."id"
          and ${leads.status} in ('new', 'contacted', 'quote_sent')
      )`,
    })
    .from(user)
    .where(inArray(user.role, ["owner", "staff"]))
    .orderBy(asc(user.deactivatedAt), asc(user.role), asc(user.name));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="§ IX — Team"
        title="Staff"
        description="Owners see everything. Staff see their own leads, jobs and customers, plus enquiries nobody has picked up."
        actions={<InviteDialog />}
      />

      <Card>
        <CardContent>
          <ul>
            {members.map((member) => {
              const status = statusOf(member);
              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center gap-4 border-b border-hairline py-4 last:border-0"
                >
                  <ExecutiveAvatar name={member.name} image={member.image} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{member.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {member.email} · {member.openLeads} open leads
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">
                      {member.role}
                    </Badge>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </div>
                  <MemberActions member={member} isSelf={member.id === me.id} />
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
