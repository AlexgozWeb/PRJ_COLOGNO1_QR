"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APP_VERSION } from "../lib/version";
import {
  adminPost,
  type AssociateDetail,
  AssociateRowModals,
  buildPayload,
  EditIcon,
  emptyForm,
  PersonFormGrid,
  type PersonFormFields,
  TrashIcon,
  useAssociateRowCrud,
  validateFormClient,
  ViewIcon,
} from "./AssociateModals";

type Row = {
  rowNumber: number;
  fingerprint: string;
  codiceSocio: string;
  nome: string;
  cognome: string;
  dataNascita: string;
  luogoNascita: string;
  tipo: string;
  adultoGiovane: string;
  votante: boolean;
};

type SortKey = "codiceSocio" | "nome" | "cognome" | "dataNascita" | "luogoNascita" | "tipo" | "votante";
type Sort = { key: SortKey; dir: 1 | -1 };

type CreateModal =
  | { m: "createSocio"; form: PersonFormFields }
  | {
      m: "createTutor";
      search: string;
      selectedRowNumbers: number[];
      adultSearch: string;
      selectedAdultRow: number | null;
      form: PersonFormFields;
    };

const COLS: { key: SortKey; label: string }[] = [
  { key: "codiceSocio", label: "Codice socio" },
  { key: "nome", label: "Nome" },
  { key: "cognome", label: "Cognome" },
  { key: "dataNascita", label: "Data di nascita" },
  { key: "luogoNascita", label: "Comune di nascita" },
  { key: "tipo", label: "Titolo" },
  { key: "votante", label: "Votante" },
];

const collator = new Intl.Collator("it", { numeric: true, sensitivity: "base" });
const dateKey = (d: string) => d.split("/").reverse().join("");

function cmp(a: Row, b: Row, key: SortKey): number {
  if (key === "votante") return Number(a.votante) - Number(b.votante);
  if (key === "dataNascita") return dateKey(a.dataNascita).localeCompare(dateKey(b.dataNascita));
  return collator.compare(a[key], b[key]);
}

const normKey = (s: string) => s.trim().toUpperCase().replace(/\s+/g, " ");

/** Estrae l'elenco deduplicato di Soci Adulti e Tutori già presenti per precompilare un nuovo Tutore. */
export function extractExistingAdults(rows: Row[]): { row: Row; roleLabel: string }[] {
  const byPerson = new Map<string, { row: Row; roles: Set<string> }>();
  for (const r of rows) {
    const tipoUp = r.tipo.trim().toUpperCase();
    const agUp = r.adultoGiovane.trim().toUpperCase();
    let role: string | null = null;
    if (tipoUp === "TUTORE") role = "Tutore";
    else if (tipoUp === "SOCIO" && agUp === "ADULTO") role = "Socio Adulto";
    if (!role) continue;

    const key = [normKey(r.cognome), normKey(r.nome), r.dataNascita.trim(), normKey(r.luogoNascita)].join("|");
    const existing = byPerson.get(key);
    if (!existing) {
      byPerson.set(key, { row: r, roles: new Set([role]) });
    } else {
      existing.roles.add(role);
      if (tipoUp === "SOCIO" && existing.row.tipo.trim().toUpperCase() !== "SOCIO") {
        existing.row = r;
      }
    }
  }

  return [...byPerson.values()]
    .map(({ row, roles }) => ({
      row,
      roleLabel: ["Socio Adulto", "Tutore"].filter((x) => roles.has(x)).join(" / "),
    }))
    .sort(
      (a, b) =>
        collator.compare(a.row.cognome, b.row.cognome) ||
        collator.compare(a.row.nome, b.row.nome) ||
        dateKey(a.row.dataNascita).localeCompare(dateKey(b.row.dataNascita)),
    );
}

const DEFAULT_ORDER: Sort[] = [
  { key: "codiceSocio", dir: 1 },
  { key: "tipo", dir: 1 },
  { key: "cognome", dir: 1 },
  { key: "nome", dir: 1 },
];

