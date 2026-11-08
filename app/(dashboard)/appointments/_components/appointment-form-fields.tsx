"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { addMinutesToInputValue } from "@/lib/time";

export type ServiceOption = {
  id: string;
  name: string;
  durationMinutes: number;
};

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.[0]) return null;
  return <p className="mt-1 text-xs text-destructive">{messages[0]}</p>;
}

export function AppointmentFormFields({
  errors,
  customers,
  staff,
  services,
}: {
  errors?: Record<string, string[]>;
  customers: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  services: ServiceOption[];
}) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  // Once the end is edited by hand, picking a service or start stops overwriting it.
  const [endTouched, setEndTouched] = useState(false);

  const service = services.find((entry) => entry.id === serviceId);

  function syncEnd(start: string, duration = service?.durationMinutes) {
    if (!endTouched && start && duration) {
      setEndTime(addMinutesToInputValue(start, duration));
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="customerId">Customer</Label>
        <Select
          name="customerId"
          items={customers.map((c) => ({ value: c.id, label: c.name }))}
        >
          <SelectTrigger id="customerId" className="mt-1 w-full">
            <SelectValue placeholder="Select a customer" />
          </SelectTrigger>
          <SelectContent>
            {customers.map((customer) => (
              <SelectItem key={customer.id} value={customer.id}>
                {customer.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError messages={errors?.customerId} />
      </div>

      <div>
        <Label htmlFor="staffId">Staff</Label>
        <Select
          name="staffId"
          items={staff.map((s) => ({ value: s.id, label: s.name }))}
        >
          <SelectTrigger id="staffId" className="mt-1 w-full">
            <SelectValue placeholder="Unassigned" />
          </SelectTrigger>
          <SelectContent>
            {staff.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError messages={errors?.staffId} />
      </div>

      <div>
        <Label htmlFor="serviceId">Service</Label>
        <NativeSelect
          id="serviceId"
          name="serviceId"
          value={serviceId}
          onChange={(event) => {
            const next = services.find(
              (entry) => entry.id === event.target.value,
            );
            setServiceId(event.target.value);
            syncEnd(startTime, next?.durationMinutes);
          }}
          className="mt-1 w-full"
        >
          {services.map((entry) => (
            <NativeSelectOption key={entry.id} value={entry.id}>
              {entry.name} ({entry.durationMinutes} min)
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="">
            Other — describe below
          </NativeSelectOption>
        </NativeSelect>
        {!service && (
          <Input
            aria-label="Service type"
            name="serviceType"
            placeholder="e.g. Site visit"
            className="mt-2"
          />
        )}
        <FieldError messages={errors?.serviceType ?? errors?.serviceId} />
      </div>

      <div>
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          name="title"
          required
          placeholder={service ? `${service.name} — customer name` : undefined}
          className="mt-1"
        />
        <FieldError messages={errors?.title} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="startTime">Start</Label>
          <Input
            id="startTime"
            name="startTime"
            type="datetime-local"
            required
            value={startTime}
            onChange={(event) => {
              setStartTime(event.target.value);
              syncEnd(event.target.value);
            }}
            className="mt-1"
          />
          <FieldError messages={errors?.startTime} />
        </div>
        <div>
          <Label htmlFor="endTime">End</Label>
          <Input
            id="endTime"
            name="endTime"
            type="datetime-local"
            required
            value={endTime}
            onChange={(event) => {
              setEndTouched(true);
              setEndTime(event.target.value);
            }}
            className="mt-1"
          />
          <FieldError messages={errors?.endTime} />
        </div>
      </div>

      <div>
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          name="description"
          rows={2}
          className="mt-1"
        />
      </div>
    </div>
  );
}
