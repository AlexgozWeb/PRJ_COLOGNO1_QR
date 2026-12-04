"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONSISTENCY_LABELS, type ConsistencyIssueCode, type ConsistencyRow } from "../lib/types";
import { APP_VERSION } from "../lib/version";
import { AssociateRowModals, EditIcon, TrashIcon, useAssociateRowCrud, ViewIcon } from "./AssociateModals";

type SortKey = "codiceSocio" | "nome" | "cognome" | "dataNascita" | "tipo" | "commento";
type Sort = { key: SortKey; dir: 1 | -1 };

const COLS: { key: SortKey; label: string }[] = [
  { key: "codiceSocio", label: "Codice socio" },
  { key: "nome", label: "Nome" },
  { key: "cognome", label: "Cognome" },
  { key: "dataNascita", label: "Data di nascita" },
  { key: "tipo", label: "Titolo" },
  { key: "commento", label: "Commento / Anomalie" },
];

const DEFAULT_ORDER: Sort[] = [
  { key: "codiceSocio", dir: 1 },
  { key: "tipo", dir: 1 },
  { key: "cognome", dir: 1 },
  { key: "nome", dir: 1 },
];

const collator = new Intl.Collator("it", { numeric: true, sensitivity: "base" });
const dateKey = (d: string) => d.split("/").reverse().join("");
const commentText = (r: ConsistencyRow) => r.issues.map((i) => i.message).join(" | ");

function cmp(a: ConsistencyRow, b: ConsistencyRow, key: SortKey): number {
  if (key === "dataNascita") return dateKey(a.dataNascita).localeCompare(dateKey(b.dataNascita));
  if (key === "commento") return collator.compare(commentText(a), commentText(b));
  return collator.compare(a[key], b[key]);
}

