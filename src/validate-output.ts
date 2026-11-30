import path from "node:path";
import ts from "typescript";
import { required } from "./checked";

interface LoweredSource {
  readonly path: string;
  readonly text: string;
}

/** Convert checker-synthesised absolute type imports to relocatable module references. */
export function relocateTypeImports(source: ts.SourceFile, sourceRoot: string): ts.SourceFile {
  const transformer: ts.TransformerFactory<ts.SourceFile> = context => {
    const visit = (node: ts.Node): ts.Node => {
      if (!ts.isImportTypeNode(node) || !ts.isLiteralTypeNode(node.argument) || !ts.isStringLiteral(node.argument.literal)) {
        return ts.visitEachChild(node, visit, context);
      }
      const specifier = node.argument.literal.text;
      const withinRoot = path.relative(sourceRoot, specifier);
      // Relative layout is preserved by Bake. External declaration types retain
      // their own package resolution; only imports inside the source tree move.
      if (!path.isAbsolute(specifier) || withinRoot.startsWith("..") || path.isAbsolute(withinRoot)) {
        return ts.visitEachChild(node, visit, context);
      }
      const relative = path.relative(path.dirname(source.fileName), specifier).split(path.sep).join("/");
      const moduleName = relative.startsWith(".") ? relative : "./" + relative;
      const argument = context.factory.createLiteralTypeNode(context.factory.createStringLiteral(moduleName));
      return ts.visitEachChild(node, child => child === node.argument ? argument : visit(child), context);
    };
    return root => ts.visitEachChild(root, visit, context);
  };
  const result = ts.transform(source, [transformer]);
  try {
    return required(result.transformed[0] ?? null);
  } finally {
    result.dispose();
  }
}

/** Check printed sources at their actual generated locations without writing partial output. */
export function validateLoweredSource(original: ts.Program, outputRoot: string, sources: readonly LoweredSource[]): readonly ts.Diagnostic[] {
  const options = { ...original.getCompilerOptions(), rootDir: outputRoot, noEmit: true };
  const host = ts.createCompilerHost(options);
  const canonical = (file: string): string => host.getCanonicalFileName(path.resolve(file));
  const lowered = new Map(sources.map(source => [canonical(source.path), source.text]));
  const directories = new Set<string>();
  for (const source of sources) {
    // The compiler must discover generated directories during module resolution
    // even though the output tree is not yet present on disk.
    let directory = path.dirname(source.path);
    for (;;) {
      directories.add(canonical(directory));
      const parent = path.dirname(directory);
      if (parent === directory) break;
      directory = parent;
    }
  }
  const originalRead = host.readFile.bind(host);
  host.fileExists = file => lowered.has(canonical(file)) || ts.sys.fileExists(file);
  host.directoryExists = directory => directories.has(canonical(directory)) || ts.sys.directoryExists(directory);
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
  const generated = ts.createProgram({ rootNames: sources.map(source => source.path), options, host });
  return ts.getPreEmitDiagnostics(generated);
}
