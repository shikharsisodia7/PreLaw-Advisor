import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { saveScenario } from "@/server/actions/finance";
import {
  applicationOptions,
  getScenario,
  prefillFromSchool,
  scenarioFromForm,
  schoolOptions,
  type LivingBasis,
} from "@/server/finance";
import { backWith } from "@/server/forms";
import { EstimateDisclaimer } from "@/components/finance/notices";
import { PrefillPanel } from "@/components/finance/prefill-panel";
import { ScenarioForm } from "@/components/finance/scenario-form";
import { FlashMessage } from "@/components/ui/flash";
import { WorkspaceHeader } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Edit cost scenario" };
export const dynamic = "force-dynamic";

async function onSave(fd: FormData) {
  "use server";
  const input = scenarioFromForm(fd);
  const res = await saveScenario(input);
  if (res.ok) redirect(`/finances/${res.data.id}?ok=${encodeURIComponent("Scenario saved.")}`);
  backWith(`/finances/${input.id ?? ""}/edit`, res);
}

/** Living-cost basis from the address; anything unrecognized means off campus. */
function parseLiving(v: string | undefined): LivingBasis {
  if (v === "on") return "on";
  if (v === "home") return "home";
  return "off";
}

export default async function EditScenarioPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/finances/${id}/edit`);
  const s = await getScenario(user.id, id);
  if (!s) notFound();
  const residency = sp.res === "resident" ? "resident" : "nonresident";
  const living = parseLiving(sp.living);
  const track = sp.track === "part_time" ? "part_time" : "full_time";
  const [schools, apps, prefill] = await Promise.all([
    schoolOptions(user.id),
    applicationOptions(user.id),
    sp.prefill ? prefillFromSchool(sp.prefill, residency, living, track) : Promise.resolve(null),
  ]);
  return (
    <div className="space-y-8">
      <WorkspaceHeader
        section="Financial planning"
        title={`Edit: ${s.name}`}
        actions={
          <Link href={`/finances/${s.id}`} className="link text-sm">
            Back to scenario
          </Link>
        }
      />
      <FlashMessage sp={sp} />
      <EstimateDisclaimer />
      <PrefillPanel
        path={`/finances/${s.id}/edit`}
        schools={schools}
        prefill={prefill}
        requested={!!sp.prefill}
        residency={residency}
        living={living}
        track={track}
      />
      {prefill ? (
        <p className="t-meta">
          Prefilled lines replace your saved values below; other lines keep what you saved. Save to
          keep the change.
        </p>
      ) : null}
      <ScenarioForm
        action={onSave}
        schools={schools}
        applications={apps}
        submitLabel="Save changes"
        defaults={{
          ...s,
          lawSchoolId: prefill?.schoolId ?? s.lawSchoolId,
          prefillSource: prefill?.prefillSource ?? s.prefillSource,
          ...prefill?.values,
        }}
      />
    </div>
  );
}
