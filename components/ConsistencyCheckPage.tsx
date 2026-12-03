"use client";

import { APP_VERSION } from "../lib/version";

export default function ConsistencyCheckPage({ onBack }: { onBack: () => void }) {
  return (
    <main className="report">
      <span className="versionBadge" title="Versione app">{APP_VERSION}</span>
      <h1>Check Coerenza</h1>
      <div className="reportBar">
        <p className="sub">Verifica integrità e coerenza elenco associati</p>
        <button type="button" className="btn btnSmall" onClick={onBack}>
          Torna a Gestisci Associati
        </button>
      </div>
      <section className="wipCard" aria-label="Funzionalità in lavorazione">
        <span className="statusPill wip">WIP · Work in Progress</span>
        <h2>Sezione in lavorazione</h2>
        <p className="wipText">
          La funzionalità di Check Coerenza dell&apos;elenco associati è attualmente in fase di sviluppo.
        </p>
        <button type="button" className="btn btnSmall" onClick={onBack}>
          Torna a Gestisci Associati
        </button>
      </section>
    </main>
  );
}
