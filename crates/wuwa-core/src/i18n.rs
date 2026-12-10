use crate::types::{FiftyFiftyOutcome, LocaleCode};

/// Detects the active OS locale and maps it onto one of our 5 supported locales.
pub fn detect_system_locale() -> LocaleCode {
    sys_locale::get_locale()
        .map(|tag| parse_locale_tag(&tag))
        .unwrap_or(LocaleCode::EnUs)
}

/// Maps any BCP-47 / POSIX locale tag (e.g. `zh-Hans-CN`, `zh_TW`, `ja-JP`, `ko-KR`, `en_US`)
/// to one of our 5 supported `LocaleCode` variants.
pub fn parse_locale_tag(tag: &str) -> LocaleCode {
    let lower = tag.trim().replace('_', "-").to_ascii_lowercase();
    if lower.starts_with("zh") {
        if lower.contains("hant")
            || lower.contains("-tw")
            || lower.contains("-hk")
            || lower.contains("-mo")
        {
            return LocaleCode::ZhTw;
        }
        return LocaleCode::ZhCn;
    }
    if lower.starts_with("ja") {
        return LocaleCode::JaJp;
    }
    if lower.starts_with("ko") {
        return LocaleCode::KoKr;
    }
    LocaleCode::EnUs
}

/// Normalizes a Resonator / Weapon `resourceType` string into the requested UI language.
pub fn localize_resource_type(resource_id: i64, raw_type: &str, locale: LocaleCode) -> String {
    let lower = raw_type.trim().to_ascii_lowercase();
    let is_resonator = lower.contains("角色")
        || lower.contains("共鸣者")
        || lower.contains("共鳴者")
        || lower.contains("resonator")
        || lower.contains("character")
        || lower.contains("공명자")
        || lower.contains("캐릭터")
        || (lower.is_empty() && resource_id > 0 && resource_id < 100_000);

    let is_weapon = lower.contains("武器")
        || lower.contains("weapon")
        || lower.contains("무기")
        || (lower.is_empty() && resource_id >= 100_000);

    if is_resonator {
        return match locale {
            LocaleCode::ZhCn => "角色",
            LocaleCode::ZhTw => "角色",
            LocaleCode::EnUs => "Resonator",
            LocaleCode::JaJp => "共鳴者",
            LocaleCode::KoKr => "공명자",
        }
        .to_string();
    }
    if is_weapon {
        return match locale {
            LocaleCode::ZhCn => "武器",
            LocaleCode::ZhTw => "武器",
            LocaleCode::EnUs => "Weapon",
            LocaleCode::JaJp => "武器",
            LocaleCode::KoKr => "무기",
        }
        .to_string();
    }
    raw_type.to_string()
}

pub struct ExcelStrings {
    pub file_prefix: &'static str,
    pub summary_sheet: &'static str,
    pub col_time: &'static str,
    pub col_name: &'static str,
    pub col_type: &'static str,
    pub col_rank: &'static str,
    pub col_total: &'static str,
    pub col_pity: &'static str,
    pub col_remark: &'static str,
    pub sum_pool: &'static str,
    pub sum_total: &'static str,
    pub sum_five_stars: &'static str,
    pub sum_four_stars: &'static str,
    pub sum_avg_five_star: &'static str,
    pub sum_fifty_fifty: &'static str,
    pub sum_current_pity: &'static str,
    pub sum_currency: &'static str,
    pub outcome_won: &'static str,
    pub outcome_lost: &'static str,
    pub outcome_guaranteed: &'static str,
    pub guaranteed_badge: &'static str,
}

