"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createApplication } from "@/server/actions/applications";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormMessage, Select } from "@/components/ui/form";

export function CreateApplicationForm({
  slug,
  cycles,
  partTimeAvailable,
}: Readonly<{
  slug: string;
  cycles: string[];
  partTimeAvailable: boolean;
}>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="border-border bg-surface space-y-4 rounded-xl border p-5"
      action={(fd) => {
        setError(null);
        start(async () => {
          const res = await createApplication({
            slug,
            cycle: String(fd.get("cycle")),
            track: fd.get("track") === "part_time" ? "part_time" : "full_time",
            earlyDecision: fd.get("ed") === "on",
          });
          if (res.ok) router.push(`/applications/${res.data.id}`);
          else setError(res.error);
        });
      }}
    >
      <Field label="Application cycle" htmlFor="cycle">
        <Select id="cycle" name="cycle" defaultValue={cycles[0]}>
          {cycles.map((c) => (
            <option key={c} value={c}>
              {c} (start fall {c.slice(5)})
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Program" htmlFor="track">
        <Select id="track" name="track" defaultValue="full_time">
          <option value="full_time">Full-time J.D.</option>
          {partTimeAvailable ? <option value="part_time">Part-time J.D.</option> : null}
        </Select>
      </Field>
      <Checkbox name="ed" label="I plan to apply Early Decision" />
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Add to my applications"}
      </Button>
    </form>
  );
}
