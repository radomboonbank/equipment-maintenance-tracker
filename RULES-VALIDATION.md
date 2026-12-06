# Equipment update validation — 2026-12-06

Firebase Rules Playground reproduced the failed update on equipment/02122569_155254040 with revision 7. The published rules reported: maximum of 1000 expressions to evaluate reached at update line 174.

The revised equipmentUpdate function chooses the ordinary-save or archive/restore path before evaluating it. Super Admin authorization is checked once. Ordinary saves retain ID/code immutability, revision increments, highlight type validation, full equipment schema checks, and the requirement that both archive IDs are empty. Archive/restore continues to require the linked history transaction.

Verification in Firebase Rules Playground (no database writes):
- Original rules, revision-only update: expression limit error.
- Revised rules, revision-only update: allowed.
- Revised rules, revision 7 and closure date 2026-12-05 / time 15:41 with all closure fields: allowed.

- Revised rules, same update without authentication: denied.
- Revised rules, authenticated UID with no DatabaseLogin account: denied.

Application regression suite: 111 tests passed. Rules Playground checks are separate from this JavaScript suite.