pub fn excel_strings(locale: LocaleCode) -> ExcelStrings {
    match locale {
        LocaleCode::ZhCn => ExcelStrings {
            file_prefix: "鸣潮唤取记录",
            summary_sheet: "总览统计",
            col_time: "时间",
            col_name: "名称",
            col_type: "类别",
            col_rank: "星级",
            col_total: "总次数",
            col_pity: "保底内",
            col_remark: "备注",
            sum_pool: "卡池",
            sum_total: "总抽数",
            sum_five_stars: "5★ 数量",
            sum_four_stars: "4★ 数量",
            sum_avg_five_star: "平均出金抽数",
            sum_fifty_fifty: "小保底不歪率",
            sum_current_pity: "当前垫抽",
            sum_currency: "星声消耗",
            outcome_won: "小保底",
            outcome_lost: "歪",
            outcome_guaranteed: "大保底",
            guaranteed_badge: "下次大保底",
        },
        LocaleCode::ZhTw => ExcelStrings {
            file_prefix: "鳴潮喚取記錄",
            summary_sheet: "總覽統計",
            col_time: "時間",
            col_name: "名稱",
            col_type: "類別",
            col_rank: "星級",
            col_total: "總次數",
            col_pity: "保底內",
            col_remark: "備註",
            sum_pool: "卡池",
            sum_total: "總抽數",
            sum_five_stars: "5★ 數量",
            sum_four_stars: "4★ 數量",
            sum_avg_five_star: "平均出金抽數",
            sum_fifty_fifty: "小保底不歪率",
            sum_current_pity: "目前墊抽",
            sum_currency: "星聲消耗",
            outcome_won: "小保底",
            outcome_lost: "歪",
            outcome_guaranteed: "大保底",
            guaranteed_badge: "下次大保底",
        },
        LocaleCode::EnUs => ExcelStrings {
            file_prefix: "wuwa-convene-history",
            summary_sheet: "Summary",
            col_time: "Time",
            col_name: "Name",
            col_type: "Type",
            col_rank: "Rarity",
            col_total: "Total #",
            col_pity: "Pity",
            col_remark: "Note",
            sum_pool: "Banner",
            sum_total: "Total Pulls",
            sum_five_stars: "5★ Count",
            sum_four_stars: "4★ Count",
            sum_avg_five_star: "Avg 5★ Pulls",
            sum_fifty_fifty: "50/50 Win Rate",
            sum_current_pity: "Current Pity",
            sum_currency: "Astrite Spent",
            outcome_won: "Won 50/50",
            outcome_lost: "Lost 50/50",
            outcome_guaranteed: "Guaranteed",
            guaranteed_badge: "Guaranteed",
        },
        LocaleCode::JaJp => ExcelStrings {
            file_prefix: "鳴潮集音履歴",
            summary_sheet: "サマリー",
            col_time: "日時",
            col_name: "名前",
            col_type: "種別",
            col_rank: "レア度",
            col_total: "累計",
            col_pity: "天井カウント",
            col_remark: "備考",
            sum_pool: "集音種別",
            sum_total: "合計回数",
            sum_five_stars: "★5 数",
            sum_four_stars: "★4 数",
            sum_avg_five_star: "★5 平均回数",
            sum_fifty_fifty: "すり抜け回避率",
            sum_current_pity: "現在カウント",
            sum_currency: "消費星声",
            outcome_won: "ピックアップ",
            outcome_lost: "すり抜け",
            outcome_guaranteed: "確定天井",
            guaranteed_badge: "次回確定",
        },
        LocaleCode::KoKr => ExcelStrings {
            file_prefix: "명조_튜닝기록",
            summary_sheet: "요약 통계",
            col_time: "시간",
            col_name: "이름",
            col_type: "유형",
            col_rank: "등급",
            col_total: "누적 횟수",
            col_pity: "스택",
            col_remark: "비고",
            sum_pool: "튜닝 배너",
            sum_total: "총 횟수",
            sum_five_stars: "5★ 개수",
            sum_four_stars: "4★ 개수",
            sum_avg_five_star: "평균 5★ 스택",
            sum_fifty_fifty: "픽업 성공률",
            sum_current_pity: "현재 스택",
            sum_currency: "소모 별의 소리",
            outcome_won: "반천 성공",
            outcome_lost: "픽뚫",
            outcome_guaranteed: "확정 천장",
            guaranteed_badge: "다음 확정",
        },
    }
}

pub fn format_outcome(outcome: Option<FiftyFiftyOutcome>, locale: LocaleCode) -> &'static str {
    let s = excel_strings(locale);
    match outcome {
        Some(FiftyFiftyOutcome::Won) => s.outcome_won,
        Some(FiftyFiftyOutcome::Lost) => s.outcome_lost,
        Some(FiftyFiftyOutcome::Guaranteed) => s.outcome_guaranteed,
        _ => "",
    }
}

