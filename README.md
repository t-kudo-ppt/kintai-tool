# Kintai Chrome拡張機能 - 勤怠未入力通知

勤怠管理システム（miteras）で、勤怠未入力が3日以上ある場合に警告を表示するChrome拡張機能です。

## 機能

- **就業状況ページ**: 勤怠データを自動収集・保存（当月のみ）
- **打刻ページ**: 未入力3日以上で警告バナーを表示

---

## 利用者向け（環境構築不要）

ビルド済みのため、**Node.jsのインストールは不要**です。

### インストール手順

1. このリポジトリをダウンロード（または `git clone`）

   ```bash
   git clone https://github.com/t-kudo-ppt/kintai-tool.git
   ```

2. Chrome拡張機能として読み込み
   - `chrome://extensions/` を開く
   - 右上の「デベロッパーモード」をONにする
   - 「パッケージ化されていない拡張機能を読み込む」をクリック
   - ダウンロードした `kintai-tool` フォルダを選択

3. 完了！miterasにアクセスすると自動で動作します

---

## 開発者向け

ソースコードを修正する場合は、以下の手順でビルド環境を構築してください。

### 前提条件

- **Node.js**: v18.0.0 以上
- **npm**: v9.0.0 以上

### セットアップ

```bash
git clone https://github.com/t-kudo-ppt/kintai-tool.git
cd kintai-tool
npm install
```

### ビルド

```bash
# ビルド（1回のみ）
npm run build

# ファイル監視モード（開発時）
npm run watch

# distフォルダをクリーンアップ
npm run clean
```

---

## ファイル構成

```
kintai-tool/
├── manifest.json           # 拡張機能設定
├── package.json            # npm設定
├── tsconfig.json           # TypeScript設定
├── src/                    # ソースコード
│   ├── content/
│   │   ├── collector.ts    # 就業状況ページ用（データ収集）
│   │   └── notifier.ts     # 打刻ページ用（通知表示）
│   ├── utils/
│   │   ├── parser.ts       # DOM解析ロジック
│   │   └── storage.ts      # chrome.storage操作
│   ├── styles/
│   │   └── notification.css
│   └── types.ts            # 型定義
├── dist/                   # ビルド済みファイル（配布用）
├── icons/                  # 拡張機能アイコン
└── docs/
    └── design.md           # 設計書
```

## 未入力判定ロジック

| 種別 | 未入力と判定される条件 |
|------|----------------------|
| 休日・全休 | 申請状況が「申請済」「承認済」以外 |
| その他 | 申請状況が「申請済」「承認済」以外、または工数が「00:00」 |

## ライセンス

Private - 社内利用のみ
