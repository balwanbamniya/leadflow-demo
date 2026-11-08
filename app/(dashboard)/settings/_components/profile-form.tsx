"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { type ProfileFormState, updateProfile } from "@/actions/account";
import { ExecutiveAvatar } from "@/components/brand/executive-avatar";
import { FileUpload } from "@/components/file-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

const initialState: ProfileFormState = {};

export function ProfileForm({
  user,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    role: string | null;
  };
}) {
  const router = useRouter();
  const [image, setImage] = useState(user.image ?? "");
  const [state, formAction, isPending] = useActionState(
    updateProfile,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      toast.add({ title: "Profile updated", type: "success" });
      router.refresh();
    }
  }, [state.ok, router]);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="image" value={image} />

      <div className="flex items-center gap-4">
        <ExecutiveAvatar name={user.name} image={image || null} size="lg" />
        <div className="flex-1">
          <FileUpload
            folder={`leadflow/avatars/${user.id}`}
            accept="image/*"
            onUploadComplete={(file) => setImage(file.url)}
          />
        </div>
      </div>

      <div>
        <Label htmlFor="name">Name</Label>
        <Input
          key={user.name}
          id="name"
          name="name"
          defaultValue={user.name}
          className="mt-1"
        />
        {state.errors?.name && (
          <p className="mt-1 text-sm text-destructive">
            {state.errors.name[0]}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          value={user.email}
          disabled
          readOnly
          className="mt-1"
        />
      </div>

      <div>
        <Label>Role</Label>
        <div className="mt-1">
          <Badge variant="outline" className="capitalize">
            {user.role}
          </Badge>
        </div>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}
