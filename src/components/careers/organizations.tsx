import { ExternalLink } from "lucide-react";
import { safeExternalUrl } from "@/components/data/source";
import { DataTable, Td, Th } from "@/components/ui/table";
import { Panel } from "@/components/ui/panel";
import { RelatedResources } from "@/components/resources/related-resources";
import { sortedOrganizations } from "@/lib/careers/organizations";
import type { CareerOrganization } from "@/lib/careers/types";
import { formatDateOnly } from "@/lib/deadlines";

const GENERAL_NOTE =
  "Bar associations and professional groups from the Resource Library. They serve law students and lawyers generally and are not specific to this role or listed in any order of preference.";

/**
 * The professional associations recorded for one career, each read on its own site. When the
 * catalog has none for the role, the general list from the Resource Library is shown instead.
 */
export function CareerOrganizations({
  title,
  organizations,
}: Readonly<{ title: string; organizations: CareerOrganization[] | undefined }>) {
  const orgs = sortedOrganizations(organizations);
  if (!orgs.length)
    return (
      <RelatedResources
        categories={["legal_careers"]}
        organizationTypes={["professional_association"]}
        limit={8}
        title="Professional organizations"
        description={GENERAL_NOTE}
      />
    );
  return (
    <Panel
      id="organizations-list"
      title="Professional organizations"
      description="Associations whose members do this work or closely related work. Listed alphabetically, not ranked. PreLaw Advisor is not affiliated with them."
      flush
    >
      <DataTable
        caption={`Professional organizations for ${title}, alphabetical`}
        captionHidden
        className="border-y-0!"
      >
        <thead>
          <tr>
            <Th>Organization</Th>
            <Th>Who it serves</Th>
            <Th>Site read on</Th>
          </tr>
        </thead>
        <tbody>
          {orgs.map((o) => {
            const href = safeExternalUrl(o.url);
            return (
              <tr key={o.url}>
                <Td className="min-w-[12rem]">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link font-semibold"
                    >
                      {o.name}
                      <ExternalLink
                        className="ml-1 inline h-3.5 w-3.5 align-[-0.1em]"
                        aria-hidden
                      />
                      <span className="sr-only">
                        {" "}
                        (opens the organization&rsquo;s site in a new tab)
                      </span>
                    </a>
                  ) : (
                    <span className="font-semibold">{o.name}</span>
                  )}
                </Td>
                <Td className="text-fg-muted">{o.focus}</Td>
                <Td className="min-w-[8rem] whitespace-nowrap">
                  <time dateTime={o.readOn}>{formatDateOnly(o.readOn, { short: true })}</time>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      <p className="t-meta px-5 py-3 sm:px-6">
        Each site was opened on the date shown. Membership rules, fees and student rates are set by
        each organization; check its site.
      </p>
    </Panel>
  );
}
