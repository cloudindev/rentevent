import { ListChecks } from "lucide-react";
import { and, asc, contacts, desc, eq, inArray, ne, orders, projectPhases, projects, tentTemplates, venues } from "@rentevent/db";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { loadCatalog } from "@/server/catalog";
import { tenantDb } from "@/server/context";
import { NewOrderForm, type ProjectDefaults } from "./new-order-form";

export const metadata = { title: "Nuevo pedido" };

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ plantilla?: string; proyecto?: string }> }) {
  const sp = await searchParams;
  const d = await tenantDb(
    async (tx) => {
      const ps = await tx.select({ id: projects.id, name: projects.name, number: projects.number, venueId: projects.venueId, clientId: projects.clientId, startsAt: projects.startsAt, endsAt: projects.endsAt }).from(projects).orderBy(asc(projects.name));
      // a new order in an existing project starts from the dates of its latest order (or of the project phases)
      const lastOrders = await tx
        .select({ projectId: orders.projectId, periodStart: orders.periodStart, periodEnd: orders.periodEnd, eventStart: orders.eventStart, eventEnd: orders.eventEnd })
        .from(orders)
        .where(ne(orders.status, "cancelado"))
        .orderBy(desc(orders.createdAt));
      const phases = await tx
        .select({ projectId: projectPhases.projectId, kind: projectPhases.kind, startsAt: projectPhases.startsAt, endsAt: projectPhases.endsAt })
        .from(projectPhases)
        .where(inArray(projectPhases.kind, ["carga", "evento", "retorno"]));
      const projectsWithDefaults: ProjectDefaults[] = ps.map((p) => {
        const o = lastOrders.find((x) => x.projectId === p.id);
        const ph = (k: string) => phases.find((x) => x.projectId === p.id && x.kind === k);
        const dates = o
          ? { loadAt: iso(o.periodStart), eventStart: iso(o.eventStart), eventEnd: iso(o.eventEnd), returnAt: iso(o.periodEnd) }
          : { loadAt: iso(ph("carga")?.startsAt ?? p.startsAt), eventStart: iso(ph("evento")?.startsAt), eventEnd: iso(ph("evento")?.endsAt), returnAt: iso(ph("retorno")?.endsAt ?? p.endsAt) };
        return { id: p.id, name: p.name, number: p.number, venueId: p.venueId, clientId: p.clientId, ...dates };
      });
      return {
        clients: await tx.select({ id: contacts.id, name: contacts.name }).from(contacts).where(and(eq(contacts.kind, "cliente"), eq(contacts.archived, false))).orderBy(asc(contacts.name)),
        venues: await tx.select({ id: venues.id, name: venues.name, anchoringAllowed: venues.anchoringAllowed }).from(venues).orderBy(asc(venues.name)),
        templates: await tx.select({ id: tentTemplates.id, name: tentTemplates.name }).from(tentTemplates).orderBy(asc(tentTemplates.name)),
        projects: projectsWithDefaults,
        families: (await loadCatalog(tx)).families.map((f) => ({ id: f.id, name: f.name })),
      };
    },
    "comercial",
  );
  const fromProject = sp.proyecto ? d.projects.find((p) => p.id === sp.proyecto) : undefined;
  return (
    <>
      <PageHeader
        icon={ListChecks}
        title={fromProject ? "Añadir materiales o servicios" : "Nuevo pedido"}
        back={fromProject ? { href: `/app/proyectos/${fromProject.id}`, label: fromProject.name } : { href: "/app/pedidos", label: "Pedidos" }}
      />
      <PageBody className="max-w-3xl">
        <NewOrderForm {...d} templateId={sp.plantilla ?? null} projectId={fromProject?.id ?? null} />
      </PageBody>
    </>
  );
}
