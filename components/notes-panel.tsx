import { deleteNote } from "@/actions/leads";
import { MutationForm } from "@/components/mutation-form";
import { formatDateTime } from "@/lib/format";
import { NoteForm } from "./note-form";

export type PanelNote = {
  id: string;
  body: string;
  createdAt: Date;
  authorId: string | null;
  author: { name: string } | null;
};

/** Internal notes, newest first, with an add box on top. */
export function NotesPanel({
  notes,
  target,
  viewerId,
  viewerIsOwner,
}: {
  notes: PanelNote[];
  target: { leadId?: string; customerId?: string };
  viewerId: string;
  viewerIsOwner: boolean;
}) {
  return (
    <div className="space-y-4">
      <NoteForm target={target} />
      <ol className="space-y-3">
        {notes.map((note) => (
          <li
            key={note.id}
            className="border-l-2 border-ornament/50 pl-4 text-sm"
          >
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium text-foreground">
                {note.author?.name ?? "Former team member"}
                <span className="ml-2 text-xs font-normal tabular text-muted-foreground">
                  {formatDateTime(note.createdAt)}
                </span>
              </p>
              {(viewerIsOwner || note.authorId === viewerId) && (
                <MutationForm
                  action={deleteNote.bind(null, note.id)}
                  label="Delete"
                  successMessage="Note deleted"
                  variant="ghost"
                />
              )}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {note.body}
            </p>
          </li>
        ))}
        {notes.length === 0 && (
          <li className="font-nouveau text-sm italic text-muted-foreground">
            No notes yet — only the team can see them.
          </li>
        )}
      </ol>
    </div>
  );
}