pub struct BackendMessages {
    pub pick_log_title: &'static str,
    pub pick_sync_folder_title: &'static str,
    pub save_excel_title: &'static str,
    pub save_json_title: &'static str,
    pub save_image_title: &'static str,
    pub import_json_title: &'static str,
    pub locating_log: &'static str,
    pub cloud_window_title: &'static str,
    pub cloud_banner_text: &'static str,
    pub cloud_window_opened: &'static str,
    pub cloud_cancelled: &'static str,
    pub merging_records: &'static str,
    pub sync_complete: &'static str,
    pub no_log_found: &'static str,
    pub no_url_in_log: &'static str,
    pub invalid_convene_url: &'static str,
    pub no_saved_url: &'static str,
    pub account_not_found: &'static str,
    pub no_records_to_export: &'static str,
    pub api_invalid_response: &'static str,
    pub api_expired_hint: &'static str,
    pub unsupported_json_format: &'static str,
    pub invalid_backup_file: &'static str,
    pub invalid_image_data: &'static str,
    pub fetch_aborted: &'static str,
    pub sync_folder_not_configured: &'static str,
    pub sync_folder_missing: &'static str,
}

pub fn backend_messages(locale: LocaleCode) -> BackendMessages {
    match locale {
        LocaleCode::ZhCn => BackendMessages {
            pick_log_title: "选择鸣潮 Client.log 文件",
            pick_sync_folder_title: "选择同步备份文件夹（如 OneDrive / Google Drive / iCloud）",
            save_excel_title: "保存鸣潮唤取记录 Excel",
            save_json_title: "保存唤取记录 JSON",
            save_image_title: "保存鸣潮分享长图 PNG",
            import_json_title: "导入唤取记录 JSON（原生备份或 WuWa Tracker）",
            locating_log: "正在定位游戏日志 Client.log...",
            cloud_window_title: "云鸣潮 — 自动获取唤取记录链接",
            cloud_banner_text: "请登录云鸣潮后打开「工具 → 唤取记录」，软件将自动捕获链接并关闭此窗口",
            cloud_window_opened: "已打开云鸣潮窗口，请登录后打开「工具 → 唤取记录」...",
            cloud_cancelled: "已取消云鸣潮窗口提取",
            merging_records: "正在增量合并本地历史记录...",
            sync_complete: "同步完成",
            no_log_found: "未自动找到 Client.log，请手动选择文件、拖入日志，或使用云鸣潮/粘贴链接获取。",
            no_url_in_log: "日志中未找到唤取记录链接，请先在游戏内打开「唤取 → 唤取记录」页面后再试。",
            invalid_convene_url: "无效的唤取记录链接，请检查是否完整复制。",
            no_saved_url: "当前账号暂无已缓存的唤取链接，请点击「获取记录」重新提取。",
            account_not_found: "未找到当前账号数据。",
            no_records_to_export: "当前账号暂无可导出的抽卡记录。",
            api_invalid_response: "官方接口返回格式异常。",
            api_expired_hint: "唤取记录链接已失效，请重新在游戏内打开「唤取记录」页面后再试。",
            unsupported_json_format: "无法识别的 JSON 格式，请导入本工具备份文件或 WuWa Tracker 导出的 JSON。",
            invalid_backup_file: "无效或已损坏的备份文件。",
            invalid_image_data: "无效的 PNG 图片数据。",
            fetch_aborted: "已取消拉取",
            sync_folder_not_configured: "尚未设置同步备份文件夹。",
            sync_folder_missing: "所选同步备份文件夹不存在或无法访问，请重新选择。",
        },
        LocaleCode::ZhTw => BackendMessages {
            pick_log_title: "選擇鳴潮 Client.log 檔案",
            pick_sync_folder_title: "選擇同步備份資料夾（如 OneDrive / Google Drive / iCloud）",
            save_excel_title: "儲存鳴潮喚取記錄 Excel",
            save_json_title: "儲存喚取記錄 JSON",
            save_image_title: "儲存鳴潮分享長圖 PNG",
            import_json_title: "匯入喚取記錄 JSON（原生備份或 WuWa Tracker）",
            locating_log: "正在定位遊戲日誌 Client.log...",
            cloud_window_title: "雲鳴潮 — 自動擷取喚取記錄連結",
            cloud_banner_text: "請登入雲鳴潮後開啟「工具 → 喚取記錄」，軟體將自動擷取連結並關閉此視窗",
            cloud_window_opened: "已開啟雲鳴潮視窗，請登入後開啟「工具 → 喚取記錄」...",
            cloud_cancelled: "已取消雲鳴潮視窗擷取",
            merging_records: "正在增量合併本機歷史記錄...",
            sync_complete: "同步完成",
            no_log_found: "未自動找到 Client.log，請手動選擇檔案、拖入日誌，或使用雲鳴潮／貼上連結取得。",
            no_url_in_log: "日誌中未找到喚取記錄連結，請先在遊戲內開啟「喚取 → 喚取記錄」頁面後再試。",
            invalid_convene_url: "無效的喚取記錄連結，請確認是否完整複製。",
            no_saved_url: "目前帳號尚無快取的喚取連結，請點擊「取得記錄」重新擷取。",
            account_not_found: "找不到目前帳號資料。",
            no_records_to_export: "目前帳號尚無可匯出的抽卡記錄。",
            api_invalid_response: "官方介面回傳格式異常。",
            api_expired_hint: "喚取記錄連結已過期，請重新在遊戲內開啟「喚取記錄」頁面後再試。",
            unsupported_json_format: "無法辨識的 JSON 格式，請匯入本工具備份檔或 WuWa Tracker 匯出的 JSON。",
            invalid_backup_file: "無效或已損壞的備份檔案。",
            invalid_image_data: "無效的 PNG 圖片資料。",
            fetch_aborted: "已取消拉取",
            sync_folder_not_configured: "尚未設定同步備份資料夾。",
            sync_folder_missing: "所選同步備份資料夾不存在或無法存取，請重新選擇。",
        },
        LocaleCode::EnUs => BackendMessages {
            pick_log_title: "Select Wuthering Waves Client.log",
            pick_sync_folder_title: "Select Synced Backup Folder (OneDrive / Google Drive / iCloud)",
            save_excel_title: "Export Wuthering Waves Convene Excel",
            save_json_title: "Export Convene History JSON",
            save_image_title: "Save Convene Share Card PNG",
            import_json_title: "Import Convene JSON (Native Backup or WuWa Tracker)",
            locating_log: "Locating Client.log...",
            cloud_window_title: "Cloud WuWa — Auto-capture Convene URL",
            cloud_banner_text: "Sign in to Cloud WuWa and open Tools -> Convene History. This window will close automatically once captured.",
            cloud_window_opened: "Cloud WuWa window opened. Sign in and open Tools -> Convene History...",
            cloud_cancelled: "Cloud WuWa capture cancelled",
            merging_records: "Merging new records with local history...",
            sync_complete: "Sync complete",
            no_log_found: "Client.log not found automatically. Select the file manually, drag & drop it, or use Cloud WuWa / Paste URL.",
            no_url_in_log: "No convene URL found in Client.log. Open Convene -> Convene History in-game first and try again.",
            invalid_convene_url: "Invalid convene URL. Please make sure the entire URL was copied.",
            no_saved_url: "No cached convene URL for this UID yet. Click Fetch History to capture a fresh link.",
            account_not_found: "Account data not found.",
            no_records_to_export: "No convene records available to export for this account.",
            api_invalid_response: "Unexpected response payload from official Kuro API.",
            api_expired_hint: "Convene link has expired. Re-open Convene History in-game and try again.",
            unsupported_json_format: "Unrecognized JSON format. Please import a native backup or WuWa Tracker JSON file.",
            invalid_backup_file: "Invalid or corrupted backup file.",
            invalid_image_data: "Invalid PNG image payload.",
            fetch_aborted: "Fetch aborted",
            sync_folder_not_configured: "No synced backup folder is configured yet.",
            sync_folder_missing: "The synced backup folder does not exist or is inaccessible. Please choose it again.",
        },
        LocaleCode::JaJp => BackendMessages {
            pick_log_title: "鳴潮 Client.log を選択",
            pick_sync_folder_title: "同期バックアップフォルダを選択（OneDrive / Google Drive / iCloud）",
            save_excel_title: "鳴潮集音履歴を Excel で保存",
            save_json_title: "集音履歴を JSON で保存",
            save_image_title: "共有用ロング画像 PNG を保存",
            import_json_title: "集音履歴 JSON をインポート（バックアップ / WuWa Tracker）",
            locating_log: "ゲームログ Client.log を検索中...",
            cloud_window_title: "雲・鳴潮 — 集音履歴URL自動取得",
            cloud_banner_text: "雲・鳴潮にログイン後「ツール → 集音履歴」を開くと自動でURLを取得してウィンドウを閉じます",
            cloud_window_opened: "雲・鳴潮ウィンドウを開きました。ログインして集音履歴を開いてください...",
            cloud_cancelled: "雲・鳴潮からの取得をキャンセルしました",
            merging_records: "ローカル履歴と差分マージ中...",
            sync_complete: "同期完了",
            no_log_found: "Client.log が自動検出されませんでした。手動選択・ドラッグ＆ドロップ・URL貼り付けをご利用ください。",
            no_url_in_log: "ログ内に集音履歴URLが見つかりません。先にゲーム内で「集音 → 集音履歴」を開いてから再試行してください。",
            invalid_convene_url: "無効な集音履歴URLです。URL全体が正しくコピーされているか確認してください。",
            no_saved_url: "このUIDの保存済みURLがありません。「履歴を取得」から再取得してください。",
            account_not_found: "アカウントデータが見つかりません。",
            no_records_to_export: "エクスポート可能な集音履歴がありません。",
            api_invalid_response: "公式APIから不正なレスポンスを受信しました。",
            api_expired_hint: "集音履歴URLの有効期限が切れています。ゲーム内で集音履歴を再度開いてからお試しください。",
            unsupported_json_format: "未対応のJSON形式です。本ツールのバックアップまたは WuWa Tracker のJSONを選択してください。",
            invalid_backup_file: "無効または破損したバックアップファイルです。",
            invalid_image_data: "無効な PNG 画像データです。",
            fetch_aborted: "取得をキャンセルしました",
            sync_folder_not_configured: "同期バックアップフォルダが設定されていません。",
            sync_folder_missing: "選択された同期フォルダが存在しないかアクセスできません。再選択してください。",
        },
        LocaleCode::KoKr => BackendMessages {
            pick_log_title: "명조 Client.log 파일 선택",
            pick_sync_folder_title: "동기화 백업 폴더 선택 (OneDrive / Google Drive / iCloud)",
            save_excel_title: "명조 튜닝 기록 Excel 저장",
            save_json_title: "튜닝 기록 JSON 저장",
            save_image_title: "공유용 긴 이미지 PNG 저장",
            import_json_title: "튜닝 기록 JSON 가져오기 (기본 백업 또는 WuWa Tracker)",
            locating_log: "게임 로그 Client.log 탐색 중...",
            cloud_window_title: "클라우드 명조 — 튜닝 기록 링크 자동 추출",
            cloud_banner_text: "클라우드 명조에 로그인 후 「도구 → 튜닝 기록」을 열면 링크를 자동 감지하고 창을 닫습니다",
            cloud_window_opened: "클라우드 명조 창을 열었습니다. 로그인 후 튜닝 기록을 열어주세요...",
            cloud_cancelled: "클라우드 명조 링크 추출이 취소되었습니다",
            merging_records: "로컬 기록과 증분 병합 중...",
            sync_complete: "동기화 완료",
            no_log_found: "Client.log를 자동으로 찾지 못했습니다. 직접 선택하거나 드래그 앤 드롭, 또는 URL 붙여넣기를 이용하세요.",
            no_url_in_log: "로그에서 튜닝 기록 링크를 찾지 못했습니다. 게임 내에서 「튜닝 → 튜닝 기록」을 먼저 열어주세요.",
            invalid_convene_url: "유효하지 않은 튜닝 기록 링크입니다. 전체 링크가 복사되었는지 확인하세요.",
            no_saved_url: "저장된 튜닝 링크가 없습니다. 「기록 가져오기」로 새 링크를 추출하세요.",
            account_not_found: "계정 데이터를 찾을 수 없습니다.",
            no_records_to_export: "내보낼 튜닝 기록이 없습니다.",
            api_invalid_response: "공식 API 응답 형식이 올바르지 않습니다.",
            api_expired_hint: "튜닝 링크가 만료되었습니다. 게임 내에서 튜닝 기록을 다시 연 뒤 시도해 주세요.",
            unsupported_json_format: "지원하지 않는 JSON 형식입니다. 기본 백업 파일 또는 WuWa Tracker JSON을 가져와 주세요.",
            invalid_backup_file: "유효하지 않거나 손상된 백업 파일입니다.",
            invalid_image_data: "유효하지 않은 PNG 이미지 데이터입니다.",
            fetch_aborted: "불러오기가 취소되었습니다",
            sync_folder_not_configured: "동기화 백업 폴더가 아직 설정되지 않았습니다.",
            sync_folder_missing: "설정한 동기화 폴더가 없거나 접근할 수 없습니다. 다시 선택해 주세요.",
        },
    }
}

