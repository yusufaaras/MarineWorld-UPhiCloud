declare module '*/server.mjs' {
  import type http from 'node:http';
  export function createApplication(options?: {
    dataDir?: string;
    origin?: string;
    bootstrapToken?: string;
  }): Promise<{
    server: http.Server;
    handleApi: (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void>;
    store: unknown;
    origin: string;
    bootstrapFile: string;
    close: () => Promise<void>;
  }>;
}
