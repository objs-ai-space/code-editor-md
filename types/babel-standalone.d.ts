declare module "@babel/standalone" {
  export interface TransformOptions {
    presets?: string[];
    plugins?: string[];
    filename?: string;
    sourceType?: "module" | "script" | "unambiguous";
    sourceMaps?: boolean | "inline" | "both";
  }

  export interface TransformResult {
    code: string | null;
    map: object | null;
    ast: object | null;
  }

  export function transform(code: string, options?: TransformOptions): TransformResult;
  export function transformFromAst(ast: object, code?: string, options?: TransformOptions): TransformResult;
  export function registerPlugin(name: string, plugin: any): void;
  export function registerPreset(name: string, preset: any): void;
  export function availablePlugins: Record<string, any>;
  export function availablePresets: Record<string, any>;
}

