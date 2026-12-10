"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select } from "@/components/ui/form";

const KINDS: [string, string][] = [
  ["resume", "Résumé"],
  ["personal_statement", "Personal statement"],
  ["supplemental_essay", "Supplemental essay"],
  ["addendum", "Addendum"],
  ["transcript_unofficial", "Unofficial transcript (planning copy)"],
  ["scholarship_letter", "Scholarship letter"],
  ["decision_letter", "Decision letter"],
  ["other", "Other"],
];

export function DocumentUploader({
  applications,
}: Readonly<{
  applications: { id: string; label: string }[];
}>) {
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  return (
    <form
      ref={formRef}
      className="grid gap-x-5 gap-y-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setMsg(null);
        const fd = new FormData(e.currentTarget);
        const file = fd.get("file");
        if (!(file instanceof File) || file.size === 0) {
          setMsg({ tone: "error", text: "Choose a file to upload." });
          return;
        }
        setBusy(true);
        try {
          const res = await fetch("/api/documents", { method: "POST", body: fd });
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) setMsg({ tone: "error", text: body.error ?? "Upload failed." });
          else {
            setMsg({ tone: "success", text: "Uploaded." });
            formRef.current?.reset();
            router.refresh();
          }
        } catch {
          setMsg({ tone: "error", text: "Network error — please try again." });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="File" htmlFor="file" required className="sm:col-span-2">
        <Input
          id="file"
          name="file"
          type="file"
          accept=".pdf,.docx,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg"
          required
          className="file:border-fg file:text-fg hover:file:bg-band h-auto py-2 file:mr-3 file:rounded-full file:border-2 file:bg-transparent file:px-3 file:py-1 file:text-[0.8125rem] file:font-bold"
        />
      </Field>
      <Field label="Title" htmlFor="dtitle" required>
        <Input id="dtitle" name="title" required maxLength={200} />
      </Field>
      <Field label="Type" htmlFor="kind">
        <Select id="kind" name="kind" defaultValue="resume">
          {KINDS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Link to an application (optional)"
        htmlFor="applicationId"
        className="sm:col-span-2"
      >
        <Select id="applicationId" name="applicationId" defaultValue="">
          <option value="">None (general document)</option>
          {applications.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </Select>
      </Field>
      {msg ? (
        <div className="sm:col-span-2">
          <FormMessage tone={msg.tone}>{msg.text}</FormMessage>
        </div>
      ) : null}
      <div className="border-border border-t pt-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Uploading…" : "Upload document"}
        </Button>
      </div>
    </form>
  );
}

export function DeleteDocumentButton({ id, title }: Readonly<{ id: string; title: string }>) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`Delete ${title}`}
      className="text-fg-muted hover:text-danger hover:bg-danger-soft rounded p-1.5 disabled:opacity-50"
      onClick={async () => {
        if (!window.confirm(`Delete “${title}”? This removes the stored file.`)) return;
        setBusy(true);
        await fetch(`/api/documents?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        setBusy(false);
        router.refresh();
      }}
    >
      <Trash2 className="h-4 w-4" aria-hidden />
    </button>
  );
}
