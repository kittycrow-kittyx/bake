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
  const originalGet = host.getSourceFile.bind(host);
  host.readFile = file => lowered.get(canonical(file)) ?? originalRead(file);
  host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => {
    const text = lowered.get(canonical(file)) ?? null;
    if (text === null) return originalGet(file, languageVersion, onError, shouldCreateNewSourceFile);
    return ts.createSourceFile(file, text, languageVersion, true);
  };
  // Reusing original file identities keeps module resolution and project-relative
  // declarations intact, while every transformed module is reparsed from its text.
  const generated = ts.createProgram({ rootNames: original.getRootFileNames(), options, host });
  return ts.getPreEmitDiagnostics(generated);
}