pub fn msg_decoding_log(locale: LocaleCode, filename: &str) -> String {
    match locale {
        LocaleCode::ZhCn => format!("正在解析并解密 {filename}..."),
        LocaleCode::ZhTw => format!("正在解析並解密 {filename}..."),
        LocaleCode::EnUs => format!("Decoding {filename}..."),
        LocaleCode::JaJp => format!("{filename} を解析・復号中..."),
        LocaleCode::KoKr => format!("{filename} 분석 및 복호화 중..."),
    }
}

pub fn msg_fetching_pool(
    locale: LocaleCode,
    index: usize,
    total: usize,
    pool_name: &str,
) -> String {
    match locale {
        LocaleCode::ZhCn => format!("正在拉取 ({index}/{total})：{pool_name}"),
        LocaleCode::ZhTw => format!("正在拉取 ({index}/{total})：{pool_name}"),
        LocaleCode::EnUs => format!("Fetching ({index}/{total}): {pool_name}"),
        LocaleCode::JaJp => format!("取得中 ({index}/{total}): {pool_name}"),
        LocaleCode::KoKr => format!("불러오는 중 ({index}/{total}): {pool_name}"),
    }
}

pub fn msg_missing_url_params(locale: LocaleCode, fields: &str) -> String {
    match locale {
        LocaleCode::ZhCn => format!("唤取记录链接缺少必要参数：{fields}"),
        LocaleCode::ZhTw => format!("喚取記錄連結缺少必要參數：{fields}"),
        LocaleCode::EnUs => format!("Convene URL is missing required parameters: {fields}"),
        LocaleCode::JaJp => format!("集音履歴URLに必要なパラメータが不足しています: {fields}"),
        LocaleCode::KoKr => format!("튜닝 기록 링크에 필수 파라미터가 누락되었습니다: {fields}"),
    }
}

