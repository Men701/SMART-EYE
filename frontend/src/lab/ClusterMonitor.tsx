import { useState } from "react";

type ClusterHealth = {
  status: string;
  instance: string;
  primary_recovery: boolean;
  standby_recovery: boolean;
};

type ClusterCheck = ClusterHealth & { number: number; elapsedMs: number };

export function ClusterMonitor() {
  const [checks, setChecks] = useState<ClusterCheck[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function checkCluster() {
    setBusy(true);
    setError("");
    setChecks([]);
    try {
      for (let number = 1; number <= 6; number += 1) {
        const started = performance.now();
        const response = await fetch("/health", { cache: "no-store", headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Health сұрауы ${response.status} жауабын қайтарды.`);
        const value = await response.json() as ClusterHealth;
        if (!value.instance || typeof value.primary_recovery !== "boolean" || typeof value.standby_recovery !== "boolean") {
          throw new Error("Health жауабында міндетті кластер өрістері жоқ.");
        }
        setChecks((current) => [...current, { ...value, number, elapsedMs: Math.round(performance.now() - started) }]);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Кластерді тексеру сәтсіз аяқталды.");
    } finally {
      setBusy(false);
    }
  }

  const nodes = [...new Set(checks.map((check) => check.instance))];

  return (
    <section className="lab-card" aria-labelledby="lab12-cluster-title" style={{ marginTop: 16, padding: 18 }}>
      <div className="row wrap" style={{ justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 id="lab12-cluster-title" style={{ margin: 0, fontSize: 17 }}>LAB 12 · Nginx және web балансировкасы</h2>
          <p className="tiny" style={{ margin: "6px 0 0", color: "#475569" }}>
            HTTPS арқылы 6 сұрау жіберіп, қай web данасы жауап бергенін және primary/standby күйін қараңыз.
          </p>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => void checkCluster()} disabled={busy} aria-busy={busy}>
          {busy ? "Тексеріліп жатыр…" : "Кластерді тексеру"}
        </button>
      </div>

      {error && <div className="notice danger" role="alert" style={{ marginTop: 12 }}>{error}</div>}
      <div className="row wrap" style={{ gap: 8, marginTop: 12 }} aria-live="polite" aria-atomic="false">
        {checks.map((check) => (
          <span className="mono-pill" key={check.number}>
            #{check.number} {check.instance} · {check.elapsedMs} ms · primary {String(check.primary_recovery)} / standby {String(check.standby_recovery)}
          </span>
        ))}
      </div>
      <p className="tiny" role="status" style={{ margin: "10px 0 0", color: "#475569" }}>
        {busy ? `Жауаптар алынды: ${checks.length}/6` : checks.length ? `Жауап берген web данасы: ${nodes.join(", ")}` : "Тексеруді бастау үшін батырманы басыңыз."}
      </p>
    </section>
  );
}
