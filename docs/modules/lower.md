# Structural lowering

`lowerSourceFile(root, source, checker, core, target)` returns a BakeFileResult. The policy selects safe nullish-coalescing, array/tuple iteration and destructuring rewrites. Non-repeatable operands are not duplicated for native code. The transformed AST retains source ownership and reports rejected transformations.

Array iteration keeps the original checker-derived binding type at the generated indexed read. The cast is confined to the synthetic access, retains declared undefined unions and has no runtime effect; it does not change sparse-array reads or evaluate the iterable twice.
