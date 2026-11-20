import type { LocaleCode } from './types'

export interface TranslationBundle {
  app: {
    title: string
    subtitle: string
    cnServer: string
    globalServer: string
    noAccount: string
    addAccount: string
    deleteAccount: string
    confirmDelete: string
    openDataFolder: string
    updatedAt: string
    pullsUnit: string
  }
  actions: {
    fetch: string
    refreshSaved: string
    export: string
    import: string
    exportExcel: string
    exportNativeJson: string
    exportWuwaTracker: string
    importJson: string
    cancel: string
    close: string
    startFetch: string
    chooseFile: string
    openCloudWindow: string
  }
  overview: {
    totalPulls: string
    fiveStars: string
    avgFiveStar: string
    fiftyFiftyRate: string
    activePools: string
    noDataYet: string
    currencyEst: string
    winsLosses: string
  }
  pool: {
    pity5Label: string
    pity4Label: string
    remainingToPity: string
    guaranteedBadge: string
    weaponNoLoseBadge: string
    avgFiveStar: string
    avgLimitedUp: string
    fiftyFiftyRate: string
    rarityBreakdown: string
    pityDistribution: string
    fiveStarTimeline: string
    noFiveStars: string
    historyTitle: string
    searchPlaceholder: string
    allRarity: string
    star5: string
    star4: string
    star3: string
    outcomeWon: string
    outcomeLost: string
    outcomeGuaranteed: string
    colTime: string
    colName: string
    colType: string
    colRank: string
    colTotal: string
    colPity: string
    colNote: string
    pagePrev: string
    pageNext: string
  }
  fetchModal: {
    title: string
    tabAutoLog: string
    tabCloud: string
    tabManual: string
    autoLogDesc: string
    detectedLogs: string
    noLogFound: string
    pickLogBtn: string
    cloudDesc: string
    cloudStep1: string
    cloudStep2: string
    cloudStep3: string
    manualDesc: string
    manualPlaceholder: string
    dropHint: string
    fetchingTitle: string
    successAdded: string
    successNoNew: string
    gapWarning: string
    expiredHint: string
  }
  empty: {
    title: string
    subtitle: string
    cardLogTitle: string
    cardLogDesc: string
    cardCloudTitle: string
    cardCloudDesc: string
    cardManualTitle: string
    cardManualDesc: string
    dropZone: string
  }
  toast: {
    exported: string
    imported: string
    deleted: string
    errorPrefix: string
  }
  excel: {
    filePrefix: string
    summarySheet: string
    headers: {
      time: string
      name: string
      type: string
      rank: string
      total: string
      pity: string
      remark: string
    }
    summaryHeaders: {
      pool: string
      total: string
      fiveStars: string
      fourStars: string
      avgFiveStar: string
      fiftyFifty: string
      currentPity: string
      currency: string
    }
  }
}