pub fn msg_api_error(locale: LocaleCode, code: i64, api_message: &str) -> String {
    let m = backend_messages(locale);
    let hint = if code == -1 { m.api_expired_hint } else { "" };
    let detail = if api_message.is_empty() {
        String::new()
    } else {
        format!(" ({api_message})")
    };
    let prefix = match locale {
        LocaleCode::ZhCn => format!("API 错误码 {code}{detail}"),
        LocaleCode::ZhTw => format!("API 錯誤碼 {code}{detail}"),
        LocaleCode::EnUs => format!("API error {code}{detail}"),
        LocaleCode::JaJp => format!("APIエラー {code}{detail}"),
        LocaleCode::KoKr => format!("API 오류 {code}{detail}"),
    };
    if hint.is_empty() {
        prefix
    } else {
        format!("{prefix} - {hint}")
    }
}

pub fn msg_invalid_timestamp(locale: LocaleCode, ts: &str) -> String {
    match locale {
        LocaleCode::ZhCn => format!("无效的时间格式：{ts}"),
        LocaleCode::ZhTw => format!("無效的時間格式：{ts}"),
        LocaleCode::EnUs => format!("Invalid timestamp: {ts}"),
        LocaleCode::JaJp => format!("無効な日時形式です: {ts}"),
        LocaleCode::KoKr => format!("잘못된 시간 형식입니다: {ts}"),
    }
}
