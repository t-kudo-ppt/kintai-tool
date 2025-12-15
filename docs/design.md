# Kintai Chrome拡張機能 - 勤怠未入力通知

## 概要

勤怠管理システム（miteras）にログイン後、勤怠未入力が3日以上ある場合に警告メッセージを表示するChrome拡張機能を作成します。

## 要件

### 通知条件
前日以前について**3日以上**未入力の場合に通知を表示

### 未入力の定義

| 種別 | 未入力の条件 |
|------|-------------|
| 休日・全休を含む | 申請状況が「申請済」「承認済」**以外** |
| 休日・全休を含まない | 申請状況が「申請済」「承認済」**以外** **または** プロジェクト工数合計が「00:00」 |

---

## アーキテクチャ

```mermaid
flowchart TD
    subgraph 就業状況ページ
        A1[ユーザーが就業状況ページを表示<br>/work-condition]
        A2[Content Script: collector.ts]
        A3[DOM解析・勤怠データ抽出]
        A4[chrome.storage.localに保存]
    end
    
    subgraph 打刻ページ
        B1[ユーザーが打刻ページを表示<br>/cico]
        B2[Content Script: notifier.ts]
        B3[chrome.storage.localから読み込み]
        B4{未入力3日以上?}
        B5[通知メッセージ表示<br>「勤怠がN日間入力されていません」]
        B6[何もしない]
    end
    
    A1 --> A2 --> A3 --> A4
    B1 --> B2 --> B3 --> B4
    B4 -->|Yes| B5
    B4 -->|No| B6
```

---

## ファイル構成

```
f:\61.tool\miteras-tool\
├── manifest.json           # 拡張機能設定
├── tsconfig.json           # TypeScript設定
├── package.json            # npm依存関係
├── src/
│   ├── content/
│   │   ├── collector.ts    # 就業状況ページ用（データ収集・保存）
│   │   └── notifier.ts     # 打刻ページ用（通知表示）
│   ├── utils/
│   │   ├── parser.ts       # DOM解析ロジック
│   │   └── storage.ts      # chrome.storage操作
│   └── styles/
│       └── notification.css # 通知スタイル
├── dist/                   # ビルド出力
└── docs/
    └── design.md           # 設計書
```

---

## 判定ロジック

```typescript
function isIncomplete(day: WorkDayData, today: Date): boolean {
  // 本日以降は判定対象外
  if (day.dayOfMonth >= today.getDate()) return false;
  
  const isHolidayOrFullLeave = 
    day.type.includes('休日') || day.type.includes('全休');
  
  const isApproved = 
    day.status === '申請済' || day.status === '承認済';
  
  if (isHolidayOrFullLeave) {
    // 休日・全休: 申請済/承認済でなければ未入力
    return !isApproved;
  } else {
    // 通常日: 申請済/承認済でない、または工数00:00なら未入力
    return !isApproved || day.projectHours === '00:00';
  }
}
```