export default function AssociatesPage({
  code,
  onBack,
  onConsistencyCheck,
}: {
  code: string;
  onBack: () => void;
  onConsistencyCheck: () => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [err, setErr] = useState("");
  const [updated, setUpdated] = useState("");
  const [sort, setSort] = useState<Sort | null>(null);
  const [filters, setFilters] = useState<Partial<Record<SortKey, string>>>({});
  const [createModal, setCreateModal] = useState<CreateModal | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitErr, setSubmitErr] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const alive = useRef(true);

  const loadAssociates = useCallback(async () => {
    const mySeq = ++seq.current;
    try {
      const res = await fetch("/api/associates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Errore");
      if (alive.current && mySeq === seq.current) {
        setRows(data.rows);
        setClosed(!!data.registrationsClosed);
        setUpdated(new Date(data.aggiornato).toLocaleTimeString("it-IT"));
        setErr("");
      }
    } catch (e) {
      if (alive.current && mySeq === seq.current) setErr((e as Error).message);
    }
  }, [code]);

  useEffect(() => {
    alive.current = true;
    loadAssociates();
    const t = setInterval(loadAssociates, 10000);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [loadAssociates]);

  const crud = useAssociateRowCrud({
    code,
    externalBlocked: busy || createModal !== null,
    onChanged: loadAssociates,
  });

  const shown = useMemo(() => {
    if (!rows) return [];
    const f = COLS.filter((c) => c.key !== "votante" && (filters[c.key] ?? "").trim() !== "");
    const out = rows.filter((r) => {
      if (filters.votante === "1" && !r.votante) return false;
      if (filters.votante === "0" && r.votante) return false;
      return f.every((c) => String(r[c.key]).toLowerCase().includes((filters[c.key] ?? "").trim().toLowerCase()));
    });
    const order = sort ? [sort] : DEFAULT_ORDER;
    return out.sort((a, b) => {
      for (const o of order) {
        const c = cmp(a, b, o.key) * o.dir;
        if (c) return c;
      }
      return 0;
    });
  }, [rows, filters, sort]);

  const youngSoci = useMemo(() => {
    if (!rows) return [];
    return rows
      .filter((r) => r.tipo.trim().toUpperCase() === "SOCIO" && r.adultoGiovane.trim().toUpperCase() === "GIOVANE")
      .sort(
        (a, b) =>
          collator.compare(a.cognome, b.cognome) ||
          collator.compare(a.nome, b.nome) ||
          collator.compare(a.codiceSocio, b.codiceSocio),
      );
  }, [rows]);

  const selectedYouthCodes = useMemo(() => {
    if (createModal?.m !== "createTutor") return [];
    const selectedSet = new Set(createModal.selectedRowNumbers);
    return [...new Set(youngSoci.filter((y) => selectedSet.has(y.rowNumber)).map((y) => y.codiceSocio).filter(Boolean))];
  }, [createModal, youngSoci]);

  const filteredYouth = useMemo(() => {
    if (createModal?.m !== "createTutor") return [];
    const q = createModal.search.trim().toLowerCase();
    if (!q) return youngSoci;
    return youngSoci.filter((y) =>
      `${y.codiceSocio} ${y.cognome} ${y.nome} ${y.dataNascita}`.toLowerCase().includes(q),
    );
  }, [createModal, youngSoci]);

  const existingAdults = useMemo(() => extractExistingAdults(rows ?? []), [rows]);

  const filteredAdults = useMemo(() => {
    if (createModal?.m !== "createTutor") return [];
    const q = createModal.adultSearch.trim().toLowerCase();
    if (!q) return existingAdults;
    return existingAdults.filter(({ row: r }) =>
      `${r.codiceSocio} ${r.cognome} ${r.nome} ${r.dataNascita}`.toLowerCase().includes(q),
    );
  }, [createModal, existingAdults]);

  const selectedAdultItem = useMemo(() => {
    if (createModal?.m !== "createTutor" || createModal.selectedAdultRow === null) return null;
    return existingAdults.find((a) => a.row.rowNumber === createModal.selectedAdultRow) ?? null;
  }, [createModal, existingAdults]);

  function resetFormUi() {
    setFieldErrors({});
    setSubmitErr("");
    setTouched(false);
  }

  async function onSaveCreateSocio(e: React.FormEvent) {
    e.preventDefault();
    if (createModal?.m !== "createSocio" || busy || crud.busy) return;
    setTouched(true);
    setSubmitErr("");
    const localErrors = validateFormClient(createModal.form, { requireCodice: true, requireAdult: false });
    setFieldErrors(localErrors);
    if (Object.keys(localErrors).length > 0) return;

    setBusy(true);
    try {
      const res = await adminPost(code, "/api/associates/create", {
        kind: "socio",
        data: buildPayload(createModal.form, true),
      });
      if (!res.ok) {
        if (res.status === 400 && res.data.errors) {
          setFieldErrors(res.data.errors);
          return;
        }
        setSubmitErr(res.data.error || "Errore durante l'inserimento.");
        return;
      }
      setCreateModal(null);
      await loadAssociates();
    } catch (err2) {
      setSubmitErr((err2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onSaveCreateTutor(e: React.FormEvent) {
    e.preventDefault();
    if (createModal?.m !== "createTutor" || busy || crud.busy) return;
    setTouched(true);
    setSubmitErr("");
    const localErrors = validateFormClient(createModal.form, { requireCodice: false, requireAdult: true });
    if (selectedYouthCodes.length === 0) localErrors.codiciSocio = "Seleziona almeno un ragazzo seguito.";
    setFieldErrors(localErrors);
    if (Object.keys(localErrors).length > 0) return;

    setBusy(true);
    try {
      const res = await adminPost(code, "/api/associates/create", {
        kind: "tutor",
        codiciSocio: selectedYouthCodes,
        data: buildPayload(createModal.form, true),
      });
      if (!res.ok) {
        if (res.status === 400 && res.data.errors) {
          setFieldErrors(res.data.errors);
          return;
        }
        setSubmitErr(res.data.error || "Errore durante l'inserimento.");
        return;
      }
      setCreateModal(null);
      await loadAssociates();
    } catch (err2) {
      setSubmitErr((err2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const updateCreateField = <K extends keyof PersonFormFields>(key: K, val: PersonFormFields[K]) => {
    setCreateModal((m) => (m ? { ...m, form: { ...m.form, [key]: val } } : m));
    setSubmitErr("");
    setFieldErrors((prev) => {
      if (!prev[key as string]) return prev;
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  };

  function toggleYouthRow(rowNumber: number) {
    setCreateModal((m) => {
      if (m?.m !== "createTutor") return m;
      const exists = m.selectedRowNumbers.includes(rowNumber);
      const next = exists ? m.selectedRowNumbers.filter((x) => x !== rowNumber) : [...m.selectedRowNumbers, rowNumber];
      return { ...m, selectedRowNumbers: next };
    });
    setSubmitErr("");
    setFieldErrors((prev) => {
      if (!prev.codiciSocio) return prev;
      const next = { ...prev };
      delete next.codiciSocio;
      return next;
    });
  }

  function clearAdultPrefillFeedback() {
    setSubmitErr("");
    setFieldErrors((prev): Record<string, string> => (prev.codiciSocio ? { codiciSocio: prev.codiciSocio } : {}));
    setTouched(false);
  }

  async function onSelectExistingAdult(row: Row) {
    if (createModal?.m !== "createTutor" || busy || crud.busy) return;
    clearAdultPrefillFeedback();
    setCreateModal((m) => (m?.m === "createTutor" ? { ...m, selectedAdultRow: row.rowNumber } : m));
    setBusy(true);
    try {
      const res = await adminPost(code, "/api/associates/detail", {
        rowNumber: row.rowNumber,
        fingerprint: row.fingerprint,
      });
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) await loadAssociates();
        setSubmitErr(res.data.error || "Impossibile caricare i dati del nominativo.");
        setCreateModal((m) => (m?.m === "createTutor" ? { ...m, selectedAdultRow: null } : m));
        return;
      }
      const d = res.data.detail as AssociateDetail;
      setCreateModal((m) =>
        m?.m === "createTutor"
          ? {
              ...m,
              selectedAdultRow: row.rowNumber,
              form: {
                ...emptyForm("Tutore"),
                cognome: d.cognome,
                nome: d.nome,
                codiceFiscale: d.codiceFiscale,
                dataNascita: d.dataNascita,
                luogoNascita: d.luogoNascita,
                cellulare: d.cellulare,
                email: d.email,
                dataDeliberaAmmissione: d.dataDeliberaAmmissione,
              },
            }
          : m,
      );
    } catch (e) {
      setSubmitErr((e as Error).message);
      setCreateModal((m) => (m?.m === "createTutor" ? { ...m, selectedAdultRow: null } : m));
    } finally {
      setBusy(false);
    }
  }

  function onClearExistingAdult() {
    clearAdultPrefillFeedback();
    setCreateModal((m) => (m?.m === "createTutor" ? { ...m, selectedAdultRow: null, form: emptyForm("Tutore") } : m));
  }

  const toggle = (key: SortKey, dir: 1 | -1) => setSort((s) => (s && s.key === key && s.dir === dir ? null : { key, dir }));
  const setFilter = (key: SortKey, v: string) => setFilters((f) => ({ ...f, [key]: v }));

  const activeCreateErrors = useMemo(() => {
    if (!createModal || !touched) return fieldErrors;
    const local = validateFormClient(createModal.form, {
      requireCodice: createModal.m !== "createTutor",
      requireAdult: createModal.m === "createTutor",
    });
    if (createModal.m === "createTutor" && selectedYouthCodes.length === 0) {
      local.codiciSocio = "Seleziona almeno un ragazzo seguito.";
    }
    return { ...local, ...fieldErrors };
  }, [createModal, touched, fieldErrors, selectedYouthCodes.length]);

  const anyModal = createModal !== null || crud.modal !== null;
  const anyBusy = busy || crud.busy;

  return (
    <>
      <main className={`report${anyModal ? " blur" : ""}`}>
        <span className="versionBadge" title="Versione app">{APP_VERSION}</span>
        <h1>Gestisci Associati</h1>
        <div className="reportBar">
          <p className="sub">
            {rows ? `${shown.length} di ${rows.length} associati` : ""} · aggiornato ogni 10 s{updated ? ` (ore ${updated})` : ""}
            {closed ? " · registrazioni chiuse" : ""}
          </p>
          <button className="btn btnSmall" onClick={onBack}>Torna alle statistiche</button>
        </div>
        <div className="assocToolbar">
          <div className="assocToolbarGroup">
            <button
              type="button"
              className="btn btnSmall okBtn"
              disabled={anyBusy || anyModal || !rows}
              onClick={() => {
                resetFormUi();
                setCreateModal({ m: "createSocio", form: emptyForm("Socio") });
              }}
            >
              Aggiungi Socio
            </button>
            <button
              type="button"
              className="btn btnSmall okBtn"
              disabled={anyBusy || anyModal || !rows}
              onClick={() => {
                resetFormUi();
                setCreateModal({
                  m: "createTutor",
                  search: "",
                  selectedRowNumbers: [],
                  adultSearch: "",
                  selectedAdultRow: null,
                  form: emptyForm("Tutore"),
                });
              }}
            >
              Aggiungi Tutore
            </button>
          </div>
          <button
            type="button"
            className="btn btnSmall infoBtn assocToolbarRight"
            disabled={anyBusy || anyModal}
            onClick={onConsistencyCheck}
          >
            Check Coerenza
          </button>
        </div>
        {err && <p className="sub" style={{ color: "#fca5a5" }}>{err}</p>}
        {!rows && !err && <div className="spinner" role="status" aria-label="Caricamento" />}
        {rows && (
          <div className="tableWrap">
            <table className="reportTable">
              <thead>
                <tr>
                  {COLS.map((c) => (
                    <th key={c.key}>
                      <div className="th">
                        <span>{c.label}</span>
                        <span className="arrows">
                          <button type="button" aria-label={`${c.label} crescente`} className={sort?.key === c.key && sort.dir === 1 ? "on" : ""} onClick={() => toggle(c.key, 1)}>▲</button>
                          <button type="button" aria-label={`${c.label} decrescente`} className={sort?.key === c.key && sort.dir === -1 ? "on" : ""} onClick={() => toggle(c.key, -1)}>▼</button>
                        </span>
                      </div>
                    </th>
                  ))}
                  <th><div className="th"><span>Azioni</span></div></th>
                </tr>
                <tr>
                  {COLS.map((c) => (
                    <th key={c.key}>
                      {c.key === "votante" ? (
                        <select value={filters.votante ?? ""} onChange={(e) => setFilter("votante", e.target.value)} aria-label="Filtro votante">
                          <option value="">Tutti</option>
                          <option value="1">Sì</option>
                          <option value="0">No</option>
                        </select>
                      ) : (
                        <input value={filters[c.key] ?? ""} onChange={(e) => setFilter(c.key, e.target.value)} placeholder="Filtra…" aria-label={`Filtro ${c.label}`} />
                      )}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.rowNumber}-${r.fingerprint}`}>
                    <td>{r.codiceSocio}</td>
                    <td>{r.nome}</td>
                    <td>{r.cognome}</td>
                    <td>{r.dataNascita}</td>
                    <td>{r.luogoNascita}</td>
                    <td>{r.tipo}</td>
                    <td>{r.votante ? "Sì" : "No"}</td>
                    <td className="actionsCell">
                      <span className="actionsWrap">
                        <button
                          type="button"
                          className="iconBtn view"
                          disabled={anyBusy || anyModal}
                          title="Visualizza dettaglio"
                          aria-label={`Visualizza ${r.nome} ${r.cognome}`}
                          onClick={() => crud.openAction(r, "view")}
                        >
                          <ViewIcon />
                        </button>
                        <button
                          type="button"
                          className="iconBtn edit"
                          disabled={anyBusy || anyModal}
                          title="Modifica nominativo"
                          aria-label={`Modifica ${r.nome} ${r.cognome}`}
                          onClick={() => crud.openAction(r, "edit")}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          className="iconBtn del"
                          disabled={anyBusy || anyModal}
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
                  <tr><td colSpan={COLS.length + 1} className="empty">Nessun risultato</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <AssociateRowModals crud={crud} busy={anyBusy} />

      {createModal?.m === "createSocio" && (
        <div className="overlay"><div className="card summaryCard editCard">
          <h2>Aggiungi Socio</h2>
          {submitErr && <p className="formAlert">{submitErr}</p>}
          <form onSubmit={onSaveCreateSocio} noValidate>
            <PersonFormGrid
              mode="createSocio"
              form={createModal.form}
              errors={activeCreateErrors}
              onChange={updateCreateField}
            />
            <div className="actions">
              <button className="btn okBtn" type="submit" disabled={anyBusy}>
                {anyBusy ? "Salvataggio…" : "Salva Socio"}
              </button>
              <button className="btn secondary" type="button" disabled={anyBusy} onClick={() => setCreateModal(null)}>
                Annulla
              </button>
            </div>
          </form>
        </div></div>
      )}

      {createModal?.m === "createTutor" && (
        <div className="overlay"><div className="card summaryCard editCard">
          <h2>Aggiungi Tutore</h2>
          {submitErr && <p className="formAlert">{submitErr}</p>}
          <div className="youthBox">
            <span className="youthTitle">Ragazzi seguiti (Soci Giovani) *</span>
            <input
              className="youthSearch"
              placeholder="Filtra ragazzo per codice, cognome, nome o data…"
              value={createModal.search}
              disabled={anyBusy}
              onChange={(e) => setCreateModal((m) => (m?.m === "createTutor" ? { ...m, search: e.target.value } : m))}
            />
            <div className="youthList">
              {filteredYouth.length > 0 ? (
                filteredYouth.map((y) => (
                  <label key={y.rowNumber} className="youthItem">
                    <input
                      type="checkbox"
                      disabled={anyBusy}
                      checked={createModal.selectedRowNumbers.includes(y.rowNumber)}
                      onChange={() => toggleYouthRow(y.rowNumber)}
                    />
                    <span>
                      {y.codiceSocio} — {y.cognome} {y.nome}{y.dataNascita ? ` — ${y.dataNascita}` : ""}
                    </span>
                  </label>
                ))
              ) : (
                <p className="youthEmpty">Nessun Socio Giovane disponibile</p>
              )}
            </div>
            {selectedYouthCodes.length === 0 ? (
              <p className={`youthStatus${activeCreateErrors.codiciSocio ? " warn" : ""}`}>
                {activeCreateErrors.codiciSocio || "Seleziona almeno un ragazzo seguito per abilitare i campi del tutore."}
              </p>
            ) : (
              <p className="youthStatus">
                Selezionati: {createModal.selectedRowNumbers.length} {createModal.selectedRowNumbers.length === 1 ? "ragazzo" : "ragazzi"} · Codice Socio:{" "}
                <strong>{selectedYouthCodes.join(", ")}</strong>
              </p>
            )}
          </div>
          <form onSubmit={onSaveCreateTutor} noValidate>
            <fieldset className="tutorFieldset" disabled={selectedYouthCodes.length === 0 || anyBusy}>
              <div className="youthBox">
                <div className="youthHeader">
                  <span className="youthTitle">Precompila da Socio Adulto o Tutore già presente (facoltativo)</span>
                  {createModal.selectedAdultRow !== null && (
                    <button type="button" className="linkBtn" disabled={anyBusy || selectedYouthCodes.length === 0} onClick={onClearExistingAdult}>
                      Svuota selezione
                    </button>
                  )}
                </div>
                <input
                  className="youthSearch"
                  placeholder="Filtra per codice, cognome, nome o data…"
                  value={createModal.adultSearch}
                  onChange={(e) => setCreateModal((m) => (m?.m === "createTutor" ? { ...m, adultSearch: e.target.value } : m))}
                />
                <div className="youthList">
                  {filteredAdults.length > 0 ? (
                    filteredAdults.map((a) => (
                      <label key={a.row.rowNumber} className="youthItem">
                        <input
                          type="radio"
                          name="existingAdultPrefill"
                          checked={createModal.selectedAdultRow === a.row.rowNumber}
                          onChange={() => onSelectExistingAdult(a.row)}
                        />
                        <span>
                          {a.row.codiceSocio} — {a.row.cognome} {a.row.nome}
                          {a.row.dataNascita ? ` — ${a.row.dataNascita}` : ""}
                        </span>
                      </label>
                    ))
                  ) : (
                    <p className="youthEmpty">Nessun Socio Adulto o Tutore trovato</p>
                  )}
                </div>
                {selectedAdultItem ? (
                  <p className="youthStatus">
                    Campi precompilati da: <strong>{selectedAdultItem.row.cognome} {selectedAdultItem.row.nome}</strong>{" "}
                    (modificabili prima del salvataggio; il Codice Socio resta quello dei ragazzi selezionati).
                  </p>
                ) : (
                  <p className="youthStatus">Facoltativo: seleziona un nominativo per precompilare i campi sottostanti.</p>
                )}
              </div>
              <PersonFormGrid
                mode="createTutor"
                form={{ ...createModal.form, codiceSocio: selectedYouthCodes.join(", ") }}
                errors={activeCreateErrors}
                onChange={updateCreateField}
              />
            </fieldset>
            <div className="actions">
              <button className="btn okBtn" type="submit" disabled={anyBusy || selectedYouthCodes.length === 0}>
                {anyBusy ? "Salvataggio…" : "Salva Tutore"}
              </button>
              <button className="btn secondary" type="button" disabled={anyBusy} onClick={() => setCreateModal(null)}>
                Annulla
              </button>
            </div>
          </form>
        </div></div>
      )}
    </>
  );
}
