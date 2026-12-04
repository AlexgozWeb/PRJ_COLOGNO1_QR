import { normalizeNumericCode, rowFingerprint } from "./associates";
import { romeTimestamp } from "./id";
import { isoToItalian, normalizeText, toIsoDate } from "./normalize";
import { isMinor } from "./service";
import {
  CONSISTENCY_LABELS,
  type ConsistencyAnalysis,
  type ConsistencyIssue,
  type ConsistencyIssueCode,
  type ConsistencyReport,
  type ConsistencyRow,
  DEFAULT_ASSEMBLY_DATE,
  type SheetRow,
  type SheetStore,
} from "./types";

export {
  CONSISTENCY_LABELS,
  type ConsistencyAnalysis,
  type ConsistencyIssue,
  type ConsistencyIssueCode,
  type ConsistencyReport,
  type ConsistencyRow,
};

function fmtDate(iso: string | null | undefined): string {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function emptyCounts(): Record<ConsistencyIssueCode, number> {
  return {
    MISSING_SOCIO_CODE: 0,
    MINOR_WITHOUT_TUTOR: 0,
    TUTOR_VOTING: 0,
    TUTOR_NO_MINOR_SOCIO: 0,
    TUTOR_LINKED_TO_MAJOR: 0,
    TUTOR_LINKED_TO_ADULT: 0,
  };
}

/** Analizza l'elenco righe rispetto alla Data Assemblea, restituendo una riga per ogni record con una o più anomalie. */
export function analyzeConsistency(sheetRows: SheetRow[], assemblyDate = DEFAULT_ASSEMBLY_DATE): ConsistencyAnalysis {
  const refIso = toIsoDate(assemblyDate) ?? toIsoDate(DEFAULT_ASSEMBLY_DATE) ?? romeTimestamp().slice(0, 10);
  const displayAssemblyDate = isoToItalian(refIso);

  const sociByCode = new Map<string, SheetRow[]>();
  const tutorsByCode = new Map<string, SheetRow[]>();

  for (const r of sheetRows) {
    const code = normalizeNumericCode(r.codiceSocio);
    if (!code) continue;
    const tipoNorm = normalizeText(r.tipo);
    if (tipoNorm === "SOCIO") {
      const list = sociByCode.get(code) ?? [];
      list.push(r);
      sociByCode.set(code, list);
    } else if (tipoNorm === "TUTORE") {
      const list = tutorsByCode.get(code) ?? [];
      list.push(r);
      tutorsByCode.set(code, list);
    }
  }

  const countsByCode = emptyCounts();
  const rows: ConsistencyRow[] = [];

  for (const r of sheetRows) {
    const tipoNorm = normalizeText(r.tipo);
    const normCode = normalizeNumericCode(r.codiceSocio);
    const issues: ConsistencyIssue[] = [];
    const pushIssue = (code: ConsistencyIssueCode, message: string) => {
      countsByCode[code] += 1;
      issues.push({ code, label: CONSISTENCY_LABELS[code], message });
    };

    // 1. Soci o tutori privi di codice associativo
    if (!normCode) {
      const subject = tipoNorm === "SOCIO" ? "Socio" : tipoNorm === "TUTORE" ? "Tutore" : "Nominativo";
      pushIssue("MISSING_SOCIO_CODE", `${subject} privo di Codice Socio.`);
    }

    // 2. Soci minorenni (alla data assemblea) privi di tutori associati
    if (tipoNorm === "SOCIO" && isMinor(r.dataNascita, refIso)) {
      const tutors = normCode ? (tutorsByCode.get(normCode) ?? []) : [];
      if (tutors.length === 0) {
        pushIssue("MINOR_WITHOUT_TUTOR", "Socio minorenne (alla data assemblea) privo di tutori associati.");
      }
    }

    if (tipoNorm === "TUTORE") {
      // 3. Tutori aventi diritto di voto
      if (r.votante) {
        pushIssue("TUTOR_VOTING", "Tutore avente diritto di voto (Votante = Sì): solo i Soci possono votare.");
      }

      const linkedSoci = normCode ? (sociByCode.get(normCode) ?? []) : [];

      // 4. Tutori associati a soci maggiorenni (alla data assemblea)
      const majorSoci = linkedSoci.filter((s) => s.dataNascita !== null && !isMinor(s.dataNascita, refIso));
      if (majorSoci.length > 0) {
        const names = majorSoci.map((s) => `${s.cognome} ${s.nome}, nato/a il ${fmtDate(s.dataNascita)}`).join("; ");
        pushIssue("TUTOR_LINKED_TO_MAJOR", `Tutore associato a socio maggiorenne alla data assemblea: ${names}.`);
      }

      // 5. Tutori associati a soci con qualifica Adulto
      const adultSoci = linkedSoci.filter((s) => normalizeText(s.adultoGiovane) === "ADULTO");
      if (adultSoci.length > 0) {
        const names = adultSoci.map((s) => `${s.cognome} ${s.nome}`).join("; ");
        pushIssue("TUTOR_LINKED_TO_ADULT", `Tutore associato a socio con qualifica Adulto: ${names}.`);
      }

      // 6. Tutori non associati ad alcun socio minorenne
      const hasMinorSocio = linkedSoci.some((s) => isMinor(s.dataNascita, refIso));
      if (!hasMinorSocio) {
        if (!normCode) {
          pushIssue("TUTOR_NO_MINOR_SOCIO", "Tutore non associato ad alcun socio minorenne (Codice Socio mancante).");
        } else if (linkedSoci.length === 0) {
          pushIssue(
            "TUTOR_NO_MINOR_SOCIO",
            "Tutore non associato ad alcun socio minorenne (nessun Socio trovato con questo Codice Socio).",
          );
        } else {
          pushIssue("TUTOR_NO_MINOR_SOCIO", "Tutore non associato ad alcun socio minorenne.");
        }
      }
    }

    if (issues.length > 0) {
      rows.push({
        rowNumber: r.rowNumber,
        fingerprint: rowFingerprint(r),
        codiceSocio: r.codiceSocio,
        nome: r.nome,
        cognome: r.cognome,
        dataNascita: fmtDate(r.dataNascita),
        luogoNascita: r.luogoNascita,
        tipo: r.tipo,
        adultoGiovane: r.adultoGiovane,
        votante: !!r.votante,
        issues,
      });
    }
  }

  return {
    rows,
    totalChecked: sheetRows.length,
    assemblyDate: displayAssemblyDate,
    countsByCode,
  };
}

/** Esegue il Check Coerenza leggendo le righe aggiornate e la Data Assemblea configurata (senza esporre CF/contatti/ID/IP). */
export async function checkConsistency(store: SheetStore): Promise<ConsistencyReport> {
  const [sheetRows, cfg] = await Promise.all([store.getRows(), store.getAppConfig()]);
  const analysis = analyzeConsistency(sheetRows, cfg.assemblyDate);
  return {
    ...analysis,
    aggiornato: new Date().toISOString(),
    registrationsClosed: cfg.registrationsClosed,
  };
}
