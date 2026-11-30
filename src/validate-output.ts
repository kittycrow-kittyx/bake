import path from "node:path";
import ts from "typescript";

interface LoweredSource {
  readonly original: string;
  readonly text: string;
}

/** Check printed sources in their original module graph without writing partial output. */
export function validateLoweredSource(original: ts.Program, sources: readonly LoweredSource[]): readonly ts.Diagnostic[] {
  const options = original.getCompilerOptions();
  const host = ts.createCompilerHost(options);
  const canonical = (file: string): string => host.getCanonicalFileName(path.resolve(file));
  const lowered = new Map(sources.map(source => [canonical(source.original), source.text]));
  const originalRead = host.readFile.bind(host);
  // TypeScript's CompilerHost.getSourceFile delegates to readFile. Its readFile
  // contract requires undefined for missing files (including resolution probes).
  // The external callback signature itself must retain the missing-file sentinel.
  //@cg-expect-error
  host.readFile = (file: string): ReturnType<ts.CompilerHost["readFile"]> => {
    const text = lowered.get(canonical(file)) ?? null;
    if (text !== null) return text;
    // Preserve the external CompilerHost missing-file sentinel; an empty string
    // would incorrectly turn a missing source or package into a present file.
    //@cg-expect-error
    return originalRead(file);
  };
  // Reusing original file identities keeps module resolution and project-relative
  // declarations intact, while every transformed module is reparsed from its text.
  const generated = ts.createProgram({ rootNames: original.getRootFileNames(), options, host });
  return ts.getPreEmitDiagnostics(generated);
}
