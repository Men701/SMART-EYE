import React, { useEffect, useState } from "react";
import { ApiError, api } from "../shared/api";
import "./ai-simulator.css";

type Scenario = "left" | "picked";
type SimulationResponse = {
  ok: boolean;
  demo: boolean;
  primary_written: boolean;
  event: { id: number; seq: number; type: string };
  tracks: Record<string, string>;
  human_review_required: boolean;
};

const STEPS = [
  "Зат көріністе пайда болды",
  "Анонимді трек уақытша байланыстырылды",
  "Зат орнында қалды немесе оған басқа трек жақындады",
  "Тексеруге арналған ескерту дайындалды",
];

export default function AiSimulator() {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [stage, setStage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [message, setMessage] = useState("");
  const [eventId, setEventId] = useState<number | null>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(preference.matches);
    updateMotion();
    preference.addEventListener("change", updateMotion);
    // Safe API GET initializes the same-site CSRF cookie before any demo write.
    void api.get("/api/health").catch(() => undefined);
    return () => preference.removeEventListener("change", updateMotion);
  }, []);

  async function run(next: Scenario) {
    if (busy) return;
    setScenario(next);
    setStage(0);
    setBusy(true);
    setMessage("");
    setEventId(null);
    const interval = window.setInterval(() => setStage((value) => Math.min(value + 1, 4)), 800);
    let result: SimulationResponse | null = null;
    let failure: unknown;
    try {
      result = await api.post<SimulationResponse>("/api/events/simulate/lost-item", { scenario: next });
    } catch (error) {
      failure = error;
    }
    await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 150 : 3400));
    window.clearInterval(interval);
    setStage(4);
    setBusy(false);
    if (result?.primary_written) {
      setEventId(result.event.id);
      setMessage(`Демо оқиға №${result.event.id} primary-де сақталды. Қызметкердің тексеруі қажет; сыртқы хабарлама жіберілген жоқ.`);
    } else if (failure instanceof ApiError && (failure.status === 401 || failure.status === 403)) {
      setMessage("Анимация экранда көрсетілді. Оқиғаны primary-ге тіркеу үшін қызметкер немесе әкімші ретінде кіріңіз.");
    } else if (failure instanceof ApiError && failure.status === 404) {
      setMessage("Демо режимі бұл ортада өшірулі. Анимация тек түсіндіру үшін көрсетілді.");
    } else {
      setMessage("Анимация аяқталды, бірақ серверге жазу мүмкін болмады. Қайталап көріңіз немесе жүйе күйін тексеріңіз.");
    }
  }

  return (
    <section className="ai-demo-section" id="ai-demo" aria-labelledby="ai-demo-title">
      <div className="lp-wrap">
        <div className="ai-demo-heading" data-reveal>
          <span className="ai-demo-kicker"><span className="ai-demo-kicker-dot" /> SmartEye · интерактивті демо</span>
          <h2 id="ai-demo-title">Зат жалғыз қалса, жүйе не істейді?</h2>
          <p>Көрініс анонимді уақытша тректер мен ескерту логикасын түсіндіреді. Бұл нақты камера ағыны немесе іске қосылған YOLO/ByteTrack моделі емес.</p>
        </div>

        <div className="ai-demo-card" data-reveal>
          <div className={`ai-demo-scene${busy ? " is-running" : scenario && stage === 4 ? " is-complete" : ""}`} data-scenario={scenario ?? "idle"} data-stage={stage}>
            <div className="ai-demo-scene-top"><span>БІР КАМЕРА · ШАРТТЫ КӨРІНІС</span><span className="ai-demo-live"><i /> {busy ? "СЦЕНАРИЙ ОЙНАТЫЛУДА" : scenario && stage === 4 ? "ДЕМО АЯҚТАЛДЫ" : "ДЕМО КҮЙІ"}</span></div>
            <svg viewBox="0 0 720 330" role="img" aria-labelledby="ai-scene-title ai-scene-desc">
              <title id="ai-scene-title">Зат пен анонимді тректердің демо анимациясы</title>
              <desc id="ai-scene-desc">Беті салынбаған екі адам сұлбасы және кассада қалған зат. Жүйе тексеру қажет оқиғаны көрсетеді.</desc>
              <defs>
                <linearGradient id="ai-floor" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#12212A"/><stop offset="1" stopColor="#0D141B"/></linearGradient>
                <linearGradient id="ai-path" x1="0" x2="1"><stop offset="0" stopColor="#2DD4BF" stopOpacity=".08"/><stop offset=".5" stopColor="#2DD4BF" stopOpacity=".7"/><stop offset="1" stopColor="#2DD4BF" stopOpacity=".12"/></linearGradient>
              </defs>
              <rect x="1" y="1" width="718" height="328" rx="18" fill="url(#ai-floor)" stroke="#263641"/>
              <path d="M30 265H690M30 205H690M30 145H690" stroke="#1B2A34" strokeDasharray="4 9"/>
              <rect x="42" y="38" width="166" height="56" rx="10" fill="#14242B" stroke="#28594F"/>
              <text x="58" y="62" fill="#8DE8D8" fontSize="12" fontWeight="700">СӨРЕ АЙМАҒЫ</text>
              <text x="58" y="80" fill="#70818D" fontSize="10">тауар зонасы · демо</text>
              <rect x="468" y="211" width="146" height="58" rx="10" fill="#15222B" stroke="#34434D"/>
              <text x="505" y="239" fill="#D4DEE5" fontSize="12" fontWeight="700">КАССА ҮСТЕЛІ</text>
              <text x="505" y="255" fill="#71818D" fontSize="10">оқиға зонасы</text>
              <path d="M110 224C218 138 318 154 395 207s143 45 213-4" fill="none" stroke="url(#ai-path)" strokeWidth="2" strokeDasharray="5 8" className="ai-demo-route"/>
              <g className="ai-demo-object">
                <circle cx="418" cy="202" r="35" fill="#2DD4BF" opacity=".08" className="ai-demo-object-pulse"/>
                <rect x="400" y="184" width="36" height="50" rx="8" fill="#243C43" stroke="#7BE7D4" strokeWidth="1.5"/>
                <rect x="407" y="191" width="22" height="30" rx="3" fill="#15242A"/>
                <circle cx="418" cy="226" r="2" fill="#7BE7D4"/>
                <rect x="390" y="157" width="56" height="20" rx="6" fill="#0B171B" stroke="#2B6C60"/>
                <text x="401" y="171" fill="#9EF1DF" fontSize="10" fontWeight="700">O-07</text>
              </g>
              <g className="ai-demo-person ai-demo-owner" transform="translate(142 220)">
                <circle cy="-22" r="8" fill="#AAB8C3"/><path d="M0-12c-9 0-13 6-13 14v20h26V2c0-8-4-14-13-14Z" fill="#708391"/>
                <path d="m-7 21-5 20m19-20 5 20" stroke="#708391" strokeWidth="6" strokeLinecap="round"/>
                <rect x="-26" y="-39" width="52" height="84" rx="8" fill="none" stroke="#69CFC0" strokeDasharray="4 4"/>
                <rect x="-27" y="-58" width="54" height="16" rx="5" fill="#12312D"/><text x="-18" y="-47" fill="#9EF1DF" fontSize="9">P-14 · уақытша</text>
              </g>
              <g className="ai-demo-person ai-demo-picker" transform="translate(624 220)">
                <circle cy="-22" r="8" fill="#C5B8A3"/><path d="M0-12c-9 0-13 6-13 14v20h26V2c0-8-4-14-13-14Z" fill="#8B7862"/>
                <path d="m-7 21-5 20m19-20 5 20" stroke="#8B7862" strokeWidth="6" strokeLinecap="round"/>
                <rect x="-26" y="-39" width="52" height="84" rx="8" fill="none" stroke="#E3B77D" strokeDasharray="4 4"/>
                <rect x="-29" y="-58" width="58" height="16" rx="5" fill="#382A1B"/><text x="-20" y="-47" fill="#F0D1A5" fontSize="9">P-15 · уақытша</text>
              </g>
              <g className="ai-demo-alert">
                <rect x="446" y="40" width="236" height="58" rx="12" fill="#2A1D20" stroke="#874950"/>
                <circle cx="466" cy="61" r="5" fill="#F87171"/><text x="480" y="65" fill="#FFD0D0" fontSize="11" fontWeight="700">ТЕКСЕРУ ҚАЖЕТ</text>
                <text x="462" y="84" fill="#B7C3CC" fontSize="10">Шешімді қызметкер қабылдайды</text>
              </g>
              <rect x="32" y="291" width="656" height="2" rx="1" fill="#263741"/>
              <rect x="32" y="291" width={`${Math.max(8, (stage / 4) * 656)}`} height="2" rx="1" fill="#2DD4BF" className="ai-demo-progress"/>
            </svg>
            <div className="ai-demo-scene-foot"><span>TRACK ID тек осы сценарийде қолданылады</span><span>БЕТ ТАНУ ЖОҚ</span></div>
          </div>

          <div className="ai-demo-controls">
            <div className="ai-demo-copy">
              <span className="ai-demo-eyebrow">СЦЕНАРИЙДІ ТАҢДАҢЫЗ</span>
              <h3>{scenario === "picked" ? "Басқа трек затқа жақындады" : scenario === "left" ? "Зат иесіз қалды" : "Екі жағдайды да көріңіз"}</h3>
              <p>{scenario === "picked"
                ? "Бұл әрекет автоматты түрде құқық бұзушылық деп белгіленбейді. Жүйе қызметкерге тек тексеру сұрауын береді."
                : "Зат белгіленген аймақта қозғалыссыз қалады, ал уақытша трек көріністен алыстайды. Демо таймер нақты уақыттан жылдам."}</p>
              <div className="ai-demo-timer"><span className={busy ? "ai-demo-timer-dot is-on" : "ai-demo-timer-dot"}/><span>Иесіз уақыт шегі: <strong>90 секунд</strong></span><small>анимацияда жылдамдатылған</small></div>
              <div className="ai-demo-buttons">
                <button className="btn btn-primary" type="button" onClick={() => void run("left")} disabled={busy}>Заттың қалуын көрсету</button>
                <button className="btn ai-demo-secondary" type="button" onClick={() => void run("picked")} disabled={busy}>Затты алуды көрсету</button>
              </div>
            </div>
            <div className="ai-demo-steps" aria-label="Сценарий қадамдары">
              {STEPS.map((step, index) => <div key={step} className={`ai-demo-step${stage > index ? " is-done" : stage === index && busy ? " is-current" : ""}`}>
                <span>{stage > index ? "✓" : index + 1}</span><p>{step}</p>
              </div>)}
              <p className="ai-demo-status" role="status" aria-live="polite">{message || (busy ? "Синтетикалық көрініс орындалып жатыр…" : "Батырманы басып, анимацияны бастаңыз.")}</p>
              {eventId && <a className="ai-demo-event-link" href={`/app/events/${eventId}`}>Әкімші панеліндегі оқиғаны ашу <span aria-hidden="true">↗</span></a>}
              {!eventId && message.includes("қызметкер") && <a className="ai-demo-event-link" href="/app/">Қызметкер панеліне кіру <span aria-hidden="true">↗</span></a>}
            </div>
          </div>
        </div>
        <p className="ai-demo-disclaimer">Демо батырмасы нақты камерадан кадр алмайды және сыртқы хабарлама жібермейді. Жүйеге кірген әкімші сценарийді primary-де «демо» белгісімен сақтай алады; автоматты биометриялық сәйкестендіру жоқ.</p>
      </div>
    </section>
  );
}
