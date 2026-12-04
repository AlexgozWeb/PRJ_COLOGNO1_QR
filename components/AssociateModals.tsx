"use client";

import { useMemo, useState } from "react";
import DatePickerButton from "./DatePickerButton";

export type LinkedPerson = { nome: string; cognome: string };

export type AssociateDetail = {
  rowNumber: number;
  fingerprint: string;
  codiceSocio: string;
  cognome: string;
  nome: string;
  tipo: string;
  adultoGiovane: string;
  codiceFiscale: string;
  dataNascita: string;
  luogoNascita: string;
  cellulare: string;
  email: string;
  dataDeliberaAmmissione: string;
  votante: boolean;
  presente: boolean;
  linkedTutors: LinkedPerson[];
  linkedKids: LinkedPerson[];
};

export type PersonFormFields = {
  codiceSocio: string;
  cognome: string;
  nome: string;
  tipo: string;
  adultoGiovane: string;
  codiceFiscale: string;
  dataNascita: string;
  luogoNascita: string;
  cellulare: string;
  email: string;
  dataDeliberaAmmissione: string;
  votante: boolean;
};

export type EditFormState = PersonFormFields & {
  rowNumber: number;
  fingerprint: string;
  initialCodiceSocio: string;
};

export type EditConfirmInfo = {
  oldCodiceSocio: string;
  newCodiceSocio: string;
  affectedTutors: { rowNumber: number; cognome: string; nome: string; dataNascita: string; luogoNascita: string }[];
  affectedSamePersonRows: { rowNumber: number; codiceSocio: string; tipo: string }[];
  propagatedFields: string[];
};

export type FormMode = "edit" | "createSocio" | "createTutor";

export type RowCrudModal =
  | { m: "view"; detail: AssociateDetail }
  | { m: "edit"; form: EditFormState; confirm?: EditConfirmInfo | null }
  | { m: "delete"; detail: AssociateDetail }
  | { m: "ko"; message: string };

