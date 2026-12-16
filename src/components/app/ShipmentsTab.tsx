import { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL } from "@/lib/creditPlans";
import { productSummary, shipmentStatus } from "@/lib/adminData";
import type { Store } from "@/pages/Dashboard";

interface ShipmentRow {
  id: string;
  tracking_code: string;
  product_name: string;
  quantity: number;
  amount_cents: number | null;
  customer_name: string;
  address_city: string;
  address_state: string;
  status: string;
  created_at: string;
}


const STATUS_LABEL: Record<string, string> = { in_transit: "Em trânsito", delivered: "Entregue", returned: "Cancelado" };

const ShipmentsTab = ({ store }: { store: Store }) => {
  const [rows, setRows] = useState<ShipmentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Só os pedidos da própria loja, sem dados sensíveis (regra aplicada no banco).
      const { data } = await supabase.rpc("store_orders", { p_limit: 100 });
      const mapped = (data ?? []).map((o) => ({
        id: o.id, tracking_code: o.tracking_code, product_name: productSummary(o.items), quantity: o.quantity,
        amount_cents: o.amount_cents, customer_name: o.customer_name, address_city: o.address_city, address_state: o.address_state,
        status: shipmentStatus(o), created_at: o.created_at,
      }));
      if (!cancelled) {
        setRows(mapped);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [store.id]);


  return (
    <div className="operation-section">
      <h2 className="font-display font-bold text-base text-ink flex items-center gap-2 mb-4">
        <Truck className="h-4 w-4 text-primary" /> Envios ({rows.length})
      </h2>
      {loading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum envio criado ainda.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-[620px]">
            <thead><tr>{["Código / Produto", "Cliente", "Destino", "Valor", "Status"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rows.map((s) => <tr key={s.id}>
              <td><a href={`/rastreio/${s.tracking_code}`} target="_blank" rel="noreferrer" className="font-mono font-bold text-primary hover:underline">{s.tracking_code}</a><p className="mt-1 max-w-44 truncate text-[11px] text-muted-foreground" title={s.product_name}>{s.product_name} · {s.quantity}×</p></td>
              <td>{s.customer_name}<p className="mt-1 text-[10px] text-muted-foreground">{new Date(s.created_at).toLocaleDateString("pt-BR")}</p></td>
              <td className="text-muted-foreground">{s.address_city}/{s.address_state}</td>
              <td className="whitespace-nowrap">{typeof s.amount_cents === "number" ? formatBRL(s.amount_cents) : "—"}</td>
              <td><span className="whitespace-nowrap rounded-sm bg-cobalt-soft px-2 py-1 text-[10px] font-bold text-primary">{STATUS_LABEL[s.status] ?? "Em trânsito"}</span></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ShipmentsTab;