export default function ConsistencyCheckPage({ code, onBack }: { code: string; onBack: () => void }) {
  const [rows, setRows] = useState<ConsistencyRow[] | null>(null);
  const [totalChecked, setTotalChecked] = useState(0);
  const [assemblyDate, setAssemblyDate] = useState("");
  const [countsByCode, setCountsByCode] = useState<Record<ConsistencyIssueCode, number> | null>(null);
  const [closed, setClosed] = useState(false);
  const [updated, setUpdated] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [issueFilter, setIssueFilter] = useState<"" | ConsistencyIssueCode>("");
  const [sort, setSort] = useState<Sort | null>(null);
  const [filters, setFilters] = useState<Partial<Record<SortKey, string>>>({});
  const seq = useRef(0);
  const alive = useRef(true);

  const loadConsistency = useCallback(async () => {
    const mySeq = ++seq.current;
    setLoading(true);
    try {
      const res = await fetch("/api/associates/consistency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Errore");
      if (alive.current && mySeq === seq.current) {
        setRows(data.rows);
        setTotalChecked(data.totalChecked ?? 0);
        setAssemblyDate(data.assemblyDate ?? "");
        setCountsByCode(data.countsByCode ?? null);
        setClosed(!!data.registrationsClosed);
        setUpdated(new Date(data.aggiornato).toLocaleTimeString("it-IT"));
        setErr("");
      }
    } catch (e) {
      if (alive.current && mySeq === seq.current) setErr((e as Error).message);
    } finally {
      if (alive.current && mySeq === seq.current) setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    alive.current = true;
    loadConsistency();
    return () => {
      alive.current = false;
    };
  }, [loadConsistency]);

  const crud = useAssociateRowCrud({ code, onChanged: loadConsistency });

  const shown = useMemo(() => {
    if (!rows) return [];
    const activeFilters = COLS.filter((c) => (filters[c.key] ?? "").trim() !== "");
    const out = rows.filter((r) => {
      if (issueFilter && !r.issues.some((i) => i.code === issueFilter)) return false;
      return activeFilters.every((c) => {
        const needle = (filters[c.key] ?? "").trim().toLowerCase();
        if (c.key === "commento") {
          return r.issues.some(
            (i) => i.message.toLowerCase().includes(needle) || i.label.toLowerCase().includes(needle),
          );
        }
        return String(r[c.key]).toLowerCase().includes(needle);
      });
    });
    const order = sort ? [sort] : DEFAULT_ORDER;
    return out.sort((a, b) => {
      for (const o of order) {
        const c = cmp(a, b, o.key) * o.dir;
        if (c) return c;
      }
      return 0;
    });
  }, [rows, issueFilter, filters, sort]);

  const toggle = (key: SortKey, dir: 1 | -1) => setSort((s) => (s && s.key === key && s.dir === dir ? null : { key, dir }));
  const setFilter = (key: SortKey, v: string) => setFilters((f) => ({ ...f, [key]: v }));
  const busy = loading || crud.busy;

  return (
    <>
      <main className={`report${crud.modal ? " blur" : ""}`}>
        <span className="versionBadge" title="Versione app">{APP_VERSION}</span>
        <h1>Check Coerenza</h1>
        <div className="reportBar">
          <p className="sub">
            {rows
              ? `${shown.length} di ${rows.length} nominativi con anomalie · su ${totalChecked} righe${assemblyDate ? ` · soglia 18 anni al ${assemblyDate}` : ""}`
              : "Analisi elenco associati in corso…"}
            {updated ? ` (ore ${updated})` : ""}
            {closed ? " · registrazioni chiuse" : ""}
          </p>
          <button type="button" className="btn btnSmall" onClick={onBack}>
            Torna a Gestisci Associati
          </button>
        </div>

        <div className="assocToolbar">
          <label className="consistencyFilter">
            <span>Filtra anomalia:</span>
            <select
              className="consistencySelect"
              aria-label="Filtra per tipo di anomalia"
              value={issueFilter}
              disabled={!rows || crud.modal !== null}
              onChange={(e) => setIssueFilter(e.target.value as "" | ConsistencyIssueCode)}
            >
              <option value="">Tutte le anomalie ({rows?.length ?? 0})</option>
              {(Object.keys(CONSISTENCY_LABELS) as ConsistencyIssueCode[]).map((issueCode) => (
                <option key={issueCode} value={issueCode}>
                  {CONSISTENCY_LABELS[issueCode]} ({countsByCode?.[issueCode] ?? 0})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btnSmall infoBtn assocToolbarRight"
            disabled={busy || crud.modal !== null}
            onClick={loadConsistency}
          >
            {loading ? "Verifica…" : "Riesegui controllo"}
          </button>
        </div>

        {err && <p className="sub" style={{ color: "#fca5a5" }}>{err}</p>}
        {!rows && !err && <div className="spinner" role="status" aria-label="Caricamento" />}

        {rows && rows.length === 0 && !err && (
          <section className="consistencyOk" aria-live="polite">
            <div className="badge ok">✓</div>
            <h2>Nessuna anomalia rilevata</h2>
            <p>
              Tutte le {totalChecked} righe risultano coerenti rispetto ai controlli attivi (soglia 18 anni al{" "}
              {assemblyDate}).
            </p>
          </section>
        )}

        {rows && rows.length > 0 && (
          <div className="tableWrap">
            <table className="reportTable">
              <thead>
                <tr>
                  {COLS.map((c) => (
                    <th key={c.key}>
                      <div className="th">
                        <span>{c.label}</span>
                        <span className="arrows">
                          <button
                            type="button"
                            aria-label={`${c.label} crescente`}
                            className={sort?.key === c.key && sort.dir === 1 ? "on" : ""}
                            onClick={() => toggle(c.key, 1)}
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            aria-label={`${c.label} decrescente`}
                            className={sort?.key === c.key && sort.dir === -1 ? "on" : ""}
                            onClick={() => toggle(c.key, -1)}
                          >
                            ▼
                          </button>
                        </span>
                      </div>
                    </th>
                  ))}
                  <th><div className="th"><span>Azioni</span></div></th>
                </tr>
                <tr>
                  {COLS.map((c) => (
                    <th key={c.key}>
                      <input
                        value={filters[c.key] ?? ""}
                        onChange={(e) => setFilter(c.key, e.target.value)}
                        placeholder="Filtra…"
                        aria-label={`Filtro ${c.label}`}
                      />
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.rowNumber}-${r.fingerprint}`}>
                    <td>{r.codiceSocio || "—"}</td>
                    <td>{r.nome || "—"}</td>
                    <td>{r.cognome || "—"}</td>
                    <td>{r.dataNascita || "—"}</td>
                    <td>{r.tipo || "—"}</td>
                    <td className="commentCell">
                      <ul className="issueList">
                        {r.issues.map((iss, idx) => (
                          <li key={`${iss.code}-${idx}`}>{iss.message}</li>
                        ))}
                      </ul>
                    </td>
                    <td className="actionsCell">
                      <span className="actionsWrap">
                        <button
                          type="button"
                          className="iconBtn edit"
                          disabled={busy || crud.modal !== null}
                          title="Modifica nominativo"
                          aria-label={`Modifica ${r.nome} ${r.cognome}`}
                          onClick={() => crud.openAction(r, "edit")}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          className="iconBtn view"
                          disabled={busy || crud.modal !== null}
                          title="Visualizza dettaglio"
                          aria-label={`Visualizza ${r.nome} ${r.cognome}`}
                          onClick={() => crud.openAction(r, "view")}
                        >
                          <ViewIcon />
                        </button>
                        <button
                          type="button"
                          className="iconBtn del"
                          disabled={busy || crud.modal !== null}
                          title="Elimina nominativo"
                          aria-label={`Elimina ${r.nome} ${r.cognome}`}
                          onClick={() => crud.openAction(r, "delete")}
                        >
                          <TrashIcon />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr><td colSpan={COLS.length + 1} className="empty">Nessun risultato per il filtro selezionato</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <AssociateRowModals crud={crud} busy={busy} />
    </>
  );
}
