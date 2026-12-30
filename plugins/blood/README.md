# Blood Syntax

Highlights [Blood](https://github.com/anomalyco/blood) source files (`.blood`) in Orca. The plugin includes comment toggling, bracket matching, automatic closing pairs, and indentation rules. For a Blood file icon, select the [Material Icons plugin](../material-icons/README.md).

The TextMate grammar is copied unchanged from [Anomaly's Blood editor support](https://github.com/anomalyco/blood/tree/2739e6d88230019c051e5884c6b1597b175daa01/editors/textmate) at commit `2739e6d88230019c051e5884c6b1597b175daa01`. The language configuration comes from the same commit; its `surroundingPairs` entries use the object format Orca requires. The grammar covers Blood keywords, effects, attributes, comments, numeric literals, raw and block strings, and string interpolation. The upstream MIT license is included.

This syntax-only plugin does not add diagnostics, completion, formatting, or a language server.
