declare module 'sql.js' {
  export type SqlValue = number | string | Uint8Array | null;

  export interface QueryExecResult {
    columns: string[];
    values: SqlValue[][];
  }

  export interface SqlJsStatement {
    getColumnNames(): string[];
    step(): boolean;
    get(): SqlValue[];
    free(): boolean;
  }

  export interface SqlJsDatabase {
    run(sql: string): SqlJsDatabase;
    exec(sql: string): QueryExecResult[];
    prepare(sql: string): SqlJsStatement;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => SqlJsDatabase;
  }

  export interface SqlJsConfig {
    locateFile?: (filename: string, prefix?: string) => string;
  }

  export default function initSqlJs(config?: SqlJsConfig): Promise<SqlJsStatic>;
}