export const TRANSLATIONS: Record<LocaleCode, TranslationBundle> = {
  'zh-CN': {
    app: {
      title: '鸣潮抽卡记录导出',
      subtitle: 'WuWa Gacha Export',
      cnServer: '国服',
      globalServer: '国际服',
      noAccount: '暂无账号',
      addAccount: '新增 / 切换账号',
      deleteAccount: '删除当前账号数据',
      confirmDelete: '确定删除 UID {uid} 的本地抽卡记录吗？（删除前会自动在 backups 目录保留一份备份）',
      openDataFolder: '打开数据目录',
      updatedAt: '更新于',
      pullsUnit: '抽'
    },
    actions: {
      fetch: '获取记录',
      refreshSaved: '快速更新',
      export: '导出',
      import: '导入',
      exportExcel: '导出 Excel (.xlsx)',
      exportNativeJson: '导出备份 JSON',
      exportWuwaTracker: '导出 WuWa Tracker JSON',
      importJson: '导入 JSON（原生备份 / WuWa Tracker）',
      cancel: '取消',
      close: '关闭',
      startFetch: '开始拉取',
      chooseFile: '选择 Client.log 文件',
      openCloudWindow: '打开云鸣潮登录窗口'
    },
    overview: {
      totalPulls: '累计唤取',
      fiveStars: '五星总数',
      avgFiveStar: '平均出金',
      fiftyFiftyRate: '限定角色不歪率',
      activePools: '有记录卡池',
      noDataYet: '—',
      currencyEst: '约 {amount} 星声',
      winsLosses: '{wins} 胜 / {losses} 歪'
    },
    pool: {
      pity5Label: '5★ 已垫',
      pity4Label: '4★ 已垫',
      remainingToPity: '距保底 {n} 抽',
      guaranteedBadge: '大保底',
      weaponNoLoseBadge: '100% 不歪',
      avgFiveStar: '平均出金',
      avgLimitedUp: '平均 UP',
      fiftyFiftyRate: '小保底不歪率',
      rarityBreakdown: '星级分布',
      pityDistribution: '五星出货抽数分布',
      fiveStarTimeline: '五星出货历程',
      noFiveStars: '该卡池暂无五星记录',
      historyTitle: '唤取明细',
      searchPlaceholder: '搜索角色或武器名称...',
      allRarity: '全部星级',
      star5: '5★',
      star4: '4★',
      star3: '3★',
      outcomeWon: '不歪',
      outcomeLost: '歪',
      outcomeGuaranteed: '大保底',
      colTime: '时间',
      colName: '名称',
      colType: '类别',
      colRank: '星级',
      colTotal: '总抽数',
      colPity: '保底内',
      colNote: '标记',
      pagePrev: '上一页',
      pageNext: '下一页'
    },
    fetchModal: {
      title: '获取唤取记录',
      tabAutoLog: '本地日志 (推荐)',
      tabCloud: '云鸣潮 (国服免安装)',
      tabManual: '手动粘贴链接',
      autoLogDesc: '先在游戏内打开「唤取 → 唤取记录」页面，工具会自动定位并解密 Client.log（已适配 v3.4+ XOR 加密与旧版明文）。',
      detectedLogs: '自动发现的日志文件',
      noLogFound: '未自动检测到游戏目录，请手动选择 Client.log 文件（或将文件直接拖入主窗口）。',
      pickLogBtn: '手动选择 Client.log',
      cloudDesc: '无需本地安装游戏，支持 Windows / macOS / Linux 全平台获取国服记录：',
      cloudStep1: '点击下方按钮打开官方云鸣潮网页窗口并登录你的库洛账号。',
      cloudStep2: '进入主界面后，点击「工具 → 唤取记录」。',
      cloudStep3: '页面加载后工具会自动提取链接并关闭窗口，立即开始同步 13 个卡池。',
      manualDesc: '粘贴完整唤取记录链接（兼容 PC、Android、iOS 或任意包含链接的文本）：',
      manualPlaceholder: 'https://aki-gm-resources.aki-game.com/aki/gacha/index.html#/record?svr_id=...',
      dropHint: '提示：也可以直接把 Client.log 拖到应用窗口任意位置自动解析。',
      fetchingTitle: '正在同步唤取记录',
      successAdded: '同步完成！新增 {added} 条记录，当前共 {total} 条。',
      successNoNew: '已是最新记录（共 {total} 条，本次无新增）。',
      gapWarning: '注意：部分卡池（{pools}）距离上次更新超过 180 天可能存在断档，已保留本地旧记录并拼接新记录。',
      expiredHint: '链接已失效，请重新在游戏内打开「唤取记录」页面后再试。'
    },
    empty: {
      title: '开始管理你的鸣潮唤取记录',
      subtitle: '纯本地离线存储，原生适配鸣潮 v3.4+ 加密日志、国服/国际服全部 13 卡池与无 ID 精准去重合并。',
      cardLogTitle: '自动读取 Client.log',
      cardLogDesc: '自动识别国服/国际服/Steam/WeGame/macOS 目录并解密 v3.4+ 日志。',
      cardCloudTitle: '云鸣潮一键提取',
      cardCloudDesc: '国服免装客户端，内置窗口登录后打开唤取记录自动捕获。',
      cardManualTitle: '粘贴链接 / 导入备份',
      cardManualDesc: '支持移动端链接、原生 JSON 备份与 WuWa Tracker 导出文件。',
      dropZone: '或者直接将 Client.log / JSON 备份文件拖放到此处'
    },
    toast: {
      exported: '已导出至 {path}',
      imported: '导入成功：新增 {added} 条，跳过重复 {dup} 条',
      deleted: '已删除 UID {uid} 的本地数据（已自动备份）',
      errorPrefix: '操作失败：'
    },
    excel: {
      filePrefix: '鸣潮唤取记录',
      summarySheet: '总览统计',
      headers: {
        time: '时间',
        name: '名称',
        type: '类别',
        rank: '星级',
        total: '总次数',
        pity: '保底内',
        remark: '备注'
      },
      summaryHeaders: {
        pool: '卡池',
        total: '总抽数',
        fiveStars: '五星数',
        fourStars: '四星数',
        avgFiveStar: '平均出金',
        fiftyFifty: '小保底不歪率',
        currentPity: '当前垫抽',
        currency: '消耗星声'
      }
    }
  },
  'zh-TW': {
    app: {
      title: '鳴潮抽卡記錄匯出',
      subtitle: 'WuWa Gacha Export',
      cnServer: '國服',
      globalServer: '國際服',
      noAccount: '尚無帳號',
      addAccount: '新增 / 切換帳號',
      deleteAccount: '刪除目前帳號資料',
      confirmDelete: '確定刪除 UID {uid} 的本機喚取記錄嗎？（刪除前會自動於 backups 目錄保留備份）',
      openDataFolder: '開啟資料夾',
      updatedAt: '更新於',
      pullsUnit: '抽'
    },
    actions: {
      fetch: '取得記錄',
      refreshSaved: '快速更新',
      export: '匯出',
      import: '匯入',
      exportExcel: '匯出 Excel (.xlsx)',
      exportNativeJson: '匯出備份 JSON',
      exportWuwaTracker: '匯出 WuWa Tracker JSON',
      importJson: '匯入 JSON（原生備份 / WuWa Tracker）',
      cancel: '取消',
      close: '關閉',
      startFetch: '開始抓取',
      chooseFile: '選擇 Client.log 檔案',
      openCloudWindow: '開啟雲鳴潮登入視窗'
    },
    overview: {
      totalPulls: '累計喚取',
      fiveStars: '五星總數',
      avgFiveStar: '平均出貨',
      fiftyFiftyRate: '限定角色不歪率',
      activePools: '有記錄卡池',
      noDataYet: '—',
      currencyEst: '約 {amount} 星聲',
      winsLosses: '{wins} 勝 / {losses} 歪'
    },
    pool: {
      pity5Label: '5★ 已墊',
      pity4Label: '4★ 已墊',
      remainingToPity: '距保底 {n} 抽',
      guaranteedBadge: '大保底',
      weaponNoLoseBadge: '100% 不歪',
      avgFiveStar: '平均出貨',
      avgLimitedUp: '平均 UP',
      fiftyFiftyRate: '小保底不歪率',
      rarityBreakdown: '稀有度分佈',
      pityDistribution: '五星出貨抽數分佈',
      fiveStarTimeline: '五星出貨歷程',
      noFiveStars: '此卡池尚無五星記錄',
      historyTitle: '喚取明細',
      searchPlaceholder: '搜尋角色或武器名稱...',
      allRarity: '全部星級',
      star5: '5★',
      star4: '4★',
      star3: '3★',
      outcomeWon: '不歪',
      outcomeLost: '歪',
      outcomeGuaranteed: '大保底',
      colTime: '時間',
      colName: '名稱',
      colType: '類別',
      colRank: '星級',
      colTotal: '總抽數',
      colPity: '保底內',
      colNote: '標記',
      pagePrev: '上一頁',
      pageNext: '下一頁'
    },
    fetchModal: {
      title: '取得喚取記錄',
      tabAutoLog: '本機日誌 (推薦)',
      tabCloud: '雲鳴潮 (國服免安裝)',
      tabManual: '手動貼上連結',
      autoLogDesc: '先在遊戲內開啟「喚取 → 喚取記錄」頁面，工具會自動定位並解密 Client.log（支援 v3.4+ XOR 加密與舊版明文）。',
      detectedLogs: '自動偵測到的日誌檔',
      noLogFound: '未自動偵測到遊戲目錄，請手動選擇 Client.log 檔案（或直接拖曳至主視窗）。',
      pickLogBtn: '手動選擇 Client.log',
      cloudDesc: '無須安裝本機遊戲，支援全平台取得國服記錄：',
      cloudStep1: '點擊下方按鈕開啟官方雲鳴潮視窗並登入帳號。',
      cloudStep2: '進入後開啟「工具 → 喚取記錄」。',
      cloudStep3: '頁面載入後會自動擷取連結並關閉視窗，立即同步 13 個卡池。',
      manualDesc: '貼上完整喚取記錄網址（相容 PC、Android、iOS）：',
      manualPlaceholder: 'https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=...',
      dropHint: '提示：也可直接把 Client.log 拖曳到視窗任意處自動解析。',
      fetchingTitle: '正在同步喚取記錄',
      successAdded: '同步完成！新增 {added} 筆記錄，目前共 {total} 筆。',
      successNoNew: '已是最新記錄（共 {total} 筆，本次無新增）。',
      gapWarning: '注意：部分卡池（{pools}）距上次更新超過 180 天可能有斷檔，已保留舊資料並銜接新記錄。',
      expiredHint: '連結已失效，請重新在遊戲內開啟「喚取記錄」頁面後再試。'
    },
    empty: {
      title: '開始管理你的鳴潮喚取記錄',
      subtitle: '純本機離線儲存，原生支援鳴潮 v3.4+ 加密日誌、國服/國際服全 13 卡池與無 ID 精準合併。',
      cardLogTitle: '自動讀取 Client.log',
      cardLogDesc: '自動識別國際服/國服/Steam/macOS 目錄並解密 v3.4+ 日誌。',
      cardCloudTitle: '雲鳴潮一鍵擷取',
      cardCloudDesc: '國服免安裝，內建視窗登入後開啟喚取記錄自動擷取。',
      cardManualTitle: '貼上連結 / 匯入備份',
      cardManualDesc: '支援行動端連結、原生 JSON 備份與 WuWa Tracker 匯出檔。',
      dropZone: '或直接將 Client.log / JSON 備份檔拖曳到此處'
    },
    toast: {
      exported: '已匯出至 {path}',
      imported: '匯入成功：新增 {added} 筆，略過重複 {dup} 筆',
      deleted: '已刪除 UID {uid} 的本機資料（已自動備份）',
      errorPrefix: '操作失敗：'
    },
    excel: {
      filePrefix: '鳴潮喚取記錄',
      summarySheet: '總覽統計',
      headers: {
        time: '時間',
        name: '名稱',
        type: '類別',
        rank: '星級',
        total: '總次數',
        pity: '保底內',
        remark: '備註'
      },
      summaryHeaders: {
        pool: '卡池',
        total: '總抽數',
        fiveStars: '五星數',
        fourStars: '四星數',
        avgFiveStar: '平均出貨',
        fiftyFifty: '小保底不歪率',
        currentPity: '目前墊抽',
        currency: '消耗星聲'
      }
    }
  },
  'en-US': {
    app: {
      title: 'WuWa Gacha Export',
      subtitle: 'Wuthering Waves Convene Analyzer',
      cnServer: 'CN',
      globalServer: 'Global',
      noAccount: 'No account',
      addAccount: 'Add / Switch UID',
      deleteAccount: 'Delete account data',
      confirmDelete: 'Delete local records for UID {uid}? (An automatic backup will be saved in backups/ first.)',
      openDataFolder: 'Open Data Folder',
      updatedAt: 'Updated',
      pullsUnit: 'pulls'
    },
    actions: {
      fetch: 'Fetch Pulls',
      refreshSaved: 'Quick Refresh',
      export: 'Export',
      import: 'Import',
      exportExcel: 'Export Excel (.xlsx)',
      exportNativeJson: 'Export Backup JSON',
      exportWuwaTracker: 'Export WuWa Tracker JSON',
      importJson: 'Import JSON (Backup / WuWa Tracker)',
      cancel: 'Cancel',
      close: 'Close',
      startFetch: 'Start Sync',
      chooseFile: 'Browse Client.log',
      openCloudWindow: 'Open Cloud WuWa (CN)'
    },
    overview: {
      totalPulls: 'Total Convenes',
      fiveStars: 'Total 5★',
      avgFiveStar: 'Avg 5★ Pity',
      fiftyFiftyRate: '50/50 Win Rate',
      activePools: 'Active Banners',
      noDataYet: '—',
      currencyEst: '~{amount} Astrite',
      winsLosses: '{wins}W / {losses}L'
    },
    pool: {
      pity5Label: '5★ Pity',
      pity4Label: '4★ Pity',
      remainingToPity: '{n} to hard pity',
      guaranteedBadge: 'Guaranteed',
      weaponNoLoseBadge: '100% Featured',
      avgFiveStar: 'Avg 5★',
      avgLimitedUp: 'Avg Featured',
      fiftyFiftyRate: '50/50 Win Rate',
      rarityBreakdown: 'Rarity Breakdown',
      pityDistribution: '5★ Pity Distribution',
      fiveStarTimeline: '5★ Pull Timeline',
      noFiveStars: 'No 5★ records in this banner yet',
      historyTitle: 'Convene History',
      searchPlaceholder: 'Search resonator or weapon...',
      allRarity: 'All Rarities',
      star5: '5★',
      star4: '4★',
      star3: '3★',
      outcomeWon: 'Won 50/50',
      outcomeLost: 'Lost 50/50',
      outcomeGuaranteed: 'Guaranteed',
      colTime: 'Time',
      colName: 'Item',
      colType: 'Type',
      colRank: 'Rarity',
      colTotal: 'Pull #',
      colPity: 'Pity',
      colNote: 'Status',
      pagePrev: 'Prev',
      pageNext: 'Next'
    },
    fetchModal: {
      title: 'Fetch Convene History',
      tabAutoLog: 'Local Log (Auto)',
      tabCloud: 'Cloud WuWa (CN)',
      tabManual: 'Paste URL',
      autoLogDesc: 'Open Convene → Convene History in-game first. The app locates and decrypts Client.log (supports v3.4+ XOR encryption and legacy plaintext).',
      detectedLogs: 'Detected Log Files',
      noLogFound: 'No game installation detected automatically. Pick Client.log manually or drag-and-drop it into the window.',
      pickLogBtn: 'Select Client.log',
      cloudDesc: 'CN server only — fetch without installing the game client on Windows, macOS, or Linux:',
      cloudStep1: 'Click below to open official Cloud Wuthering Waves and sign in.',
      cloudStep2: 'Open Tools → Convene History.',
      cloudStep3: 'The URL is captured automatically once loaded and all 13 banners sync immediately.',
      manualDesc: 'Paste your convene history URL (works for PC, Android, iOS, or shared text containing the link):',
      manualPlaceholder: 'https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=...',
      dropHint: 'Tip: Drag and drop Client.log directly anywhere onto the window to import.',
      fetchingTitle: 'Syncing Convene Records',
      successAdded: 'Sync complete! Added {added} new pulls ({total} total).',
      successNoNew: 'Already up to date ({total} total pulls).',
      gapWarning: 'Note: Banner(s) {pools} had no overlap (>180 days gap); older local records were preserved.',
      expiredHint: 'Convene link expired. Re-open Convene History in-game and try again.'
    },
    empty: {
      title: 'Track Your Wuthering Waves Convene History',
      subtitle: '100% local storage with v3.4+ Client.log XOR decryption, CN & Global 13-banner sync, and lossless ID-less merging.',
      cardLogTitle: 'Auto-Detect Client.log',
      cardLogDesc: 'Scans Global/CN/Steam/WeGame/macOS folders and decodes encrypted logs.',
      cardCloudTitle: 'Cloud WuWa Capture',
      cardCloudDesc: 'Sign in via built-in browser window (CN) without installing the game.',
      cardManualTitle: 'Paste URL or Import',
      cardManualDesc: 'Paste mobile URLs or import native JSON & WuWa Tracker exports.',
      dropZone: 'Or drag & drop Client.log / JSON backup right here'
    },
    toast: {
      exported: 'Exported to {path}',
      imported: 'Imported {added} new pulls ({dup} duplicates skipped)',
      deleted: 'Deleted local data for UID {uid} (backup saved)',
      errorPrefix: 'Error: '
    },
    excel: {
      filePrefix: 'WuWa_Convene_History',
      summarySheet: 'Summary',
      headers: {
        time: 'Time',
        name: 'Name',
        type: 'Type',
        rank: 'Rarity',
        total: 'Total #',
        pity: 'Pity',
        remark: 'Remark'
      },
      summaryHeaders: {
        pool: 'Banner',
        total: 'Total Pulls',
        fiveStars: '5★ Count',
        fourStars: '4★ Count',
        avgFiveStar: 'Avg 5★ Pity',
        fiftyFifty: '50/50 Win Rate',
        currentPity: 'Current Pity',
        currency: 'Astrite Spent'
      }
    }
  }
}

export function formatMessage(
  template: string,
  params: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{${key}}`
  )
}
