import { asc } from "drizzle-orm";
import { deleteService, setServiceActive } from "@/actions/services";
import { MutationForm } from "@/components/mutation-form";
import { RecordList, RecordRow } from "@/components/record-row";
import { SectionHeading } from "@/components/section-heading";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { services } from "@/db/schema";
import { formatMoney } from "@/lib/format";
import { ServiceDialog } from "./service-dialog";

type Service = typeof services.$inferSelect;

function describe(service: Service, currency: string) {
  const price =
    service.priceFrom === null
      ? "price on request"
      : Number(service.priceFrom) === 0
        ? "free"
        : `from ${formatMoney(service.priceFrom, currency)}`;
  return `${service.durationMinutes} min · ${price}`;
}

function ServiceRow({
  service,
  currency,
}: {
  service: Service;
  currency: string;
}) {
  return (
    <RecordRow
      title={service.name}
      meta={describe(service, currency)}
      trailing={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {service.isActive && service.isBookable && (
            <Badge variant="info">Bookable</Badge>
          )}
          {service.isActive && !service.isPublic && (
            <Badge variant="neutral">Internal</Badge>
          )}
          {service.isActive ? (
            <>
              <ServiceDialog service={service} currency={currency} />
              <MutationForm
                action={setServiceActive.bind(null, service.id, false)}
                label="Archive"
                successMessage="Service archived"
                variant="ghost"
              />
            </>
          ) : (
            <>
              <MutationForm
                action={setServiceActive.bind(null, service.id, true)}
                label="Restore"
                successMessage="Service restored"
                variant="ghost"
              />
              <MutationForm
                action={deleteService.bind(null, service.id)}
                label="Delete"
                successMessage="Service deleted"
                variant="ghost"
              />
            </>
          )}
        </div>
      }
    />
  );
}

/** The catalog: what quotes, appointments and (soon) the booking page offer. */
export async function ServicesPanel({ currency }: { currency: string }) {
  const rows = await db
    .select()
    .from(services)
    .orderBy(asc(services.sortOrder), asc(services.name));
  const active = rows.filter((service) => service.isActive);
  const archived = rows.filter((service) => !service.isActive);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <SectionHeading actions={<ServiceDialog currency={currency} />}>
          Active services
        </SectionHeading>
        <RecordList
          isEmpty={active.length === 0}
          emptyText="No services yet — add what you sell so quotes and bookings can use it."
        >
          {active.map((service) => (
            <ServiceRow
              key={service.id}
              service={service}
              currency={currency}
            />
          ))}
        </RecordList>
      </div>

      {archived.length > 0 && (
        <div className="space-y-3">
          <SectionHeading>Archived</SectionHeading>
          <RecordList isEmpty={false} emptyText="">
            {archived.map((service) => (
              <ServiceRow
                key={service.id}
                service={service}
                currency={currency}
              />
            ))}
          </RecordList>
        </div>
      )}
    </div>
  );
}
