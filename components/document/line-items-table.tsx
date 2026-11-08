import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/format";

export type LineItem = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: string;
  total: string;
};

/** Numbered line items with right-aligned tabular figures. */
export function LineItemsTable({
  items,
  currency = "INR",
}: {
  items: LineItem[];
  currency?: string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-10">№</TableHead>
          <TableHead>Description</TableHead>
          <TableHead align="end">Qty</TableHead>
          <TableHead align="end">Unit price</TableHead>
          <TableHead align="end">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item, index) => (
          <TableRow key={item.id}>
            <TableCell className="font-nouveau italic text-muted-foreground">
              {String(index + 1).padStart(2, "0")}
            </TableCell>
            <TableCell className="whitespace-normal text-foreground">
              {item.description}
            </TableCell>
            <TableCell align="end">{item.quantity}</TableCell>
            <TableCell align="end" className="text-muted-foreground">
              {formatMoney(item.unitPrice, currency)}
            </TableCell>
            <TableCell align="end" className="font-medium text-foreground">
              {formatMoney(item.total, currency)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
