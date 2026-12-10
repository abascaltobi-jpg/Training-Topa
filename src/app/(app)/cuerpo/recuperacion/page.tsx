// Cuerpo → Recuperación: cómo llegás hoy (semáforo) y la evolución de sueño, HRV, FC en reposo y Body Battery.
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { addDays, fmt, longDate, shortDate, todayISO } from "@/lib/format";
import { movingAverage } from "@/lib/stats";
import { HRV_STATUS, avgOf, loadRecovery, readiness, type Day, type Level } from "@/lib/recovery";
import { TrendChart } from "@/components/TrendChart";
import { CUERPO_TABS, RangePicker, Tabs } from "@/components/Tabs";
import { Card, PageHeader, Stat } from "@/components/ui";
import { GarminSync } from "@/components/GarminSync";
import { garminSyncConfigured, lastGarminData, lastGarminRun } from "@/lib/garminSync";
import { CHECKIN_COLS, CHECKIN_FIELDS, type Checkin } from "@/lib/checkin";


export const metadata: Metadata = { title: "Recuperación" };
const RANGES = [30, 90, 365];

const hm = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`);

// Estado: color + ícono + texto (nunca solo color)
const LEVEL: Record<Level, { icon: string; cls: string; word: string }> = {
  ok: { icon: "●", cls: "text-accent", word: "Bien" },
  warn: { icon: "▲", cls: "text-warn", word: "Atención" },
  bad: { icon: "■", cls: "text-bad", word: "Alerta" },
};

/** Serie diaria de un campo, con promedio de 7 días. */
function series(days: Day[], key: keyof Day, scale = 1) {
  const rows = days.filter((d) => typeof d[key] === "number").map((d) => ({ date: d.date, value: Math.round(((d[key] as number) / scale) * 10) / 10 }));
  return movingAverage(rows, 7).map((r) => ({ ...r, avg: Math.round(r.avg * 10) / 10 }));
}

export default async function RecuperacionPage(props: PageProps<"/cuerpo/recuperacion">) {
  const sp = await props.searchParams;
  const range = RANGES.includes(Number(sp.dias)) ? Number(sp.dias) : 30;
  const supabase = await createClient();
  const today = todayISO();

  const [all, { data: ckData }] = await Promise.all([
    loadRecovery(supabase, addDays(today, -Math.max(range, 60) - 30)),
    supabase.from("daily_checkins").select(CHECKIN_COLS).gte("day", addDays(today, -13)).order("day", { ascending: false }),
  ]);
  const checkins = (ckData ?? []) as Checkin[];
  const ckAvg = (k: (typeof CHECKIN_FIELDS)[number]["key"]) => {
    const v = checkins.filter((c) => c.day > addDays(today, -7) && c[k] != null).map((c) => c[k]!);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const days = all.filter((d) => d.date > addDays(today, -range));
  const r = readiness(all, today);
  const last = all.at(-1);

  const wk = (k: keyof Day) => avgOf(all, k, addDays(today, -6), today);
  const prevWk = (k: keyof Day) => avgOf(all, k, addDays(today, -13), addDays(today, -7));
  const cmp = (k: keyof Day, dec: number, unit: string, scale = 1) => {
    const a = wk(k), b = prevWk(k);
    if (a === null) return undefined;
    return b === null ? undefined : `Promedio 7 días: ${fmt(a / scale, dec)} ${unit} (semana anterior ${fmt(b / scale, dec)})`;
  };
  const band: [number, number] | undefined = last?.hrvLow && last?.hrvHigh ? [last.hrvLow, last.hrvHigh] : undefined;

  const [gLast, gRun] = await Promise.all([lastGarminData(supabase), lastGarminRun()]);
  const header = (
    <>
      <PageHeader title="Cuerpo" subtitle="Pesajes, antropometría, recuperación y actividad" />
      <Tabs items={CUERPO_TABS} active="/cuerpo/recuperacion" />
      <div className="mb-4"><GarminSync lastData={gLast} run={gRun} configured={garminSyncConfigured()} /></div>
    </>
  );

  if (!last) {
    return (
      <>
        {header}
        <Card><p className="text-sm text-muted">Todavía no llegaron datos de Garmin. Se sincronizan solos dos veces por día.</p></Card>
      </>
    );
  }

  const phases = last.sleepS ? [
    { label: "Profundo", s: last.deepS, hint: "recupera el cuerpo y los músculos" },
    { label: "REM", s: last.remS, hint: "recupera la cabeza y la memoria" },
    { label: "Liviano", s: last.lightS, hint: "transición" },
    { label: "Despierto", s: last.awakeS, hint: "interrupciones" },
  ] : [];
  const totalBed = phases.reduce((n, p) => n + (p.s ?? 0), 0);

  return (
    <>
      {header}

      {/* Cómo llegás hoy */}
      {r ? (
        <Card className="mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Cómo llegás hoy · <span className="capitalize">{longDate(r.day.date)}</span></p>
              <p className={`mt-1 text-xl font-semibold ${LEVEL[r.verdict.level].cls}`}>
                <span aria-hidden className="mr-2">{LEVEL[r.verdict.level].icon}</span>{r.verdict.title}
              </p>
              <p className="mt-1 max-w-2xl text-sm text-muted">{r.verdict.text}</p>
            </div>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {r.signals.map((s) => (
              <li key={s.label} className="rounded-lg border border-line bg-background/40 px-3 py-2 text-sm">
                <span className={`mr-2 ${LEVEL[s.level].cls}`} aria-hidden>{LEVEL[s.level].icon}</span>
                <span className="font-medium">{s.label}</span>
                <span className={`ml-2 text-xs ${LEVEL[s.level].cls}`}>{LEVEL[s.level].word}</span>
                <p className="mt-0.5 text-muted">{s.text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Es un indicador propio de Training Topa con reglas simples (no es el &quot;Training Readiness&quot; de Garmin). Usalo como guía, no como orden.
          </p>
        </Card>
      ) : (
        <Card className="mb-6"><p className="text-sm text-muted">Todavía no llegó el dato de anoche (último: {shortDate(last.date)}). Garmin se sincroniza a la mañana y a la noche.</p></Card>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sueño anoche" value={hm(last.sleepS)} hint={cmp("sleepS", 1, "h", 3600)} />
        <Stat label="HRV anoche" value={last.hrv !== null ? String(last.hrv) : "—"} unit="ms"
          hint={`Estado: ${last.hrvStatus ? HRV_STATUS[last.hrvStatus] ?? last.hrvStatus : "—"}${last.hrvWeek ? ` · promedio 7 días ${last.hrvWeek}` : ""}`} />
        <Stat label="FC en reposo" value={last.rhr !== null ? String(last.rhr) : "—"} unit="lpm" hint={cmp("rhr", 0, "lpm")} />
        <Stat label="Body Battery al despertar" value={last.bbHigh !== null ? String(last.bbHigh) : "—"} unit="/ 100"
          hint={last.bbCharged !== null ? `Se recargó +${last.bbCharged} durante la noche` : undefined} />
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted">Evolución</h2>
        <RangePicker base="/cuerpo/recuperacion" current={range} options={RANGES} />
      </div>
      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title="HRV por noche (ms)">
          <TrendChart data={series(days, "hrv")} unit="ms" decimals={0} avgLabel="Promedio 7 días" pointLabel="Cada noche"
            band={band} bandLabel="Tu rango normal según Garmin" />
          <p className="mt-2 text-xs text-muted">
            HRV (variabilidad cardíaca): cuanto más alta respecto de tu normal, mejor recuperado. Importa la tendencia, no un día suelto.
          </p>
        </Card>
        <Card title="Horas de sueño por noche">
          <TrendChart data={series(days, "sleepS", 3600)} unit="h" kind="bar" target={8} targetLabel="Meta" height={220} />
        </Card>
        <Card title="FC en reposo (lpm)">
          <TrendChart data={series(days, "rhr")} unit="lpm" decimals={0} avgLabel="Promedio 7 días" pointLabel="Cada día" />
          <p className="mt-2 text-xs text-muted">Si sube varios días seguidos, suele ser cansancio acumulado, estrés o que se viene un resfrío.</p>
        </Card>
        <Card title="Body Battery al despertar (0 a 100)">
          <TrendChart data={series(days, "bbHigh")} unit="" decimals={0} kind="bar" height={220} />
        </Card>
      </div>

      <div className="mb-6 grid gap-3 lg:grid-cols-2">
        <Card title={`Fases del sueño · noche al ${shortDate(last.date)}`}>
          {phases.length ? (
            <ul className="space-y-3 text-sm">
              {phases.map((p) => {
                const pct = totalBed ? ((p.s ?? 0) / totalBed) * 100 : 0;
                return (
                  <li key={p.label}>
                    <div className="flex justify-between"><span>{p.label} <span className="text-xs text-muted">· {p.hint}</span></span>
                      <span className="tabular-nums">{hm(p.s)} <span className="text-xs text-muted">{fmt(pct, 0)} %</span></span></div>
                    <div className="mt-1 h-2 rounded-full bg-foreground/5"><div className="h-2 rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted">Sin datos de sueño de esa noche.</p>}
          <p className="mt-3 text-xs text-muted">Referencia para adultos: profundo 13–23 % y REM 20–25 % del tiempo dormido.</p>
        </Card>
        <Card title="Otros datos del día">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Estrés promedio" value={last.stress !== null ? String(last.stress) : "—"} unit="/ 100" hint={wk("stress") !== null ? `Promedio 7 días: ${fmt(wk("stress"), 0)}` : undefined} />
            <Stat label="Pasos" value={last.steps !== null ? last.steps.toLocaleString("es-AR") : "—"} hint={wk("steps") !== null ? `Promedio 7 días: ${fmt(wk("steps"), 0)}` : undefined} />
            <Stat label="Puntaje de sueño" value={last.sleepScore !== null ? String(last.sleepScore) : "—"} unit="/ 100" hint={wk("sleepScore") !== null ? `Promedio 7 días: ${fmt(wk("sleepScore"), 0)}` : undefined} />
            <Stat label="Body Battery más bajo" value={last.bbLow !== null ? String(last.bbLow) : "—"} unit="/ 100" hint="El punto más bajo del día" />
          </div>
          <p className="mt-2 text-xs text-muted">Los pasos y el estrés del día de hoy siguen sumando hasta la próxima sincronización.</p>
        </Card>
      </div>

      <Card title="Check-in subjetivo · últimos 14 días" className="mb-6">
        {checkins.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hiciste ningún check-in. Se completa en Hoy: energía, ánimo, hambre y esfuerzo del entreno, de 1 a 5.</p>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {CHECKIN_FIELDS.map((f) => (
                <Stat key={f.key} label={f.label.split(" (")[0]} value={ckAvg(f.key) != null ? fmt(ckAvg(f.key)!, 1) : "—"} unit="/ 5" hint={`Promedio 7 días · 5 = ${f.high}`} />
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-2 pr-4 font-normal">Día</th>
                    {CHECKIN_FIELDS.map((f) => <th key={f.key} className="py-2 pr-4 text-center font-normal">{f.label.split(" (")[0]}</th>)}
                    <th className="py-2 font-normal">Nota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {checkins.map((c) => (
                    <tr key={c.day}>
                      <td className="py-2 pr-4">{shortDate(c.day)}</td>
                      {CHECKIN_FIELDS.map((f) => {
                        const v = c[f.key];
                        const bad = v != null && f.higherIsBetter != null && (f.higherIsBetter ? v <= 2 : v >= 4);
                        return <td key={f.key} className={`py-2 pr-4 text-center ${bad ? "text-warn" : ""}`}>{v ?? "—"}{bad && <span aria-hidden> ▲</span>}</td>;
                      })}
                      <td className="py-2 text-muted">{c.notes ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">▲ = valor que conviene mirar (energía o ánimo en 1–2, hambre en 4–5).</p>
          </>
        )}
      </Card>

      <Card title="Últimos 14 días">
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-normal">Día</th>
                <th className="py-2 pr-4 text-right font-normal">Sueño</th>
                <th className="py-2 pr-4 text-right font-normal">Puntaje</th>
                <th className="py-2 pr-4 text-right font-normal">HRV</th>
                <th className="py-2 pr-4 text-right font-normal">FC reposo</th>
                <th className="py-2 pr-4 text-right font-normal">Body Battery</th>
                <th className="py-2 pr-4 text-right font-normal">Estrés</th>
                <th className="py-2 text-right font-normal">Pasos</th>
              </tr>
            </thead>
            <tbody>
              {[...all].reverse().slice(0, 14).map((d) => (
                <tr key={d.date} className="border-t border-line">
                  <td className="py-2 pr-4">{shortDate(d.date)}</td>
                  <td className="py-2 pr-4 text-right">{hm(d.sleepS)}</td>
                  <td className="py-2 pr-4 text-right">{d.sleepScore ?? "—"}</td>
                  <td className={`py-2 pr-4 text-right ${d.hrv !== null && d.hrvLow !== null && d.hrv < d.hrvLow ? "text-bad" : ""}`}>{d.hrv !== null ? `${d.hrv} ms` : "—"}</td>
                  <td className="py-2 pr-4 text-right">{d.rhr !== null ? `${d.rhr} lpm` : "—"}</td>
                  <td className="py-2 pr-4 text-right">{d.bbHigh !== null ? `${d.bbLow ?? "—"} → ${d.bbHigh}` : "—"}</td>
                  <td className="py-2 pr-4 text-right">{d.stress ?? "—"}</td>
                  <td className="py-2 text-right">{d.steps !== null ? d.steps.toLocaleString("es-AR") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">Body Battery: mínimo → máximo del día. HRV en rojo = por debajo de tu rango normal. Datos de Garmin Connect.</p>
      </Card>
    </>
  );
}
