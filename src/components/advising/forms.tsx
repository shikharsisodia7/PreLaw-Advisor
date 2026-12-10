import {
  AUDIENCES,
  AUDIENCE_KEYS,
  EVENT_KINDS,
  EVENT_KIND_KEYS,
  RESOURCE_KINDS,
  RESOURCE_KIND_KEYS,
} from "@/lib/advising/labels";
import { TIME_ZONES, toLocalInput } from "@/lib/advising/time";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";

type EventDefaults = {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  startsAt: Date;
  endsAt: Date | null;
  timeZone: string;
  location: string | null;
  virtualUrl: string | null;
  capacity: number | null;
  audience: string;
};

/** Create/edit form for an advising event (server-rendered; posts to a server action). */
export function EventForm({
  action,
  event,
  defaultTimeZone,
  submitLabel,
}: Readonly<{
  action: (fd: FormData) => Promise<void>;
  event?: EventDefaults;
  defaultTimeZone: string;
  submitLabel: string;
}>) {
  const tz = event?.timeZone ?? defaultTimeZone;
  const p = event ? `e-${event.id}` : "e-new";
  return (
    <form action={action} className="grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {event ? <input type="hidden" name="id" value={event.id} /> : null}
      <Field label="Title" htmlFor={`${p}-title`} required className="sm:col-span-2 lg:col-span-3">
        <Input
          id={`${p}-title`}
          name="title"
          required
          maxLength={200}
          defaultValue={event?.title}
        />
      </Field>
      <Field label="Kind" htmlFor={`${p}-kind`}>
        <Select id={`${p}-kind`} name="kind" defaultValue={event?.kind ?? "workshop"}>
          {EVENT_KIND_KEYS.map((k) => (
            <option key={k} value={k}>
              {EVENT_KINDS[k]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Who can see it" htmlFor={`${p}-aud`}>
        <Select id={`${p}-aud`} name="audience" defaultValue={event?.audience ?? "my_students"}>
          {AUDIENCE_KEYS.map((k) => (
            <option key={k} value={k}>
              {AUDIENCES[k]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Capacity (optional)" htmlFor={`${p}-cap`} hint="Leave empty for no limit.">
        <Input
          id={`${p}-cap`}
          name="capacity"
          type="number"
          min={1}
          max={5000}
          defaultValue={event?.capacity ?? ""}
        />
      </Field>
      <Field label="Starts" htmlFor={`${p}-start`} required>
        <Input
          id={`${p}-start`}
          name="startsAt"
          type="datetime-local"
          required
          defaultValue={event ? toLocalInput(event.startsAt, tz) : undefined}
        />
      </Field>
      <Field label="Ends (optional)" htmlFor={`${p}-end`}>
        <Input
          id={`${p}-end`}
          name="endsAt"
          type="datetime-local"
          defaultValue={event?.endsAt ? toLocalInput(event.endsAt, tz) : undefined}
        />
      </Field>
      <Field label="Time zone" htmlFor={`${p}-tz`}>
        <Select id={`${p}-tz`} name="timeZone" defaultValue={tz}>
          {TIME_ZONES.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Location (optional)" htmlFor={`${p}-loc`}>
        <Input
          id={`${p}-loc`}
          name="location"
          maxLength={300}
          defaultValue={event?.location ?? ""}
        />
      </Field>
      <Field
        label="Online link (optional)"
        htmlFor={`${p}-url`}
        hint="https:// only. Shown to students after they register."
        className="sm:col-span-2"
      >
        <Input
          id={`${p}-url`}
          name="virtualUrl"
          type="url"
          maxLength={500}
          defaultValue={event?.virtualUrl ?? ""}
        />
      </Field>
      <Field
        label="Description (optional)"
        htmlFor={`${p}-desc`}
        hint="Up to 4,000 characters."
        className="sm:col-span-2 lg:col-span-3"
      >
        <Textarea
          id={`${p}-desc`}
          name="description"
          maxLength={4000}
          rows={4}
          defaultValue={event?.description ?? ""}
        />
      </Field>
      <div className="sm:col-span-2 lg:col-span-3">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

type ResourceDefaults = {
  id: string;
  title: string;
  description: string | null;
  url: string | null;
  kind: string;
  audience: string;
  published: boolean;
};

export function ResourceForm({
  action,
  resource,
  submitLabel,
}: Readonly<{
  action: (fd: FormData) => Promise<void>;
  resource?: ResourceDefaults;
  submitLabel: string;
}>) {
  const p = resource ? `r-${resource.id}` : "r-new";
  return (
    <form action={action} className="grid max-w-4xl gap-4 sm:grid-cols-2">
      {resource ? <input type="hidden" name="id" value={resource.id} /> : null}
      <Field label="Title" htmlFor={`${p}-title`} required className="sm:col-span-2">
        <Input
          id={`${p}-title`}
          name="title"
          required
          maxLength={200}
          defaultValue={resource?.title}
        />
      </Field>
      <Field label="Kind" htmlFor={`${p}-kind`}>
        <Select id={`${p}-kind`} name="kind" defaultValue={resource?.kind ?? "link"}>
          {RESOURCE_KIND_KEYS.map((k) => (
            <option key={k} value={k}>
              {RESOURCE_KINDS[k]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Who can see it" htmlFor={`${p}-aud`}>
        <Select id={`${p}-aud`} name="audience" defaultValue={resource?.audience ?? "my_students"}>
          {AUDIENCE_KEYS.map((k) => (
            <option key={k} value={k}>
              {AUDIENCES[k]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Link (optional)"
        htmlFor={`${p}-url`}
        hint="A full http:// or https:// address."
        className="sm:col-span-2"
      >
        <Input
          id={`${p}-url`}
          name="url"
          type="url"
          maxLength={1000}
          defaultValue={resource?.url ?? ""}
        />
      </Field>
      <Field
        label="Description (optional)"
        htmlFor={`${p}-desc`}
        hint="Up to 4,000 characters."
        className="sm:col-span-2"
      >
        <Textarea
          id={`${p}-desc`}
          name="description"
          maxLength={4000}
          rows={3}
          defaultValue={resource?.description ?? ""}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Checkbox
          name="published"
          label="Published (visible to the audience above)"
          defaultChecked={resource?.published ?? false}
        />
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
