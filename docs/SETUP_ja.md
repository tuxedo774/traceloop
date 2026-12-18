# TraceLoop を動かして提出するまでの手順

所要時間の目安: 準備20分、デモデータ作り20分、録画30分。

## 1. 登録（ぴぃさんの操作）

1. Devpost で Codegeist 2026 に参加登録する（https://codegeist2026.devpost.com/ の「Join hackathon」）。規約への同意はご自身で。
2. Atlassian アカウントを用意し、API トークンを作る。手順は Forge の公式ガイド（https://developer.atlassian.com/developer-guide/getting-started-with-forge/ ）の「log in」の項にあります。トークンは誰にも送らず、次の `forge login` で自分で入力してください。

## 2. Codespaces を開く（PC に何も入れません）

1. GitHub の Settings → Codespaces → Secrets で、次の2つを追加する。Repository access は tuxedo774/traceloop だけにします。
   - `FORGE_EMAIL`: Atlassian アカウントのメールアドレス
   - `FORGE_API_TOKEN`: 1 で作った API トークン
2. https://github.com/tuxedo774/traceloop を開き、緑の「Code」→「Codespaces」→「Create codespace on main」。
3. 数分待つと、Node 22・forge CLI・依存ファイルの入った画面になります。下のターミナルで `forge whoami` を打ち、自分のメールが出れば準備完了です。

secrets を足したあとに Codespace を作るのがポイントです。先に作ってしまったら、表示される「Reload」を押すか、作り直してください。

## 3. アプリを登録してデモサイトに入れる

ターミナルで:

```sh
./scripts/deploy.sh
```

中で `forge register`（アプリ名 TraceLoop。規約の確認が出たらご自身で判断）、`forge deploy`、`forge site provision`（Rovo 入りのデモサイト、90日有効）、Confluence と Jira へのインストールを順に実行します。途中の質問には矢印キーと Enter で答えてください。

無料の開発サイトでは Rovo が出ないという報告が多いので、デモサイトを使います。`site provision` が混雑で失敗したら、時間をおいて `forge site provision` だけ打ち直し、そのあと `SKIP_PROVISION=1 ./scripts/deploy.sh` で続きを流せます。

使わないときは Codespace を止めておくと無料枠が減りません（30分放置で自動停止します）。

## 4. デモデータを作る（5〜10分）

1. Jira で新しいプロジェクトを作る（キーは `SAT` がおすすめ）。
2. `demo/jira-issues.csv` の7件を作る（CSV インポートでも手入力でも可）。説明欄の指示どおり、SAT の1件目・2件目・5件目を Done、3件目を In Progress にする。
3. `demo/demo-requirements.html` をブラウザで開き、全部コピーして Confluence の新しいページに貼る。
4. ページの先頭に「/TraceLoop」と打ってマクロを入れ、設定で Jira project key に `SAT` を入れて保存。

表、ドーナツグラフ、REQ-011 の「古い参照」警告が出れば動いています。

## 5. 確かめること

- [ ] マクロの「Create … verification task(s)」で Jira にタスクができる
- [ ] Jira の課題画面で「Requirements (TraceLoop)」パネルが出る
- [ ] Rovo のチャットで「Traceability Agent」を選び、会話例の質問に答える
- [ ] うまく動かないときは `forge logs` の出力をそのまま貼ってください

## 6. 提出用

```sh
forge deploy -e production
```

`forge console` で出るリンクから developer console の TraceLoop を開き、配布（Distribution）の画面で共有を有効にすると、審査員用のインストールリンクが出ます。画面の名前は変わっている可能性があるので、見当たらなければスクリーンショットを送ってください。

動画は `docs/video-script.md`、説明文は `docs/devpost.md` を使います。提出ボタンを押す前に一度見せてください。
