// Жүктеу күйі (Loading state) компоненттері — қосылған код
import React from "react";
import { Skeleton } from "./ui";

export function PageLoading({ message = "Жүктелуде…" }: { message?: string }) {
  return (
    <div className="row center col" style={{ minHeight: 300, gap: 12 }}>
      <Skeleton h={34} w={120} style={{ marginInline: "auto" }} />
      <Skeleton h={20} w="60%" style={{ marginInline: "auto" }} />
      <div className="small muted">{message}</div>
    </div>
  );
}

export function SectionLoading({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: 20 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
          <Skeleton h={20} w="40%" />
          <Skeleton h={16} w="25%" />
          <Skeleton h={16} w="20%" />
        </div>
      ))}
    </div>
  );
}

export function CardLoading() {
  return (
    <div className="card card-pad" style={{ minHeight: 160, display: "flex", flexDirection: "column", gap: 12 }}>
      <Skeleton h={14} w="30%" />
      <Skeleton h={12} w="60%" />
      <Skeleton h={10} w="80%" />
      <Skeleton h={8} w="40%" style={{ marginTop: 8 }} />
    </div>
  );
}

export function TableLoading({ cols = 4, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <div className="table-wrap">
      <table className="tbl" style={{ minWidth: 500 }}>
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i}><Skeleton h={14} w="100%" /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c}><Skeleton h={16} w="100%" /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ButtonLoading() {
  return (
    <button className="btn btn-primary" disabled style={{ minWidth: 140, opacity: 0.7 }}>
      <span className="sr-only">Жүктелуде…</span>
      <div className="skel" style={{ width: 120, height: 18, borderRadius: 999 }} />
    </button>
  );
}
