import { useState } from "react";
import { Info, MessageCircleQuestion, MessageSquare } from "lucide-react";
import { addReply, askQuestion, useLessonQa, type QaThread } from "@/hooks/use-lesson-qa";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-navy-foreground"
    >
      {initials(name)}
    </span>
  );
}

/** Lesson questions and replies. Demo only: stored on this device until a backend exists. */
export function QaPanel({
  courseSlug,
  lessonId,
  authorName,
}: {
  courseSlug: string;
  lessonId: string;
  authorName: string;
}) {
  const threads = useLessonQa(courseSlug, lessonId);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  return (
    <div className="space-y-6">
      <p className="flex items-center gap-2 rounded-md bg-secondary px-3 py-2 text-xs font-semibold text-navy">
        <Info className="h-4 w-4 shrink-0" />
        Demo · questions are saved on this device only
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (askQuestion(courseSlug, lessonId, authorName, title, body)) {
            setTitle("");
            setBody("");
          }
        }}
        className="space-y-3 rounded-lg border border-border p-4"
      >
        <Input
          aria-label="Question"
          placeholder="Ask a question about this lesson"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Textarea
          aria-label="Details (optional)"
          placeholder="Add details (optional)"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
        />
        <div className="flex justify-end">
          <Button type="submit" disabled={!title.trim()}>
            Post question
          </Button>
        </div>
      </form>

      {threads.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
          <MessageCircleQuestion className="h-8 w-8" />
          <p className="text-sm">No questions on this lesson yet.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {threads.map((t) => (
            <Thread key={t.id} thread={t} authorName={authorName} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Thread({ thread, authorName }: { thread: QaThread; authorName: string }) {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");
  const n = thread.replies.length;

  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex gap-3">
        <Avatar name={thread.author} />
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold">{thread.title}</p>
          {thread.body && (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground/85">
              {thread.body}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {thread.author} · {when(thread.created)}
          </p>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <MessageSquare className="h-4 w-4" /> {n} {n === 1 ? "reply" : "replies"}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-4 space-y-3 border-l-2 border-border pl-4 sm:ml-11">
          {thread.replies.map((r) => (
            <div key={r.id} className="flex gap-3">
              <Avatar name={r.author} />
              <div className="min-w-0">
                <p className="whitespace-pre-wrap break-words text-sm">{r.text}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.author} · {when(r.created)}
                </p>
              </div>
            </div>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addReply(thread.id, authorName, reply);
              setReply("");
            }}
            className="flex gap-2"
          >
            <Input
              aria-label="Reply"
              placeholder="Write a reply"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
            <Button type="submit" disabled={!reply.trim()}>
              Post reply
            </Button>
          </form>
        </div>
      )}
    </li>
  );
}
