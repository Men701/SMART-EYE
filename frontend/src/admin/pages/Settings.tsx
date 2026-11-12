import { useEffect, useState } from "react";
import { api } from "../../shared/api";
import { Badge, Card, Icon, Skeleton, useI18n } from "../../shared/ui";

type Settings = {
  store: { name: string; slug: string; address: string; tz: string; retention_days: number; retention_policy_verified: boolean };
  policy: Record<string, string | number | boolean>;
  privacy: Record<string, string | boolean>;
};

export default function Settings() {
  const { t } = useI18n();
  const [data, setData] = useState<Settings | null>(null);

  useEffect(() => { void api.get<Settings>("/api/users/settings").then(setData).catch(() => {}); }, []);

  if (!data) return <div className="col" style={{ gap: 12 }}><Skeleton h={28} w={220} /><Skeleton h={220} /></div>;

  const p = data.policy;
  return (
    <div className="col" style={{ gap: 16 }}>
      <div>
        <h1>{t("nav.settings")}</h1>
        <div className="small muted">{data.store.name} · {data.store.address}</div>
      </div>

      <div className="grid k2">
        <Card title="Сақтау саясаты" right={<Badge tone={data.store.retention_policy_verified ? "ok" : "warn"}>
          {data.store.retention_policy_verified ? "расталған" : "тексерілмеген"}
        </Badge>}>
          <div className="col" style={{ gap: 10 }}>
            <Row label="Сақтау мерзімі" value={`${p.retention_days} күн`} />
            <Row label="Жұмыс уақыты" value={`${p.open_hour}:00 – ${p.close_hour}:00`} />
            <Row label="Эскалация (ack жоқ болса)" value={`${p.escalate_after_sec} сек`} />
            <Row label="Unblur сілтемесі" value={`${p.media_token_ttl_sec} сек`} />
            <p className="tiny faint">{String(p.note)}</p>
          </div>
        </Card>

        <Card title="Privacy Center">
          <div className="col" style={{ gap: 10 }}>
            <Row label="Галереяда фото" value={data.privacy.public_gallery_photos ? "бар" : "жоқ"} />
            <Row label="Blur" value={String(data.privacy.blur)} />
            <Row label="Түпнұсқа" value={String(data.privacy.original)} />
            <Row label="Үшінші жақ скрипт" value={data.privacy.third_party_scripts ? "бар" : "жоқ"} />
            <Row label="Деректер орны" value={String(data.privacy.data_residency)} />
          </div>
        </Card>
      </div>

      <Card title="Комплаенс чеклисті">
        <div className="col" style={{ gap: 8 }}>
          {[
            "Фото тек қызметкерге — жария галереяда жоқ",
            "Құжат/карта санаты порталда жоқ, бөлек протокол",
            "Телефон нөмірі HMAC-hash + шифрланған мән",
            "Unblur — себеп + 5 мин signed URL + audit",
            "Қызметкер өшірілсе — сессия бірден жойылады",
            "Токен 192 бит, код 8 таңба (31 әліпби)",
            "CSV/Excel injection-нан қорғау",
          ].map((x) => (
            <div key={x} className="row small" style={{ gap: 8 }}>
              <span style={{ color: "var(--ok)", display: "inline-flex" }}><Icon name="check" size={16} /></span>{x}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
      <span className="small muted">{label}</span>
      <span className="small" style={{ fontWeight: 600, textAlign: "right" }}>{value}</span>
    </div>
  );
}
