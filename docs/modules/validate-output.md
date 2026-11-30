# Emitted-source validation

`validateLoweredSource` reparses printed source under the original project options and module identities before a successful Bake result. It retains declaration files and external types from the original compiler host. It returns diagnostics from the new programme, not the original AST.
