declare module "node:sqlite" {
  export type SQLInputValue = null | number | bigint | string | Uint8Array;

  export interface StatementColumnMetadata {
    column: string | null;
    database: string | null;
    name: string;
    table: string | null;
    type: string | null;
  }

  export interface StatementSync {
    all(...params: SQLInputValue[]): Array<Record<string, unknown> | unknown[]>;
    get(...params: SQLInputValue[]): Record<string, unknown> | unknown[] | undefined;
    run(...params: SQLInputValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    columns(): StatementColumnMetadata[];
    setReturnArrays(enabled: boolean): void;
  }

  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
