import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { saveScenario } from "@/server/actions/finance";
import {
  applicationOptions,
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

export const metadata: Metadata = { title: "New cost scenario" };
export const dynamic = "force-dynamic";

async function onCreate(fd: FormData) {
  "use server";
  const res = await saveScenario(scenarioFromForm(fd));
  if (res.ok) redirect(`/finances/${res.data.id}?ok=${encodeURIComponent("Scenario saved.")}`);
  backWith("/finances/new", res);
}

/** Living-cost basis from the address; anything unrecognized means off campus. */
function parseLiving(v: string | undefined): LivingBasis {
  if (v === "on") return "on";
  if (v === "home") return "home";
  return "off";
}

export default async function NewScenarioPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/finances/new");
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
        title="New cost scenario"
        description="Every amount is your own assumption. A school's published figures can fill in the cost lines."
        actions={
          <Link href="/finances" className="link text-sm">
            Back to scenarios
          </Link>
        }
      />
      <FlashMessage sp={sp} />
      <EstimateDisclaimer />
      <PrefillPanel
        path="/finances/new"
        schools={schools}
        prefill={prefill}
        requested={!!sp.prefill}
        residency={residency}
        living={living}
        track={track}
      />
      <ScenarioForm
        action={onCreate}
        schools={schools}
        applications={apps}
        submitLabel="Save scenario"
        defaults={{
          name: prefill ? prefill.schoolName.slice(0, 120) : "",
          lawSchoolId: prefill?.schoolId ?? null,
          prefillSource: prefill?.prefillSource ?? null,
          ...prefill?.values,
        }}
      />
    </div>
  );
}
