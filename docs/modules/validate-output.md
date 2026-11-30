# Emitted-source validation

`relocateTypeImports` converts checker-synthesised absolute imports within the source tree to relative module references before printing. This retains original type identity after the source graph moves.

`validateLoweredSource` reparses printed source at its actual virtual output path under the original strict project options and generated root directory before a successful Bake result. A virtual directory and file overlay supports module resolution without publishing a partial output tree. Original external declaration files retain normal compiler resolution.
