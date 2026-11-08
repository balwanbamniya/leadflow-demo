"use client";

import { SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type FilterOption = { label: string; value: string };

export type DataTableFilter = {
  key: string;
  label: string;
  /** First entry is typically the "All" sentinel with value "". */
  options: FilterOption[];
};

export type DataTableDateRange = {
  fromKey: string;
  toKey: string;
  fromLabel?: string;
  toLabel?: string;
};

export type DataTableToolbarProps = {
  searchKey?: string;
  searchPlaceholder?: string;
  filters?: DataTableFilter[];
  dateRange?: DataTableDateRange;
  pageSizeOptions?: number[];
};

const ALL_VALUE = "all";

export function DataTableToolbar({
  searchKey,
  searchPlaceholder = "Search...",
  filters,
  dateRange,
  pageSizeOptions,
}: DataTableToolbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamValue = searchKey ? (searchParams.get(searchKey) ?? "") : "";
  const [search, setSearch] = useState(searchParamValue);

  useEffect(() => {
    setSearch(searchParamValue);
  }, [searchParamValue]);

  function updateParams(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    params.set("page", "1");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: debounce only reacts to local `search` changes
  useEffect(() => {
    if (!searchKey) return;
    if (search === searchParamValue) return;
    const timeout = setTimeout(() => {
      updateParams((params) => {
        if (search) params.set(searchKey, search);
        else params.delete(searchKey);
      });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      {searchKey && (
        <div className="relative w-full max-w-xs">
          <SearchIcon
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground pointer-events-none"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9"
            type="search"
          />
        </div>
      )}

      {filters?.map((filter) => {
        const currentValue = searchParams.get(filter.key) || ALL_VALUE;
        // Base UI's trigger renders the selected item's label only when told
        // about every item up front; without `items` it falls back to the raw value.
        const items = filter.options.map((option) => ({
          value: option.value || ALL_VALUE,
          label: option.label,
        }));
        return (
          <Select
            key={filter.key}
            items={items}
            value={currentValue}
            onValueChange={(value) =>
              updateParams((params) => {
                if (value === ALL_VALUE) params.delete(filter.key);
                else params.set(filter.key, String(value));
              })
            }
          >
            <SelectTrigger aria-label={filter.label}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      })}

      {dateRange && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label={dateRange.fromLabel ?? "From"}
            defaultValue={searchParams.get(dateRange.fromKey) ?? ""}
            onChange={(event) =>
              updateParams((params) => {
                if (event.target.value)
                  params.set(dateRange.fromKey, event.target.value);
                else params.delete(dateRange.fromKey);
              })
            }
            className="w-36"
          />
          <span className="text-sm text-muted-foreground">to</span>
          <Input
            type="date"
            aria-label={dateRange.toLabel ?? "To"}
            defaultValue={searchParams.get(dateRange.toKey) ?? ""}
            onChange={(event) =>
              updateParams((params) => {
                if (event.target.value)
                  params.set(dateRange.toKey, event.target.value);
                else params.delete(dateRange.toKey);
              })
            }
            className="w-36"
          />
        </div>
      )}

      {pageSizeOptions && pageSizeOptions.length > 0 && (
        <Select
          items={pageSizeOptions.map((size) => ({
            value: String(size),
            label: `${size} / page`,
          }))}
          value={searchParams.get("pageSize") ?? String(pageSizeOptions[0])}
          onValueChange={(value) =>
            updateParams((params) => params.set("pageSize", String(value)))
          }
        >
          <SelectTrigger aria-label="Rows per page" className="ml-auto">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size} / page
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
