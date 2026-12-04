export interface SheetRow {
  rowNumber: number; // numero riga nel foglio (1-based, intestazione = 1)
  codiceSocio: string;
  cognome: string;
  nome: string;
  tipo: string;
  adultoGiovane: string;
  codiceFiscale?: string;
  dataNascita: string | null; // ISO
  luogoNascita: string;
  cellulare?: string;
  email: string;
  dataDeliberaAmmissione?: string | null; // ISO
  presente: boolean;
  votante?: boolean; // colonna "Votante" (P)
  id: string;
  ip?: string;
  timestamp: string;
}

export interface RowUpdate {
  codiceSocio: string;
  cognome: string;
  nome: string;
  adultoGiovane: string;
  codiceFiscale: string;
  dataNascita: string; // GG/MM/AAAA
  luogoNascita: string;
  cellulare: string;
  email: string;
  dataDeliberaAmmissione: string; // GG/MM/AAAA o ""
  votante: boolean;
}

export interface NewRow extends RowUpdate {
  tipo: "Socio" | "Tutore";
}

export interface RowUpdateItem {
  rowNumber: number;
  data: RowUpdate;
}

export const DEFAULT_ASSEMBLY_NAME = "Registrazione Assemblea dei Soci";
export const DEFAULT_ASSEMBLY_DATE = "27/11/2026";

export interface AssemblyInfo {
  assemblyName: string;
  assemblyDate: string; // GG/MM/AAAA
}

export interface AppConfig extends AssemblyInfo {
  registrationsClosed: boolean;
}

export interface Registration {
  rowNumbers: number[];
  id: string;
  ip: string;
  timestamp: string;
}

export interface SheetStore {
  getRows(): Promise<SheetRow[]>;
  writeRegistration(r: Registration): Promise<void>;
  clearRegistration(rowNumbers: number[]): Promise<void>;
  updateRow(rowNumber: number, data: RowUpdate): Promise<void>;
  updateRows(updates: RowUpdateItem[]): Promise<void>;
  deleteRow(rowNumber: number): Promise<void>;
  appendRows(rows: NewRow[]): Promise<void>;
  getAppConfig(): Promise<AppConfig>;
  getRegistrationsClosed(): Promise<boolean>;
  setRegistrationsClosed(closed: boolean): Promise<void>;
  setAssemblyInfo(info: AssemblyInfo): Promise<void>;
}

export type ConsistencyIssueCode =
  | "MISSING_SOCIO_CODE"
  | "MINOR_WITHOUT_TUTOR"
  | "TUTOR_VOTING"
  | "TUTOR_NO_MINOR_SOCIO"
  | "TUTOR_LINKED_TO_MAJOR"
  | "TUTOR_LINKED_TO_ADULT";

export const CONSISTENCY_LABELS: Record<ConsistencyIssueCode, string> = {
  MISSING_SOCIO_CODE: "Privo di Codice Socio",
  MINOR_WITHOUT_TUTOR: "Socio minorenne privo di tutori",
  TUTOR_VOTING: "Tutore con diritto di voto",
  TUTOR_NO_MINOR_SOCIO: "Tutore senza socio minorenne",
  TUTOR_LINKED_TO_MAJOR: "Tutore associato a socio maggiorenne",
  TUTOR_LINKED_TO_ADULT: "Tutore associato a socio Adulto",
};

export interface ConsistencyIssue {
  code: ConsistencyIssueCode;
  label: string;
  message: string;
}

export interface ConsistencyRow {
  rowNumber: number;
  fingerprint: string;
  codiceSocio: string;
  nome: string;
  cognome: string;
  dataNascita: string; // GG/MM/AAAA
  luogoNascita: string;
  tipo: string;
  adultoGiovane: string;
  votante: boolean;
  issues: ConsistencyIssue[];
}

export interface ConsistencyAnalysis {
  rows: ConsistencyRow[];
  totalChecked: number;
  assemblyDate: string; // GG/MM/AAAA
  countsByCode: Record<ConsistencyIssueCode, number>;
}

export interface ConsistencyReport extends ConsistencyAnalysis {
  aggiornato: string;
  registrationsClosed: boolean;
}
