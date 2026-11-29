"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ProposalPricingItem } from "@/types/proposal";
import { calculateProposalPricing, lineSubtotalCents, parsePricingInput } from "@/lib/proposal-pricing";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const formatCents = (value: number | null) => value === null ? "—" : currency.format(value / 100);

export function PricingTable({ items, onChange, readOnly = false }: { items: ProposalPricingItem[]; onChange: (items: ProposalPricingItem[]) => void; readOnly?: boolean }) {
  function update(id: string, key: keyof ProposalPricingItem, value: string) {
    onChange(items.map(item => item.id !== id ? item : {
      ...item,
      [key]: key === "description" || key === "unit" ? value : key === "quantity" || key === "unitPrice" || key === "taxPercent" ? parsePricingInput(value, key) : item[key],
    }));
  }
  function addRow() {
    onChange([...items, { id: crypto.randomUUID(), description: "", quantity: null, unit: "", unitPrice: null, taxPercent: null, sourcePageNumber: null, sourceQuote: null }]);
  }
  const totals = calculateProposalPricing(items);

  return <div className="panel overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-4"><div><h3 className="text-[11px] font-semibold text-neutral-200">Financial quotation builder</h3><p className="mt-1 text-[10px] text-neutral-500">Prices and tax rates are manually entered. Blank values remain unpriced.</p></div>{!readOnly && <button type="button" onClick={addRow} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[.08] px-3 text-[10px] font-medium text-neutral-300 hover:bg-white/[.04]"><Plus size={12}/>Add line</button>}</div>
    <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left"><thead><tr className="border-b border-white/[.05] text-[10px] uppercase tracking-wider text-neutral-600">{["Item description", "Quantity", "Unit", "Unit price (INR)", "Line total", "Tax %", "Tax amount"].map(label => <th key={label} className="px-3 py-3 first:pl-4">{label}</th>)}{!readOnly && <th className="px-3 py-3"/>}</tr></thead><tbody>{items.length ? items.map(item => {
      const lineCents = lineSubtotalCents(item);
      const tax = lineCents !== null && item.taxPercent !== null ? Math.round(lineCents * item.taxPercent / 100) : null;
      const textInput = (key: "description" | "unit", value: string, placeholder: string) => readOnly ? <span className="text-[10px] text-neutral-300">{value || "—"}</span> : <input value={value} onChange={event => update(item.id, key, event.target.value)} placeholder={placeholder} className="h-8 w-full rounded-md border border-white/[.07] bg-white/[.02] px-2 text-[10px] text-neutral-200 outline-none focus:border-neutral-300/30"/>;
      const numberInput = (key: "quantity" | "unitPrice" | "taxPercent", value: number | null, placeholder: string) => readOnly ? <span className="text-[10px] text-neutral-300">{value ?? "—"}</span> : <input type="number" min="0" step={key === "quantity" ? "0.001" : "0.01"} max={key === "taxPercent" ? 100 : undefined} value={value ?? ""} onChange={event => update(item.id, key, event.target.value)} placeholder={placeholder} className="h-8 w-28 rounded-md border border-white/[.07] bg-white/[.02] px-2 text-[10px] text-neutral-200 outline-none focus:border-neutral-300/30"/>;
      return <tr key={item.id} className="border-b border-white/[.04]"><td className="max-w-[260px] px-3 py-2.5 pl-4">{textInput("description", item.description, "Enter item")}{item.sourcePageNumber && <small className="mt-1 block text-[9px] text-neutral-200/70">Tender page {item.sourcePageNumber} · source quantity</small>}</td><td className="px-3 py-2.5">{numberInput("quantity", item.quantity, "Qty")}</td><td className="px-3 py-2.5">{textInput("unit", item.unit, "Unit")}</td><td className="px-3 py-2.5">{numberInput("unitPrice", item.unitPrice, "Enter price")}</td><td className="px-3 py-2.5 text-[10px] text-neutral-300">{formatCents(lineCents)}</td><td className="px-3 py-2.5">{numberInput("taxPercent", item.taxPercent, "%")}</td><td className="px-3 py-2.5 text-[10px] text-neutral-300">{formatCents(tax)}</td>{!readOnly && <td className="px-3 py-2.5"><button type="button" onClick={() => onChange(items.filter(row => row.id !== item.id))} aria-label="Remove line" className="rounded p-1.5 text-neutral-500 hover:bg-rose-400/10 hover:text-rose-300"><Trash2 size={12}/></button></td>}</tr>;
    }) : <tr><td colSpan={readOnly ? 7 : 8} className="px-4 py-8 text-center text-[10px] text-neutral-500">No cost lines. Add items and enter manually sourced prices.</td></tr>}</tbody></table></div>
    <div className="flex justify-end gap-8 border-t border-white/[.06] px-4 py-3 text-[10px]"><span className="text-neutral-500">Subtotal <b className="ml-2 text-neutral-200">{formatCents(totals.subtotalCents)}</b></span><span className="text-neutral-500">Tax <b className="ml-2 text-neutral-200">{formatCents(totals.taxCents)}</b></span><span className="text-neutral-300">Total <b className="ml-2 text-neutral-200">{formatCents(totals.grandTotalCents)}</b></span></div>
  </div>;
}
