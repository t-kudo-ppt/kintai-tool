# Kintai Chrome拡張機能 - 勤怠未入力通知

勤怠管理システム（miteras）で、勤怠未入力が3日以上ある場合に警告を表示するChrome拡張機能です。

## 機能

- **就業状況ページ**: 勤怠データを自動収集・保存（当月のみ）
- **打刻ページ**: 未入力3日以上で警告バナーを表示

## セットアップ

### 前提条件

- **Node.js**: v18.0.0 以上
- **npm**: v9.0.0 以上
- **Chrome**: Manifest V3対応（Chrome 88以上）

### インストール手順

1. リポジトリをクローン

   ```bash
   git clone https://github.com/t-kudo-ppt/kintai-tool.git
   cd kintai-tool
   ```

2. 依存関係をインストール

   ```bash
   npm install
   ```

3. ビルド

   ```bash
   npm run build
   ```

4. Chrome拡張機能として読み込み
   - `chrome://extensions/` を開く
   - 右上の「デベロッパーモード」をONにする
   - 「パッケージ化されていない拡張機能を読み込む」をクリック
   - このプロジェクトのフォルダを選択

## 開発

```bash
# ビルド（1回のみ）
npm run build

# ファイル監視モード（開発時）
npm run watch

# distフォルダをクリーンアップ
npm run clean
```

## ファイル構成

```
miteras-tool/
├── manifest.json           # 拡張機能設定
├── package.json            # npm設定
├── tsconfig.json           # TypeScript設定
├── src/
│   ├── content/
│   │   ├── collector.ts    # 就業状況ページ用（データ収集）
│   │   └── notifier.ts     # 打刻ページ用（通知表示）
│   ├── utils/
│   │   ├── parser.ts       # DOM解析ロジック
│   │   └── storage.ts      # chrome.storage操作
│   ├── styles/
│   │   └── notification.css
│   └── types.ts            # 型定義
├── icons/                  # 拡張機能アイコン
├── dist/                   # ビルド出力（.gitignore対象）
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
