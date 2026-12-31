import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Clock, Info, Pencil, StickyNote, Trash2 } from "lucide-react";
import type { Course, FlatLesson } from "@/data/courses";
import {
  addNote,
  deleteNote,
  formatTimestamp,
  parseTimestamp,
  updateNote,
  useCourseNotes,
  type LessonNote,
} from "@/hooks/use-lesson-notes";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const TS_ERROR = "Use m:ss, e.g. 4:30";
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Personal notes for the current lesson (or the whole course), saved on this device. */
export function NotesPanel({
  course,
  lessons,
  lessonId,
}: {
  course: Course;
  lessons: FlatLesson[];
  lessonId: string;
}) {
  const notes = useCourseNotes(course.slug);
  const [scope, setScope] = useState<"lesson" | "all">("lesson");
  const [text, setText] = useState("");
  const [ts, setTs] = useState("");
  const [error, setError] = useState("");

  const shown = scope === "lesson" ? notes.filter((n) => n.lesson === lessonId) : notes;
  const lessonById = new Map(lessons.map((l) => [l.id, l]));

  const save = () => {
    const at = parseTimestamp(ts);
    if (at === null) return setError(TS_ERROR);
    if (!addNote(course.slug, lessonId, text, at)) return;
    setText("");
    setTs("");
    setError("");
  };

  return (
    <div className="space-y-6">
      <p className="flex items-center gap-2 rounded-md bg-secondary px-3 py-2 text-xs font-semibold text-navy">
        <Info className="h-4 w-4 shrink-0" />
        Demo · notes are saved on this device only
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="rounded-lg border border-border p-4"
      >
        <Textarea
          aria-label="Note"
          placeholder="Write a note for this lesson…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              save();
            }
          }}
          rows={3}
        />
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <div>
            <div className="relative">
              <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Timestamp (optional)"
                aria-invalid={!!error}
                aria-describedby={error ? "note-ts-error" : undefined}
                placeholder="m:ss"
                value={ts}
                onChange={(e) => {
                  setTs(e.target.value);
                  setError("");
                }}
                className="w-28 pl-8"
              />
            </div>
            {error && (
              <p id="note-ts-error" className="mt-1 text-xs font-medium text-destructive">
                {error}
              </p>
            )}
          </div>
          <Button type="submit" disabled={!text.trim()} className="ml-auto">
            Save note
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          ⌘/Ctrl + Enter to save · Notes are saved on this device.
        </p>
      </form>

      <div className="flex items-center gap-2" role="group" aria-label="Which notes to show">
        {(["lesson", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={scope === s}
            onClick={() => setScope(s)}
            className={`rounded-full border px-3 py-1 text-sm font-semibold transition ${scope === s ? "border-navy bg-navy text-navy-foreground" : "border-border hover:bg-muted"}`}
          >
            {s === "lesson" ? "This lesson" : "All lessons"}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
          <StickyNote className="h-8 w-8" />
          <p className="text-sm">
            {scope === "lesson" ? "No notes for this lesson yet." : "No notes in this course yet."}{" "}
            Notes are saved on this device.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {shown.map((n) => (
            <NoteItem
              key={n.id}
              note={n}
              lesson={scope === "all" ? lessonById.get(n.lesson) : undefined}
              courseSlug={course.slug}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function NoteItem({
  note,
  lesson,
  courseSlug,
}: {
  note: LessonNote;
  lesson?: FlatLesson | undefined;
  courseSlug: string;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [ts, setTs] = useState(note.at !== undefined ? formatTimestamp(note.at) : "");
  const [error, setError] = useState("");

  const saveEdit = () => {
    const at = parseTimestamp(ts);
    if (at === null) return setError(TS_ERROR);
    updateNote(note.id, text, at);
    setEditing(false);
  };

  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {note.at !== undefined && !editing && (
          <span className="rounded-md bg-navy px-2 py-0.5 font-mono font-semibold text-navy-foreground">
            {formatTimestamp(note.at)}
          </span>
        )}
        {lesson && (
          <Link
            to="/learn/$slug/$lessonId"
            params={{ slug: courseSlug, lessonId: lesson.id }}
            className="font-semibold text-primary hover:underline"
          >
            {lesson.index + 1}. {lesson.title}
          </Link>
        )}
        <span>{fmtDate(note.updated ?? note.created)}</span>
        {!editing && (
          <span className="ml-auto flex gap-1">
            <button
              type="button"
              aria-label="Edit note"
              onClick={() => setEditing(true)}
              className="grid h-7 w-7 place-items-center rounded hover:bg-muted"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  aria-label="Delete note"
                  className="grid h-7 w-7 place-items-center rounded hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this note?</AlertDialogTitle>
                  <AlertDialogDescription>This can't be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => deleteNote(note.id)}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </span>
        )}
      </div>

      {editing ? (
        <div className="mt-3 space-y-3">
          <Textarea
            aria-label="Edit note text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
          />
          <div className="flex flex-wrap items-start gap-2">
            <div>
              <Input
                aria-label="Edit timestamp"
                aria-invalid={!!error}
                placeholder="m:ss"
                value={ts}
                onChange={(e) => {
                  setTs(e.target.value);
                  setError("");
                }}
                className="w-28"
              />
              {error && <p className="mt-1 text-xs font-medium text-destructive">{error}</p>}
            </div>
            <span className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={!text.trim()} onClick={saveEdit}>
                Save changes
              </Button>
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground/90">
          {note.text}
        </p>
      )}
    </li>
  );
}
