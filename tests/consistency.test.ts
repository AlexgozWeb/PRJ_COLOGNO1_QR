import { describe, expect, it } from "vitest";
import { analyzeConsistency, checkConsistency } from "../lib/consistency";
import { fakeRows, MockSheetStore } from "../lib/mock";
import type { SheetRow } from "../lib/types";

function makeRow(overrides: Partial<SheetRow> & { rowNumber: number }): SheetRow {
  return {
    codiceSocio: "100",
    cognome: "VERDI",
    nome: "MARCO",
    tipo: "Socio",
    adultoGiovane: "Adulto",
    codiceFiscale: "",
    dataNascita: "1985-05-10",
    luogoNascita: "MILANO",
    cellulare: "",
    email: "",
    dataDeliberaAmmissione: null,
    presente: false,
    votante: false,
    id: "",
    timestamp: "",
    ...overrides,
  };
}

describe("check coerenza associati", () => {
  it("non segnala anomalie su un elenco completamente coerente", () => {
    const rows: SheetRow[] = [
      makeRow({
        rowNumber: 2,
        codiceSocio: "10",
        cognome: "BIANCHI",
        nome: "GIULIA",
        tipo: "Socio",
        adultoGiovane: "Adulto",
        dataNascita: "1990-01-15",
        votante: true,
      }),
      makeRow({
        rowNumber: 3,
        codiceSocio: "20",
        cognome: "NERI",
        nome: "LUCA",
        tipo: "Socio",
        adultoGiovane: "Giovane",
        dataNascita: "2014-03-10",
        votante: false,
      }),
      makeRow({
        rowNumber: 4,
        codiceSocio: "20",
        cognome: "NERI",
        nome: "ELENA",
        tipo: "Tutore",
        adultoGiovane: "",
        dataNascita: "1982-07-20",
        votante: false,
      }),
    ];

    const res = analyzeConsistency(rows, "27/11/2026");
    expect(res.rows).toEqual([]);
    expect(res.totalChecked).toBe(3);
    expect(res.assemblyDate).toBe("27/11/2026");
    expect(res.countsByCode).toEqual({
      MISSING_SOCIO_CODE: 0,
      MINOR_WITHOUT_TUTOR: 0,
      TUTOR_VOTING: 0,
      TUTOR_NO_MINOR_SOCIO: 0,
      TUTOR_LINKED_TO_MAJOR: 0,
      TUTOR_LINKED_TO_ADULT: 0,
    });
  });

  it("rileva tutte le 6 casistiche, raggruppa i commenti per riga e calcola i 18 anni alla Data Assemblea", () => {
    const rows: SheetRow[] = [
      // 1) Socio senza Codice Socio e minorenne al 27/11/2026 -> 2 anomalie sulla stessa riga
      makeRow({
        rowNumber: 2,
        codiceSocio: "",
        cognome: "ALFA",
        nome: "TEA",
        tipo: "Socio",
        adultoGiovane: "Giovane",
        dataNascita: "2012-04-10",
      }),
      // 2) Socio che compie 18 anni il 28/11/2026 (ancora minorenne al 27/11/2026) senza tutori
      makeRow({
        rowNumber: 3,
        codiceSocio: "30",
        cognome: "BETA",
        nome: "DARIO",
        tipo: "Socio",
        adultoGiovane: "Giovane",
        dataNascita: "2008-11-28",
      }),
      // 3) Socio che compie esattamente 18 anni il 27/11/2026 (maggiorenne al 27/11/2026) con tutore collegato e qualifica Giovane
      makeRow({
        rowNumber: 4,
        codiceSocio: "40",
        cognome: "GAMMA",
        nome: "NOEMI",
        tipo: "Socio",
        adultoGiovane: "Giovane",
        dataNascita: "2008-11-27",
      }),
      makeRow({
        rowNumber: 5,
        codiceSocio: "40",
        cognome: "GAMMA",
        nome: "PAOLO",
        tipo: "Tutore",
        adultoGiovane: "",
        dataNascita: "1976-02-14",
        votante: false,
      }),
      // 4) Tutore privo di Codice Socio e con Votante=true -> 3 anomalie raggruppate
      makeRow({
        rowNumber: 6,
        codiceSocio: "",
        cognome: "DELTA",
        nome: "CARLO",
        tipo: "Tutore",
        adultoGiovane: "",
        dataNascita: "1975-09-01",
        votante: true,
      }),
      // 5) Tutore orfano (codice 999 inesistente tra i Soci)
      makeRow({
        rowNumber: 7,
        codiceSocio: "999",
        cognome: "EPSILON",
        nome: "MARTA",
        tipo: "Tutore",
        adultoGiovane: "",
        dataNascita: "1980-08-12",
      }),
      // 6) Tutore associato a un Socio Adulto maggiorenne + voto = true -> 4 anomalie raggruppate
      makeRow({
        rowNumber: 8,
        codiceSocio: "50",
        cognome: "ZETA",
        nome: "ANDREA",
        tipo: "Socio",
        adultoGiovane: "Adulto",
        dataNascita: "1988-06-05",
        votante: true,
      }),
      makeRow({
        rowNumber: 9,
        codiceSocio: "50",
        cognome: "ZETA",
        nome: "LAURA",
        tipo: "Tutore",
        adultoGiovane: "",
        dataNascita: "1965-01-19",
        votante: true,
      }),
      // 7) Tutore con lo stesso codice di un minorenne E di un Socio Adulto/Giovane maggiorenne
      //    (ha un minorenne quindi niente TUTOR_NO_MINOR_SOCIO, ma segnala TUTOR_LINKED_TO_MAJOR e TUTOR_LINKED_TO_ADULT)
      makeRow({
        rowNumber: 10,
        codiceSocio: "60",
        cognome: "ETA",
        nome: "SOFIA",
        tipo: "Socio",
        adultoGiovane: "Giovane",
        dataNascita: "2015-05-05",
      }),
      makeRow({
        rowNumber: 11,
        codiceSocio: "60",
        cognome: "ETA",
        nome: "PIETRO",
        tipo: "Socio",
        adultoGiovane: "Adulto",
        dataNascita: "2005-03-11",
        votante: true,
      }),
      makeRow({
        rowNumber: 12,
        codiceSocio: "60",
        cognome: "ETA",
        nome: "ANNA",
        tipo: "Tutore",
        adultoGiovane: "",
        dataNascita: "1977-10-30",
        votante: false,
      }),
    ];

    const res = analyzeConsistency(rows, "27/11/2026");

    expect(res.rows.map((r) => r.rowNumber)).toEqual([2, 3, 5, 6, 7, 9, 12]);

    expect(res.rows.find((r) => r.rowNumber === 2)?.issues.map((i) => i.code)).toEqual([
      "MISSING_SOCIO_CODE",
      "MINOR_WITHOUT_TUTOR",
    ]);
    expect(res.rows.find((r) => r.rowNumber === 3)?.issues.map((i) => i.code)).toEqual(["MINOR_WITHOUT_TUTOR"]);
    expect(res.rows.find((r) => r.rowNumber === 5)?.issues.map((i) => i.code)).toEqual([
      "TUTOR_LINKED_TO_MAJOR",
      "TUTOR_NO_MINOR_SOCIO",
    ]);
    expect(res.rows.find((r) => r.rowNumber === 6)?.issues.map((i) => i.code)).toEqual([
      "MISSING_SOCIO_CODE",
      "TUTOR_VOTING",
      "TUTOR_NO_MINOR_SOCIO",
    ]);
    expect(res.rows.find((r) => r.rowNumber === 7)?.issues.map((i) => i.code)).toEqual(["TUTOR_NO_MINOR_SOCIO"]);
    expect(res.rows.find((r) => r.rowNumber === 9)?.issues.map((i) => i.code)).toEqual([
      "TUTOR_VOTING",
      "TUTOR_LINKED_TO_MAJOR",
      "TUTOR_LINKED_TO_ADULT",
      "TUTOR_NO_MINOR_SOCIO",
    ]);
    expect(res.rows.find((r) => r.rowNumber === 12)?.issues.map((i) => i.code)).toEqual([
      "TUTOR_LINKED_TO_MAJOR",
      "TUTOR_LINKED_TO_ADULT",
    ]);

    expect(res.countsByCode).toEqual({
      MISSING_SOCIO_CODE: 2,
      MINOR_WITHOUT_TUTOR: 2,
      TUTOR_VOTING: 2,
      TUTOR_NO_MINOR_SOCIO: 4,
      TUTOR_LINKED_TO_MAJOR: 3,
      TUTOR_LINKED_TO_ADULT: 2,
    });

    // Spostando la data assemblea dopo il 28/11/2026 (es. 05/12/2026), Dario diventa maggiorenne: niente MINOR_WITHOUT_TUTOR
    const shifted = analyzeConsistency(rows, "05/12/2026");
    expect(shifted.rows.some((r) => r.rowNumber === 3)).toBe(false);
  });

  it("checkConsistency usa la Data Assemblea di Config e non espone mai dati personali sensibili", async () => {
    const store = new MockSheetStore(
      [
        ...fakeRows(),
        makeRow({
          rowNumber: 9,
          codiceSocio: "90",
          cognome: "TEST",
          nome: "MINORE",
          tipo: "Socio",
          adultoGiovane: "Giovane",
          codiceFiscale: "TSTMRC10A01F205Z",
          dataNascita: "2008-12-01",
          cellulare: "3339990000",
          email: "privata@example.com",
          dataDeliberaAmmissione: "2024-02-01",
          presente: true,
          id: "SECRETID",
          ip: "203.0.113.55",
          timestamp: "2026-11-27 10:00:00",
        }),
      ],
      false,
      "Assemblea Test",
      "10/12/2026",
    );

    const report = await checkConsistency(store);
    expect(report.assemblyDate).toBe("10/12/2026");
    // In fakeRows() Mario Rossi (Tutore, row 2) ha votante=true -> deve essere segnalato
    expect(report.rows.some((r) => r.rowNumber === 2 && r.issues.some((i) => i.code === "TUTOR_VOTING"))).toBe(true);
    // Row 9 compie 18 anni il 01/12/2026, prima della data assemblea 10/12/2026 -> NON è minorenne
    expect(report.rows.some((r) => r.rowNumber === 9)).toBe(false);

    // Privacy: nessun campo sensibile serializzato
    const raw = JSON.stringify(report);
    expect(raw).not.toContain("RSSMRA75C12F205X");
    expect(raw).not.toContain("3331110001");
    expect(raw).not.toContain("mario.rossi@example.com");
    expect(raw).not.toContain("SECRETID");
    expect(raw).not.toContain("203.0.113");
  });
});
