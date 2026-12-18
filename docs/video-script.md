# デモ動画の台本（4分以内、英語ナレーション）

録画は画面録画ソフト（Windows なら Xbox Game Bar の Win+Alt+R、OBS など）で。BGM は入れない（規約で無許可の音楽は禁止）。ナレーションは録画後に別撮りでも、字幕だけでも大丈夫です。YouTube に「公開」または「限定公開」で上げます（規約は publicly viewable なので「公開」が安全）。

| 時間 | 画面 | ナレーション（英語） |
|---|---|---|
| 0:00–0:20 | Confluence の要件ページ（マクロなし） | Engineering teams have to prove that every requirement is implemented and verified. Usually that proof is a spreadsheet rebuilt by hand before each design review. TraceLoop builds it live from Confluence and Jira. |
| 0:20–1:10 | マクロを入れる → SAT を設定 → 表とグラフが出る | This is a CubeSat requirements page. I add the TraceLoop macro and point it at the Jira project. Every requirement ID is matched with the Jira issues that mention it. Green means a verification task is done, yellow means work is done but nothing has verified it yet, blue means work is still open, and red means there is no issue at all. |
| 1:10–1:40 | 右列の Wording check、下の REQ-011 警告 | Each requirement is also checked for wording problems: no "shall", vague words, TBD, numbers without units. And here, a Jira issue still points to REQ-011, which was deleted from the baseline. |
| 1:40–2:10 | 「Create verification tasks」を押す → Jira で新しいタスクを開く | Four requirements have no work at all. One click creates verification tasks for them, already labelled and traced. |
| 2:10–2:30 | Jira の課題画面、Requirements パネル | Inside Jira, engineers see which requirement a ticket implements, with a link back to the page. |
| 2:30–3:40 | Rovo チャットで Traceability Agent。①「Are we ready for the design review?」②「Rewrite the vague requirements so they are testable」 | The Traceability Agent in Rovo uses the same report. It summarises readiness for the review, and it proposes measurable rewrites with a verification method. It leaves placeholders instead of making up numbers. |
| 3:40–4:00 | マクロの画面に戻る | TraceLoop runs entirely on Forge, as the current user, with no external services. Requirements stay where engineers write them, and the matrix is always up to date. |