const LETTERS_RE = /^[\p{L}\s'’\-]+$/u;
const HAS_LETTER_RE = /\p{L}/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emptyForm = (tipo: "Socio" | "Tutore"): PersonFormFields => ({
  codiceSocio: "",
  cognome: "",
  nome: "",
  tipo,
  adultoGiovane: "",
  codiceFiscale: "",
  dataNascita: "",
  luogoNascita: "",
  cellulare: "",
  email: "",
  dataDeliberaAmmissione: "",
  votante: false,
});

function validItDate(s: string, noFuture = false): boolean {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return false;
  if (!noFuture) return true;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return dt.getTime() <= todayUtc;
}

function isMinorIt(birthIt: string): boolean {
  const m = birthIt.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  const now = new Date();
  const eighteenth = Date.UTC(y + 18, mo - 1, d);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return todayUtc < eighteenth;
}

export function maskDate(v: string): string {
  const digits = v.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

export function toPickerIso(d: string): string {
  return validItDate(d, false) ? d.split("/").reverse().join("-") : "";
}

export function validateFormClient(
  f: PersonFormFields,
  opts: { requireCodice: boolean; allowOptionalCodice?: boolean; requireAdult: boolean },
): Record<string, string> {
  const errors: Record<string, string> = {};
  const isSocio = f.tipo.trim().toUpperCase() === "SOCIO";
  const codeTrim = f.codiceSocio.trim();
  if (opts.requireCodice && isSocio && !/^\d{1,15}$/.test(codeTrim)) {
    errors.codiceSocio = "Solo cifre numeriche (max 15).";
  } else if (opts.allowOptionalCodice && codeTrim && !/^\d{1,15}$/.test(codeTrim)) {
    errors.codiceSocio = "Solo cifre numeriche (max 15).";
  }

  const cognome = f.cognome.trim().replace(/\s+/g, " ");
  if (!cognome || cognome.length > 100 || !LETTERS_RE.test(cognome) || !HAS_LETTER_RE.test(cognome)) {
    errors.cognome = "Solo lettere (campo obbligatorio).";
  }

  const nome = f.nome.trim().replace(/\s+/g, " ");
  if (!nome || nome.length > 100 || !LETTERS_RE.test(nome) || !HAS_LETTER_RE.test(nome)) {
    errors.nome = "Solo lettere (campo obbligatorio).";
  }

  if (isSocio && f.adultoGiovane !== "Adulto" && f.adultoGiovane !== "Giovane") {
    errors.adultoGiovane = "Seleziona Adulto o Giovane.";
  }

  const dn = f.dataNascita.trim();
  if (!dn) errors.dataNascita = "Data obbligatoria (GG/MM/AAAA).";
  else if (!validItDate(dn, true)) errors.dataNascita = "Data non valida o futura (GG/MM/AAAA).";
  else if (opts.requireAdult && isMinorIt(dn)) errors.dataNascita = "Il tutore deve essere maggiorenne (almeno 18 anni).";

  const luogo = f.luogoNascita.trim();
  if (!luogo || luogo.length > 50) errors.luogoNascita = "Campo obbligatorio (max 50 caratteri).";

  const email = f.email.trim();
  if (email && !EMAIL_RE.test(email)) errors.email = "Email non valida.";

  const delib = f.dataDeliberaAmmissione.trim();
  if (delib && !validItDate(delib, false)) errors.dataDeliberaAmmissione = "Usa il formato GG/MM/AAAA.";

  return errors;
}

export function buildPayload(f: PersonFormFields, uppercaseAll: boolean) {
  const norm = (s: string) => (uppercaseAll ? s.trim().toUpperCase() : s.trim());
  return {
    codiceSocio: f.codiceSocio.trim(),
    cognome: f.cognome.trim().replace(/\s+/g, " ").toUpperCase(),
    nome: f.nome.trim().replace(/\s+/g, " ").toUpperCase(),
    adultoGiovane: f.adultoGiovane,
    codiceFiscale: f.codiceFiscale.trim().toUpperCase(),
    dataNascita: f.dataNascita.trim(),
    luogoNascita: norm(f.luogoNascita),
    cellulare: norm(f.cellulare),
    email: norm(f.email),
    dataDeliberaAmmissione: f.dataDeliberaAmmissione.trim(),
    votante: f.votante,
  };
}

export async function adminPost(code: string, path: string, body: Record<string, unknown>) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, accessCode: code }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** Hook condiviso per azioni Visualizza / Modifica / Elimina su una singola riga associato. */
export function useAssociateRowCrud({
  code,
  externalBlocked = false,
  onChanged,
}: {
  code: string;
  externalBlocked?: boolean;
  onChanged: () => Promise<void>;
}) {
  const [modal, setModal] = useState<RowCrudModal | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitErr, setSubmitErr] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  function resetFeedback() {
    setFieldErrors({});
    setSubmitErr("");
    setTouched(false);
  }

  async function openAction(r: { rowNumber: number; fingerprint: string }, action: "view" | "edit" | "delete") {
    if (busy || modal !== null || externalBlocked) return;
    setBusy(true);
    try {
      const res = await adminPost(code, "/api/associates/detail", {
        rowNumber: r.rowNumber,
        fingerprint: r.fingerprint,
      });
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) await onChanged();
        setModal({ m: "ko", message: res.data.error || "Operazione non riuscita." });
        return;
      }
      const d = res.data.detail as AssociateDetail;
      if (action === "view") {
        setModal({ m: "view", detail: d });
      } else if (action === "delete") {
        setModal({ m: "delete", detail: d });
      } else {
        resetFeedback();
        setModal({
          m: "edit",
          form: {
            rowNumber: d.rowNumber,
            fingerprint: d.fingerprint,
            initialCodiceSocio: d.codiceSocio,
            codiceSocio: d.codiceSocio,
            cognome: d.cognome,
            nome: d.nome,
            tipo: d.tipo,
            adultoGiovane: d.adultoGiovane,
            codiceFiscale: d.codiceFiscale,
            dataNascita: d.dataNascita,
            luogoNascita: d.luogoNascita,
            cellulare: d.cellulare,
            email: d.email,
            dataDeliberaAmmissione: d.dataDeliberaAmmissione,
            votante: d.votante,
          },
        });
      }
    } catch (e) {
      setModal({ m: "ko", message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit(confirmCascade: boolean) {
    if (modal?.m !== "edit" || busy || externalBlocked) return;
    const f = modal.form;
    setTouched(true);
    setSubmitErr("");
    const allowOptionalCodice = f.tipo.trim().toUpperCase() !== "SOCIO" && !f.initialCodiceSocio.trim();
    const localErrors = validateFormClient(f, {
      requireCodice: true,
      allowOptionalCodice,
      requireAdult: false,
    });
    setFieldErrors(localErrors);
    if (Object.keys(localErrors).length > 0) return;

    setBusy(true);
    try {
      const res = await adminPost(code, "/api/associates/update", {
        rowNumber: f.rowNumber,
        fingerprint: f.fingerprint,
        data: buildPayload(f, false),
        confirmCascade,
      });
      if (!res.ok) {
        if (res.status === 400 && res.data.errors) {
          setFieldErrors(res.data.errors);
          setModal((m) => (m?.m === "edit" ? { ...m, confirm: null } : m));
          return;
        }
        if (res.status === 409 && res.data.status === "duplicate") {
          setSubmitErr(res.data.error || "Codice Socio già esistente.");
          setModal((m) => (m?.m === "edit" ? { ...m, confirm: null } : m));
          return;
        }
        if (res.status === 409 || res.status === 404) await onChanged();
        setModal({ m: "ko", message: res.data.error || "Errore durante il salvataggio." });
        return;
      }
      if (res.data.status === "confirm") {
        setModal((m) => (m?.m === "edit" ? { ...m, confirm: res.data as EditConfirmInfo } : m));
        return;
      }
      setModal(null);
      await onChanged();
    } catch (err2) {
      setModal({ m: "ko", message: (err2 as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function onConfirmDelete(detail: AssociateDetail) {
    if (busy || externalBlocked) return;
    setBusy(true);
    try {
      const res = await adminPost(code, "/api/associates/delete", {
        rowNumber: detail.rowNumber,
        fingerprint: detail.fingerprint,
      });
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) await onChanged();
        setModal({ m: "ko", message: res.data.error || "Errore durante l'eliminazione." });
        return;
      }
      setModal(null);
      await onChanged();
    } catch (e) {
      setModal({ m: "ko", message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function updateEditField<K extends keyof PersonFormFields>(key: K, val: PersonFormFields[K]) {
    setModal((m) => (m?.m === "edit" ? { ...m, form: { ...m.form, [key]: val } } : m));
    setSubmitErr("");
    setFieldErrors((prev) => {
      if (!prev[key as string]) return prev;
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  }

  const activeEditErrors = useMemo(() => {
    if (modal?.m !== "edit" || !touched) return fieldErrors;
    const allowOptionalCodice = modal.form.tipo.trim().toUpperCase() !== "SOCIO" && !modal.form.initialCodiceSocio.trim();
    const local = validateFormClient(modal.form, {
      requireCodice: true,
      allowOptionalCodice,
      requireAdult: false,
    });
    return { ...local, ...fieldErrors };
  }, [modal, touched, fieldErrors]);

  return {
    modal,
    busy,
    submitErr,
    activeEditErrors,
    openAction,
    submitEdit,
    onConfirmDelete,
    updateEditField,
    clearConfirm: () => setModal((m) => (m?.m === "edit" ? { ...m, confirm: null } : m)),
    closeModal: () => setModal(null),
    showError: (message: string) => setModal({ m: "ko", message }),
  };
}

export function AssociateRowModals({
  crud,
  busy: busyOverride,
}: {
  crud: ReturnType<typeof useAssociateRowCrud>;
  busy?: boolean;
}) {
  const { modal } = crud;
  const isBusy = busyOverride ?? crud.busy;
  if (!modal) return null;

  if (modal.m === "view") {
    return (
      <div className="overlay"><div className="card summaryCard">
        <h2>Dettaglio Associato</h2>
        <dl>
          <dt>Codice Socio</dt><dd>{modal.detail.codiceSocio || "—"}</dd>
          <dt>Cognome</dt><dd>{modal.detail.cognome || "—"}</dd>
          <dt>Nome</dt><dd>{modal.detail.nome || "—"}</dd>
          <dt>Tipo</dt><dd>{modal.detail.tipo || "—"}</dd>
          <dt>Adulto-Giovane</dt><dd>{modal.detail.adultoGiovane || "—"}</dd>
          <dt>Codice Fiscale</dt><dd>{modal.detail.codiceFiscale || "—"}</dd>
          <dt>Data Nascita</dt><dd>{modal.detail.dataNascita || "—"}</dd>
          <dt>Comune Nascita</dt><dd>{modal.detail.luogoNascita || "—"}</dd>
          <dt>Cellulare</dt><dd>{modal.detail.cellulare || "—"}</dd>
          <dt>Email</dt><dd>{modal.detail.email || "—"}</dd>
          <dt>Data Delibera Ammissione</dt><dd>{modal.detail.dataDeliberaAmmissione || "—"}</dd>
          <dt>Votante</dt><dd>{modal.detail.votante ? "Sì" : "No"}</dd>
        </dl>
        <div className="actions">
          <button className="btn" onClick={crud.closeModal}>Chiudi</button>
        </div>
      </div></div>
    );
  }

  if (modal.m === "edit") {
    if (modal.confirm) {
      return (
        <div className="overlay"><div className="card summaryCard">
          <h2>Conferma aggiornamento collegato</h2>
          {modal.confirm.affectedTutors.length > 0 && (
            <div className="kids warnBox">
              <strong>ATTENZIONE:</strong> cambiando il Codice Socio da{" "}
              <strong>{modal.confirm.oldCodiceSocio}</strong> a <strong>{modal.confirm.newCodiceSocio}</strong>, verrà
              modificato anche il Codice Socio dei seguenti tutori:
              <ul>
                {modal.confirm.affectedTutors.map((t) => (
                  <li key={t.rowNumber}>
                    {t.cognome} {t.nome} — {t.dataNascita} — {t.luogoNascita}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {modal.confirm.affectedSamePersonRows.length > 0 && (
            <div className="kids warnBox">
              <strong>ATTENZIONE:</strong> questo nominativo compare{" "}
              {modal.confirm.affectedSamePersonRows.length === 1 ? (
                <>su <strong>un&apos;altra riga</strong></>
              ) : (
                <>su altre <strong>{modal.confirm.affectedSamePersonRows.length}</strong> righe</>
              )}{" "}
              in elenco. Le modifiche ai campi (<strong>{modal.confirm.propagatedFields.join(", ")}</strong>) verranno
              applicate automaticamente anche a:
              <ul>
                {modal.confirm.affectedSamePersonRows.map((r) => (
                  <li key={r.rowNumber}>
                    Codice Socio {r.codiceSocio || "—"} — {r.tipo}
                  </li>
                ))}
              </ul>
              <p className="note">Tipo, Adulto-Giovane, Votante e Codice Socio di queste righe restano invariati.</p>
            </div>
          )}
          <div className="actions">
            <button className="btn" type="button" disabled={isBusy} onClick={() => crud.submitEdit(true)}>
              {isBusy ? "Salvataggio…" : "Conferma e salva"}
            </button>
            <button className="btn secondary" type="button" disabled={isBusy} onClick={crud.clearConfirm}>
              Torna alla modifica
            </button>
          </div>
        </div></div>
      );
    }
    return (
      <div className="overlay"><div className="card summaryCard editCard">
        <h2>Modifica Associato</h2>
        {crud.submitErr && <p className="formAlert">{crud.submitErr}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            crud.submitEdit(false);
          }}
          noValidate
        >
          <PersonFormGrid
            mode="edit"
            form={modal.form}
            initialCodiceSocio={modal.form.initialCodiceSocio}
            errors={crud.activeEditErrors}
            onChange={crud.updateEditField}
          />
          <div className="actions">
            <button className="btn" type="submit" disabled={isBusy}>
              {isBusy ? "Salvataggio…" : "Salva modifiche"}
            </button>
            <button className="btn secondary" type="button" disabled={isBusy} onClick={crud.closeModal}>
              Annulla
            </button>
          </div>
        </form>
      </div></div>
    );
  }

  if (modal.m === "delete") {
    return (
      <div className="overlay"><div className="card summaryCard">
        <h2>Conferma eliminazione</h2>
        <dl>
          <dt>Codice Socio</dt><dd>{modal.detail.codiceSocio || "—"}</dd>
          <dt>Nome</dt><dd>{modal.detail.nome || "—"}</dd>
          <dt>Cognome</dt><dd>{modal.detail.cognome || "—"}</dd>
          <dt>Data di nascita</dt><dd>{modal.detail.dataNascita || "—"}</dd>
          <dt>Comune di nascita</dt><dd>{modal.detail.luogoNascita || "—"}</dd>
          <dt>Titolo</dt><dd>{modal.detail.tipo || "—"}</dd>
          <dt>Votante</dt><dd>{modal.detail.votante ? "Sì" : "No"}</dd>
        </dl>
        {modal.detail.linkedTutors.length > 0 && (
          <div className="kids warnBox">
            <strong>ATTENZIONE:</strong> risultano associati i seguenti tutori per questo codice socio:{" "}
            {modal.detail.linkedTutors.map((t) => `${t.nome} ${t.cognome}`).join(", ")}. Le loro righe resteranno in elenco.
          </div>
        )}
        {modal.detail.linkedKids.length > 0 && (
          <div className="kids warnBox">
            <strong>ATTENZIONE:</strong> questo tutore è associato ai seguenti soci:{" "}
            {modal.detail.linkedKids.map((k) => `${k.nome} ${k.cognome}`).join(", ")}.
          </div>
        )}
        {modal.detail.presente && (
          <div className="kids warnBox">
            <strong>ATTENZIONE:</strong> questa persona risulta attualmente registrata come PRESENTE.
          </div>
        )}
        <div className="actions">
          <button className="btn danger" disabled={isBusy} onClick={() => crud.onConfirmDelete(modal.detail)}>
            {isBusy ? "Eliminazione…" : "Elimina"}
          </button>
          <button className="btn secondary" disabled={isBusy} onClick={crud.closeModal}>Annulla</button>
        </div>
      </div></div>
    );
  }

  return (
    <div className="overlay"><div className="card center">
      <div className="badge ko">✕</div>
      <h2>Operazione non riuscita</h2>
      <p className="msg-err">{modal.message}</p>
      <div className="actions"><button className="btn" onClick={crud.closeModal}>Chiudi</button></div>
    </div></div>
  );
}

export function PersonFormGrid({
  mode,
  form,
  errors,
  onChange,
  initialCodiceSocio,
}: {
  mode: FormMode;
  form: PersonFormFields;
  errors: Record<string, string>;
  onChange: <K extends keyof PersonFormFields>(key: K, val: PersonFormFields[K]) => void;
  initialCodiceSocio?: string;
}) {
  const isTutorCreate = mode === "createTutor";
  const uppercaseAll = mode !== "edit";
  const isSocio = form.tipo.trim().toUpperCase() === "SOCIO";
  const canAssignMissingTutorCode = mode === "edit" && !isSocio && !(initialCodiceSocio ?? "").trim();
  const lockCodice = isTutorCreate || (mode === "edit" && !isSocio && !canAssignMissingTutorCode);
  const codiceRequired = (mode === "createSocio" || (mode === "edit" && isSocio)) && !lockCodice;

  return (
    <div className="editGrid">
      <label className="field">
        <span>Codice Socio{codiceRequired ? " *" : ""}</span>
        {lockCodice ? (
          <input value={form.codiceSocio} placeholder={isTutorCreate ? "Seleziona ragazzo sopra" : "—"} disabled readOnly />
        ) : (
          <input
            className={errors.codiceSocio ? "bad" : ""}
            inputMode="numeric"
            maxLength={15}
            placeholder={canAssignMissingTutorCode ? "Opzionale — solo cifre" : undefined}
            value={form.codiceSocio}
            onChange={(e) => onChange("codiceSocio", e.target.value.replace(/\D/g, "").slice(0, 15))}
          />
        )}
        {errors.codiceSocio && <small>{errors.codiceSocio}</small>}
      </label>
      <label className="field">
        <span>Tipo</span>
        <input value={form.tipo} disabled readOnly />
      </label>
      <label className="field">
        <span>Cognome *</span>
        <input
          className={errors.cognome ? "bad" : ""}
          style={{ textTransform: "uppercase" }}
          maxLength={100}
          value={form.cognome}
          onChange={(e) => onChange("cognome", e.target.value)}
        />
        {errors.cognome && <small>{errors.cognome}</small>}
      </label>
      <label className="field">
        <span>Nome *</span>
        <input
          className={errors.nome ? "bad" : ""}
          style={{ textTransform: "uppercase" }}
          maxLength={100}
          value={form.nome}
          onChange={(e) => onChange("nome", e.target.value)}
        />
        {errors.nome && <small>{errors.nome}</small>}
      </label>
      {!isTutorCreate && (
        <label className="field">
          <span>Adulto-Giovane{isSocio ? " *" : ""}</span>
          {isSocio ? (
            <>
              <select
                className={errors.adultoGiovane ? "bad" : ""}
                value={form.adultoGiovane}
                onChange={(e) => onChange("adultoGiovane", e.target.value)}
              >
                {mode === "createSocio" && <option value="">Seleziona…</option>}
                <option value="Adulto">Adulto</option>
                <option value="Giovane">Giovane</option>
              </select>
              {errors.adultoGiovane && <small>{errors.adultoGiovane}</small>}
            </>
          ) : (
            <input value={form.adultoGiovane} placeholder="—" disabled readOnly />
          )}
        </label>
      )}
      <label className="field">
        <span>Votante{isTutorCreate ? "" : " *"}</span>
        <select
          disabled={isTutorCreate}
          value={isTutorCreate ? "false" : form.votante ? "true" : "false"}
          onChange={(e) => onChange("votante", e.target.value === "true")}
        >
          {!isTutorCreate && <option value="true">Sì</option>}
          <option value="false">No</option>
        </select>
      </label>
      <label className="field">
        <span>Data Nascita (GG/MM/AAAA) *</span>
        <div className="dateRow">
          <input
            className={errors.dataNascita ? "bad" : ""}
            inputMode="numeric"
            placeholder="GG/MM/AAAA"
            value={form.dataNascita}
            onChange={(e) => onChange("dataNascita", maskDate(e.target.value))}
          />
          <DatePickerButton
            ariaLabel="Selettore data nascita"
            value={toPickerIso(form.dataNascita)}
            max={new Date().toISOString().slice(0, 10)}
            onPick={(d) => onChange("dataNascita", d)}
          />
        </div>
        {errors.dataNascita && <small>{errors.dataNascita}</small>}
      </label>
      <label className="field">
        <span>Comune Nascita *</span>
        <input
          className={errors.luogoNascita ? "bad" : ""}
          style={uppercaseAll ? { textTransform: "uppercase" } : undefined}
          maxLength={50}
          value={form.luogoNascita}
          onChange={(e) => onChange("luogoNascita", e.target.value)}
        />
        {errors.luogoNascita && <small>{errors.luogoNascita}</small>}
      </label>
      <label className="field">
        <span>Codice Fiscale</span>
        <input
          className={errors.codiceFiscale ? "bad" : ""}
          style={{ textTransform: "uppercase" }}
          maxLength={32}
          value={form.codiceFiscale}
          onChange={(e) => onChange("codiceFiscale", e.target.value)}
        />
        {errors.codiceFiscale && <small>{errors.codiceFiscale}</small>}
      </label>
      <label className="field">
        <span>Cellulare</span>
        <input
          className={errors.cellulare ? "bad" : ""}
          style={uppercaseAll ? { textTransform: "uppercase" } : undefined}
          type="tel"
          inputMode="tel"
          maxLength={30}
          value={form.cellulare}
          onChange={(e) => onChange("cellulare", e.target.value)}
        />
        {errors.cellulare && <small>{errors.cellulare}</small>}
      </label>
      <label className="field">
        <span>Email</span>
        <input
          className={errors.email ? "bad" : ""}
          style={uppercaseAll ? { textTransform: "uppercase" } : undefined}
          type="email"
          maxLength={120}
          value={form.email}
          onChange={(e) => onChange("email", e.target.value)}
        />
        {errors.email && <small>{errors.email}</small>}
      </label>
      <label className="field">
        <span>Data Delibera Ammissione</span>
        <div className="dateRow">
          <input
            className={errors.dataDeliberaAmmissione ? "bad" : ""}
            inputMode="numeric"
            placeholder="GG/MM/AAAA"
            value={form.dataDeliberaAmmissione}
            onChange={(e) => onChange("dataDeliberaAmmissione", maskDate(e.target.value))}
          />
          <DatePickerButton
            ariaLabel="Selettore data delibera"
            value={toPickerIso(form.dataDeliberaAmmissione)}
            onPick={(d) => onChange("dataDeliberaAmmissione", d)}
          />
        </div>
        {errors.dataDeliberaAmmissione && <small>{errors.dataDeliberaAmmissione}</small>}
      </label>
    </div>
  );
}

export function ViewIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="16" y2="17" />
      <line x1="8" y1="9" x2="10" y2="9" />
    </svg>
  );
}

export function EditIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}
