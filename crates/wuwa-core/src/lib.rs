pub mod catalog;
pub mod config;
pub mod excel_export;
pub mod fetcher;
pub mod i18n;
pub mod json_export;
pub mod log_decoder;
pub mod log_locator;
pub mod merge;
pub mod metadata;
pub mod stats;
pub mod storage;
pub mod types;
pub mod wuwa_tracker;

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use tempfile::TempDir;

    use crate::config::{find_pool_config, wuwa_pools};
    use crate::excel_export::create_excel_buffer;
    use crate::i18n::{localize_resource_type, parse_locale_tag};
    use crate::json_export::{
        LEGACY_SCHEMA_V1, NATIVE_SCHEMA_V1, create_native_backup_bundle,
        create_wuwa_tracker_export_json, import_json_string_into_storage,
    };
    use crate::log_decoder::{
        decode_client_log_xor, encode_client_log_xor_for_test, extract_convene_url_from_log_buffer,
        parse_convene_url,
    };
    use crate::merge::{
        merge_backup_records, merge_incremental_records, synthetic_resource_id_for_name,
    };
    use crate::stats::{compute_account_stats, compute_pool_stats};
    use crate::storage::LocalStorage;
    use crate::types::{
        AccountData, FiftyFiftyOutcome, GachaRecord, ImportFormat, LocaleCode, ServerRegion,
    };
    use crate::wuwa_tracker::{
        WuwaTrackerExport, WuwaTrackerPull, parse_wuwa_tracker_json, server_cst_to_utc_iso,
        utc_iso_to_server_cst,
    };

    const SAMPLE_CN_URL: &str = "https://aki-gm-resources.aki-game.com/aki/gacha/index.html#/record?svr_id=76402e5b20be2c39f095a152090afddc&player_id=106485288&lang=zh-Hans&gacha_id=100020&gacha_type=1&svr_area=cn&record_id=d005be7f62c13f7aa7728b1234567890&resources_id=6b7f3668e503425f92f6482b12345678";
    const SAMPLE_GLOBAL_URL: &str = "https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=591d6af3a3090d8ea00d8f86cf6d7501&player_id=501234567&lang=en&gacha_id=100020&gacha_type=1&svr_area=global&record_id=abcdef0123456789abcdef0123456789&resources_id=99887766554433221100aabbccddeeff";

    fn rec(time: &str, resource_id: i64, quality_level: u8, name: &str, pool: &str) -> GachaRecord {
        GachaRecord {
            card_pool_type: pool.to_string(),
            resource_id,
            quality_level,
            resource_type: if resource_id < 100_000 {
                "角色".to_string()
            } else {
                "武器".to_string()
            },
            name: name.to_string(),
            count: 1,
            time: time.to_string(),
        }
    }

    #[test]
    fn decodes_v34_xor_client_log_with_and_without_bom() {
        let log_line = format!(
            "[2026.05.21-10.39.03:123][0]LogWebView: OpenWebView sdkJson={{\"url\":\"{}\"}}",
            SAMPLE_CN_URL.replace('&', "\\u0026")
        );

        let with_bom = encode_client_log_xor_for_test(&log_line, true);
        assert_eq!(decode_client_log_xor(&with_bom), log_line);
        assert_eq!(
            extract_convene_url_from_log_buffer(&with_bom).as_deref(),
            Some(SAMPLE_CN_URL)
        );

        let without_bom = encode_client_log_xor_for_test(&log_line, false);
        assert_eq!(decode_client_log_xor(&without_bom), log_line);
        assert_eq!(
            extract_convene_url_from_log_buffer(&without_bom).as_deref(),
            Some(SAMPLE_CN_URL)
        );
    }

    #[test]
    fn picks_newest_openwebview_url_and_parses_cn_and_global() {
        let older = SAMPLE_CN_URL.replace("106485288", "100000001");
        let combined = format!(
            "[2026.05.20-08.00.00:000] OpenWebView sdkJson={{\"url\":\"{older}\"}}\n\
             [2026.05.21-12.00.00:000] OpenWebView sdkJson={{\"url\":\"{SAMPLE_CN_URL}\"}}"
        );
        let extracted = extract_convene_url_from_log_buffer(combined.as_bytes()).unwrap();
        assert_eq!(extracted, SAMPLE_CN_URL);

        let cn_cred = parse_convene_url(SAMPLE_CN_URL, LocaleCode::ZhCn).unwrap();
        assert_eq!(cn_cred.player_id, "106485288");
        assert_eq!(cn_cred.server_region, ServerRegion::Cn);

        let global_cred = parse_convene_url(SAMPLE_GLOBAL_URL, LocaleCode::EnUs).unwrap();
        assert_eq!(global_cred.player_id, "501234567");
        assert_eq!(global_cred.server_region, ServerRegion::Global);
        assert_eq!(global_cred.language_code, "en");
    }

    #[test]
    fn cloud_wuwa_hash_params_override_outer_query() {
        let cloud_url = "https://aki-gm-resources.aki-game.com/aki/gacha/index.html?lang=en&player_id=999#/record?svr_id=srv1&player_id=106485288&lang=zh-Hans&record_id=rec1&resources_id=res1";
        let cred = parse_convene_url(cloud_url, LocaleCode::ZhCn).unwrap();
        assert_eq!(cred.player_id, "106485288");
        assert_eq!(cred.language_code, "zh-Hans");
        assert_eq!(cred.server_region, ServerRegion::Cn);
    }

    #[test]
    fn incremental_merge_preserves_duplicate_3_star_weapons_in_same_10_pull() {
        let existing = vec![
            rec("2026-05-20 12:00:00", 21010013, 3, "远行者长刃", "1"),
            rec("2026-05-20 12:00:00", 21010013, 3, "远行者长刃", "1"),
            rec("2026-05-20 12:00:00", 21020013, 3, "源能迅刀", "1"),
        ];
        let fresh = vec![
            rec("2026-05-21 15:00:00", 1211, 5, "达妮娅", "1"),
            rec("2026-05-20 12:00:00", 21010013, 3, "远行者长刃", "1"),
            rec("2026-05-20 12:00:00", 21010013, 3, "远行者长刃", "1"),
            rec("2026-05-20 12:00:00", 21020013, 3, "源能迅刀", "1"),
        ];

        let res = merge_incremental_records(&fresh, &existing);
        assert_eq!(res.added_count, 1);
        assert!(!res.has_gap);
        assert_eq!(res.merged.len(), 4);
    }

    #[test]
    fn incremental_merge_is_language_agnostic_and_detects_180_day_gap() {
        let existing_zh = vec![
            rec("2025-10-01 10:00:00", 1503, 5, "维里奈", "1"),
            rec("2025-10-01 10:00:00", 21010013, 3, "远行者长刃", "1"),
        ];
        let fresh_en = vec![
            rec("2025-10-02 10:00:00", 1211, 5, "Denia", "1"),
            rec("2025-10-01 10:00:00", 1503, 5, "Verina", "1"),
            rec(
                "2025-10-01 10:00:00",
                21010013,
                3,
                "Broadblade of Voyager",
                "1",
            ),
        ];
        let aligned = merge_incremental_records(&fresh_en, &existing_zh);
        assert_eq!(aligned.added_count, 1);
        assert!(!aligned.has_gap);
        assert_eq!(aligned.merged.len(), 3);

        let far_newer = vec![rec("2026-06-01 10:00:00", 1211, 5, "达妮娅", "1")];
        let gapped = merge_incremental_records(&far_newer, &existing_zh);
        assert!(gapped.has_gap);
        assert_eq!(gapped.merged.len(), 3);
    }

    #[test]
    fn backup_merge_heals_synthetic_ids() {
        let syn_id = synthetic_resource_id_for_name("Verina");
        assert!(syn_id < 0);
        let local = vec![rec("2026-05-01 10:00:00", syn_id, 5, "Verina", "1")];
        let incoming = vec![rec("2026-05-01 10:00:00", 1503, 5, "Verina", "1")];
        let res = merge_backup_records(&local, &incoming);
        assert_eq!(res.merged.len(), 1);
        assert_eq!(res.merged[0].resource_id, 1503);
    }

    #[test]
    fn stats_excludes_guaranteed_from_50_50_denominator_and_resets_4_star_pity_on_5_star() {
        let pool1 = find_pool_config("1").unwrap();
        // Chronological: 3* -> 5* Verina (lost) -> 3* -> 5* Limited (guaranteed) -> 5* Limited (won) -> 3*
        let newest_first = vec![
            rec("2026-05-06 10:00:00", 21010013, 3, "三星武器", "1"),
            rec("2026-05-05 10:00:00", 1211, 5, "达妮娅", "1"),
            rec("2026-05-04 10:00:00", 1211, 5, "达妮娅", "1"),
            rec("2026-05-03 10:00:00", 21010013, 3, "三星武器", "1"),
            rec("2026-05-02 10:00:00", 1503, 5, "维里奈", "1"),
            rec("2026-05-01 10:00:00", 21010013, 3, "三星武器", "1"),
        ];

        let stats = compute_pool_stats(&newest_first, &pool1);
        assert_eq!(stats.five_star_count, 3);
        assert_eq!(stats.fifty_fifty_wins, 1);
        assert_eq!(stats.fifty_fifty_losses, 1);
        assert!((stats.fifty_fifty_win_rate.unwrap() - 0.5).abs() < 1e-9);
        assert_eq!(stats.five_star_history[0].outcome, FiftyFiftyOutcome::Lost);
        assert_eq!(
            stats.five_star_history[1].outcome,
            FiftyFiftyOutcome::Guaranteed
        );
        assert_eq!(stats.five_star_history[2].outcome, FiftyFiftyOutcome::Won);
        assert_eq!(stats.pity5, 1);
        assert_eq!(stats.pity4, 1);
        assert!(!stats.is_next_guaranteed);
    }

    #[test]
    fn wuwa_tracker_converts_utc_and_cst_bidirectionally() {
        assert_eq!(
            utc_iso_to_server_cst("2026-05-21T02:39:03.000Z", LocaleCode::EnUs).unwrap(),
            "2026-05-21 10:39:03"
        );
        assert_eq!(
            server_cst_to_utc_iso("2026-05-21 10:39:03", LocaleCode::EnUs).unwrap(),
            "2026-05-21T02:39:03.000Z"
        );

        let wt = WuwaTrackerExport {
            player_id: "501234567".to_string(),
            pulls: vec![
                WuwaTrackerPull {
                    card_pool_type: 1,
                    resource_id: Some(1503),
                    quality_level: 5,
                    name: "Verina".to_string(),
                    time: "2026-05-20T02:39:03.000Z".to_string(),
                    resource_type: Some("Resonators".to_string()),
                    count: Some(1),
                },
                WuwaTrackerPull {
                    card_pool_type: 1,
                    resource_id: None,
                    quality_level: 5,
                    name: "Verina".to_string(),
                    time: "2026-05-21T02:39:03.000Z".to_string(),
                    resource_type: None,
                    count: None,
                },
            ],
        };
        let acc = parse_wuwa_tracker_json(&wt, LocaleCode::EnUs).unwrap();
        assert_eq!(acc.server_region, ServerRegion::Global);
        let pool1 = &acc.pools["1"];
        assert_eq!(pool1.len(), 2);
        // Backfilled resourceId from same-file name map & reversed to newest-first
        assert_eq!(pool1[0].time, "2026-05-21 10:39:03");
        assert_eq!(pool1[0].resource_id, 1503);
    }

    #[test]
    fn storage_json_backup_and_5_locale_excel_export_work_end_to_end() {
        assert_eq!(wuwa_pools().len(), 13);

        let tmp1 = TempDir::new().unwrap();
        let storage1 = LocalStorage::new(tmp1.path());
        let mut pools = BTreeMap::new();
        pools.insert(
            "1".to_string(),
            vec![
                rec("2026-05-21 10:39:03", 1211, 5, "达妮娅", "1"),
                rec("2026-05-20 10:39:03", 1503, 5, "维里奈", "1"),
            ],
        );
        pools.insert(
            "2".to_string(),
            vec![rec("2026-05-22 10:39:03", 21010095, 5, "限定专武", "2")],
        );
        let sample = AccountData {
            schema_version: 1,
            game_id: "wuwa".to_string(),
            uid: "106485288".to_string(),
            server_region: ServerRegion::Cn,
            lang: "zh-Hans".to_string(),
            updated_at: "2026-06-01T10:00:00.000Z".to_string(),
            pools,
        };

        storage1.save_account(&sample).unwrap();
        let listed = storage1.list_accounts().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].total_pulls, 3);

        // Native bundle export & import
        let bundle = create_native_backup_bundle(vec![sample.clone()], "2.0.0");
        assert_eq!(bundle.schema, NATIVE_SCHEMA_V1);
        let bundle_json = serde_json::to_string(&bundle).unwrap();

        let tmp2 = TempDir::new().unwrap();
        let storage2 = LocalStorage::new(tmp2.path());
        let imported =
            import_json_string_into_storage(&bundle_json, &storage2, LocaleCode::ZhCn).unwrap();
        assert_eq!(imported.format, ImportFormat::Native);
        assert_eq!(imported.added_count, 3);

        // Legacy kuro-gacha-export-v1 schema remains compatible
        let mut legacy_bundle = bundle.clone();
        legacy_bundle.schema = LEGACY_SCHEMA_V1.to_string();
        let legacy_json = serde_json::to_string(&legacy_bundle).unwrap();
        let tmp3 = TempDir::new().unwrap();
        let storage3 = LocalStorage::new(tmp3.path());
        let imported_legacy =
            import_json_string_into_storage(&legacy_json, &storage3, LocaleCode::JaJp).unwrap();
        assert_eq!(imported_legacy.format, ImportFormat::Native);
        assert_eq!(imported_legacy.added_count, 3);

        // WuWa Tracker round-trip
        let wt_json = create_wuwa_tracker_export_json(&sample, LocaleCode::EnUs).unwrap();
        let tmp4 = TempDir::new().unwrap();
        let storage4 = LocalStorage::new(tmp4.path());
        let imported_wt =
            import_json_string_into_storage(&wt_json, &storage4, LocaleCode::KoKr).unwrap();
        assert_eq!(imported_wt.format, ImportFormat::WuwaTracker);
        assert_eq!(imported_wt.added_count, 3);

        // Delete backs up account
        storage1.delete_account("106485288").unwrap();
        assert!(storage1.list_accounts().unwrap().is_empty());
        let backups: Vec<_> = std::fs::read_dir(tmp1.path().join("backups/wuwa"))
            .unwrap()
            .flatten()
            .collect();
        assert!(!backups.is_empty());

        // Account stats & 5-language Excel generation (valid ZIP PK header)
        let overview = compute_account_stats(&sample);
        assert_eq!(overview.total_pulls, 3);
        for locale in [
            LocaleCode::ZhCn,
            LocaleCode::ZhTw,
            LocaleCode::EnUs,
            LocaleCode::JaJp,
            LocaleCode::KoKr,
        ] {
            let xlsx = create_excel_buffer(&sample, locale).unwrap();
            assert!(xlsx.len() > 1000);
            assert_eq!(&xlsx[0..2], b"PK");
        }
    }

    #[test]
    fn i18n_locale_detection_and_type_localization_cover_all_5_languages() {
        assert_eq!(parse_locale_tag("zh-CN"), LocaleCode::ZhCn);
        assert_eq!(parse_locale_tag("zh-Hans-CN"), LocaleCode::ZhCn);
        assert_eq!(parse_locale_tag("zh-TW"), LocaleCode::ZhTw);
        assert_eq!(parse_locale_tag("zh_HK"), LocaleCode::ZhTw);
        assert_eq!(parse_locale_tag("ja-JP"), LocaleCode::JaJp);
        assert_eq!(parse_locale_tag("ko_KR"), LocaleCode::KoKr);
        assert_eq!(parse_locale_tag("fr-FR"), LocaleCode::EnUs);

        assert_eq!(
            localize_resource_type(1503, "角色", LocaleCode::JaJp),
            "共鳴者"
        );
        assert_eq!(
            localize_resource_type(1503, "Resonators", LocaleCode::KoKr),
            "공명자"
        );
        assert_eq!(
            localize_resource_type(21010013, "武器", LocaleCode::EnUs),
            "Weapon"
        );
    }

    #[test]
    fn icon_catalog_parses_official_kurobbs_nanoka_encore_and_caches_locally() {
        use crate::catalog::{
            IconCache, bytes_to_data_uri, detect_image_format, is_safe_nanoka_version,
            nanoka_icon_url, normalize_encore_resource_url, parse_encore_character_list,
            parse_encore_weapon_list, parse_kurobbs_wiki_page, parse_nanoka_resource_map,
            resolve_encore_icon_url,
        };

        // Tier 1: Official KuroBBS Wiki API response
        let kuro_json = r#"{
            "code": 200,
            "data": {
                "results": {
                    "pages": 2,
                    "records": [
                        {
                            "name": "今汐",
                            "content": {
                                "contentUrl": "https://prod-alicdn-community.kurobbs.com/forum/jinhsi.png"
                            }
                        },
                        {
                            "name": "守岸人",
                            "content": {
                                "contentUrl": "https://prod-alicdn-community.kurobbs.com/forum/shorekeeper.png"
                            }
                        }
                    ]
                }
            }
        }"#;
        let (kuro_map, pages) = parse_kurobbs_wiki_page(kuro_json);
        assert_eq!(pages, 2);
        assert_eq!(
            kuro_map.get("今汐").map(String::as_str),
            Some("https://prod-alicdn-community.kurobbs.com/forum/jinhsi.png")
        );
        assert_eq!(
            kuro_map.get("守岸人").map(String::as_str),
            Some("https://prod-alicdn-community.kurobbs.com/forum/shorekeeper.png")
        );

        // Tier 2: Official Unreal client textures via Nanoka
        assert!(is_safe_nanoka_version("3.6.1+8296177"));
        assert!(!is_safe_nanoka_version("3.6/../etc"));
        assert_eq!(
            nanoka_icon_url(
                "/Game/Aki/UI/UIResources/Common/Image/IconRoleHead256/T_IconRoleHead256_24_UI.T_IconRoleHead256_24_UI"
            )
            .as_deref(),
            Some(
                "https://static.nanoka.cc/assets/ww/UIResources/Common/Image/IconRoleHead256/T_IconRoleHead256_24_UI.webp"
            )
        );
        assert!(nanoka_icon_url("/Game/Aki/UI/../secret").is_none());
        assert!(nanoka_icon_url("https://evil.example/a.webp").is_none());

        let nanoka_json = r#"{
            "1304": { "icon": "/Game/Aki/UI/UIResources/Common/Image/IconRoleHead256/T_IconRoleHead256_24_UI.T_IconRoleHead256_24_UI" },
            "21010015": { "icon": "/Game/Aki/UI/UIResources/Common/Image/IconWeapon/T_IconWeapon21010015_UI.T_IconWeapon21010015_UI" }
        }"#;
        let nanoka_map = parse_nanoka_resource_map(nanoka_json);
        assert_eq!(
            nanoka_map.get(&1304).map(String::as_str),
            Some(
                "https://static.nanoka.cc/assets/ww/UIResources/Common/Image/IconRoleHead256/T_IconRoleHead256_24_UI.webp"
            )
        );
        assert!(nanoka_map.contains_key(&21010015));

        // Tier 3: Encore fallback
        let chars_json = r#"{
            "roleList": [
                { "Id": 1503, "RoleHeadIcon": "https://api-v2.encore.moe/api/resource/Game/Aki/UI/Verina.webp" },
                { "Id": 1404, "RoleHeadIcon": "/resource/Game/Aki/UI/Jiyan.png" }
            ]
        }"#;
        let chars = parse_encore_character_list(chars_json);
        assert_eq!(
            chars.get(&1503).map(String::as_str),
            Some("https://api-v2.encore.moe/api/resource/Game/Aki/UI/Verina.webp")
        );
        assert_eq!(
            chars.get(&1404).map(String::as_str),
            Some("https://api-v2.encore.moe/resource/Game/Aki/UI/Jiyan.png")
        );

        let weapons_json = r#"{
            "weapons": [
                { "Id": 21010015, "Icon": "https://api-v2.encore.moe/resource/Game/Aki/UI/Weapon.webp" }
            ]
        }"#;
        let weapons = parse_encore_weapon_list(weapons_json);
        assert_eq!(
            weapons.get(&21010015).map(String::as_str),
            Some("https://api-v2.encore.moe/resource/Game/Aki/UI/Weapon.webp")
        );

        assert_eq!(
            resolve_encore_icon_url("resource/foo.png").as_deref(),
            Some("https://api-v2.encore.moe/resource/foo.png")
        );
        assert_eq!(
            normalize_encore_resource_url("https://api-v2.encore.moe/api/resource/Game/UI/a.webp")
                .as_deref(),
            Some("https://api-v2.encore.moe/resource/Game/UI/a.webp")
        );
        assert_eq!(
            normalize_encore_resource_url("https://api-v2.encore.moe/resource/Game/UI/a.webp"),
            None
        );

        // Magic-byte validation: accept PNG & WebP, reject HTML 404 SPA fallback
        let fake_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR";
        let fake_webp = b"RIFF\x24\x00\x00\x00WEBPVP8 ";
        let html_404 = b"<!DOCTYPE html><html><body>404 Not Found</body></html>";

        assert_eq!(detect_image_format(fake_png), Some(("image/png", "png")));
        assert_eq!(detect_image_format(fake_webp), Some(("image/webp", "webp")));
        assert_eq!(detect_image_format(html_404), None);
        assert!(
            bytes_to_data_uri(fake_png)
                .unwrap()
                .starts_with("data:image/png;base64,")
        );
        assert!(bytes_to_data_uri(html_404).is_none());

        // Disk cache write/read + corrupt HTML cleanup
        let tmp = TempDir::new().unwrap();
        let cache = IconCache::new(tmp.path());
        assert!(cache.write_cached_icon_bytes(1503, html_404).is_none());
        assert!(cache.read_cached_icon_data_uri(1503).is_none());

        let written = cache.write_cached_icon_bytes(1503, fake_webp).unwrap();
        assert!(written.starts_with("data:image/webp;base64,"));
        assert_eq!(
            cache.read_cached_icon_data_uri(1503).as_deref(),
            Some(written.as_str())
        );

        // Corrupted HTML file dropped into cache should be rejected & evicted
        let bad_path = cache.cache_dir().join("1404.png");
        std::fs::write(&bad_path, html_404).unwrap();
        assert!(cache.read_cached_icon_data_uri(1404).is_none());
        assert!(!bad_path.exists());
    }

    #[test]
    fn storage_supports_aliases_rolling_backups_manual_snapshots_and_one_click_restore() {
        use crate::types::BackupKind;

        let tmp = TempDir::new().unwrap();
        let storage = LocalStorage::new(tmp.path());

        let mut pools_v1 = BTreeMap::new();
        pools_v1.insert(
            "1".to_string(),
            vec![rec("2026-05-01 10:00:00", 1503, 5, "维里奈", "1")],
        );
        let acc_v1 = AccountData {
            schema_version: 1,
            game_id: "wuwa".to_string(),
            uid: "106485288".to_string(),
            server_region: ServerRegion::Cn,
            lang: "zh-Hans".to_string(),
            updated_at: "2026-05-01T10:00:00.000Z".to_string(),
            pools: pools_v1,
        };
        storage.save_account(&acc_v1).unwrap();
        assert!(storage.list_backups().unwrap().is_empty());

        // Set and verify account alias
        storage
            .set_account_alias("106485288", Some("国服大号".to_string()))
            .unwrap();
        let summaries = storage.list_accounts().unwrap();
        assert_eq!(summaries.len(), 1);
        assert_eq!(summaries[0].alias.as_deref(), Some("国服大号"));

        // Manual snapshot
        let manual = storage.create_manual_backup("106485288").unwrap();
        assert_eq!(manual.kind, BackupKind::Manual);
        assert_eq!(manual.total_pulls, 1);
        assert_eq!(manual.five_star_count, 1);

        // Overwriting creates a rolling auto pre-write backup
        let mut acc_v2 = acc_v1.clone();
        acc_v2
            .pools
            .get_mut("1")
            .unwrap()
            .insert(0, rec("2026-05-02 10:00:00", 1211, 5, "达妮娅", "1"));
        acc_v2.updated_at = "2026-05-02T10:00:00.000Z".to_string();
        storage.save_account(&acc_v2).unwrap();

        let backups_after_save = storage.list_backups().unwrap();
        assert!(
            backups_after_save
                .iter()
                .any(|b| b.kind == BackupKind::Auto && b.total_pulls == 1)
        );
        assert!(
            backups_after_save
                .iter()
                .any(|b| b.kind == BackupKind::Manual && b.total_pulls == 1)
        );

        // Delete creates a deleted backup snapshot
        storage.delete_account("106485288").unwrap();
        assert!(storage.list_accounts().unwrap().is_empty());
        let backups_after_delete = storage.list_backups().unwrap();
        let deleted_entry = backups_after_delete
            .iter()
            .find(|b| b.kind == BackupKind::Deleted)
            .expect("deleted backup should exist");
        assert_eq!(deleted_entry.total_pulls, 2);

        // Path traversal must be rejected
        assert!(storage.restore_backup("../config.json").is_err());
        assert!(storage.delete_backup("../config.json").is_err());

        // One-click restore brings back the deleted account with all 2 pulls
        let restored = storage.restore_backup(&deleted_entry.filename).unwrap();
        assert_eq!(restored.uid, "106485288");
        assert_eq!(restored.pools["1"].len(), 2);
        assert_eq!(storage.list_accounts().unwrap().len(), 1);

        // Delete a single backup cleanly
        storage.delete_backup(&manual.filename).unwrap();
        assert!(
            !storage
                .list_backups()
                .unwrap()
                .iter()
                .any(|b| b.filename == manual.filename)
        );
    }

    #[test]
    fn metadata_store_hot_updates_banners_extra_pools_and_rejects_stale_downgrades() {
        use crate::metadata::{
            MetadataOrigin, MetadataStore, RawBannerPhase, ResonatorRef, compare_data_versions,
            load_bundled_metadata,
        };
        use crate::types::{LocalizedText, PoolCategory, PoolConfig};

        assert!(compare_data_versions("2026.11.23.1", "2026.11.23").is_gt());
        assert!(compare_data_versions("2026.11.23.10", "2026.11.23.2").is_gt());

        let tmp = TempDir::new().unwrap();
        let store = MetadataStore::new(tmp.path());

        let (bundled, origin) = store.load_best().unwrap();
        assert_eq!(origin, MetadataOrigin::Bundled);
        assert!(bundled.resonators.len() >= 42);
        assert!(bundled.phases.len() >= 51);
        assert!(bundled.phases.iter().any(|p| p.id == "4.0-p1"));
        assert!(bundled.phases.iter().any(|p| p.id == "4.0-p2"));
        assert!(bundled.phases.iter().any(|p| p.id == "4.0-collab"));
        assert_eq!(store.effective_pools().len(), 13);

        // Install a newer v4.5 hot-update with a new Resonator, phase, extra pool #14, and standard 5★ ID
        let mut future = load_bundled_metadata().unwrap();
        future.data_version = "2099.01.01".to_string();
        future.latest_game_version = "4.5".to_string();
        future.standard_five_star_char_ids.push(1999);
        future.resonators.insert(
            "future_rover_friend".to_string(),
            ResonatorRef {
                zh: "未来共鸣者".to_string(),
                zh_tw: Some("未來共鳴者".to_string()),
                en: "Future Resonator".to_string(),
                ja: Some("未来の共鳴者".to_string()),
                ko: Some("미래 공명자".to_string()),
                resource_id: Some(1998),
            },
        );
        future.phases.push(RawBannerPhase {
            id: "4.5-p1".to_string(),
            version: "4.5".to_string(),
            phase: 1,
            kind: "phase".to_string(),
            pool_ids: vec!["1".to_string(), "2".to_string()],
            start_date: "2028-01-01".to_string(),
            end_date: "2028-01-21".to_string(),
            featured_keys: vec!["future_rover_friend".to_string()],
        });
        future.extra_pools.push(PoolConfig {
            id: "14".to_string(),
            numeric_id: 14,
            names: LocalizedText::new(
                "周年限定唤取",
                "週年限定喚取",
                "Anniversary Convene",
                "周年集音",
                "주년 튜닝",
            ),
            short_names: LocalizedText::new("周年限定", "週年限定", "Anniversary", "周年", "주년"),
            hard_pity5: 80,
            soft_pity5_start: 66,
            hard_pity4: 10,
            has_fifty_fifty: true,
            is_weapon_guaranteed_up: None,
            category: PoolCategory::Featured,
        });

        let future_bytes = serde_json::to_vec(&future).unwrap();
        let installed = store.install_metadata_bytes(&future_bytes).unwrap();
        assert!(installed.updated);
        assert_eq!(installed.origin, MetadataOrigin::LocalHotUpdate);

        // Reloading picks up hot-updated metadata, extra pool #14, and updated standard IDs
        let (reloaded, reloaded_origin) = store.load_best().unwrap();
        assert_eq!(reloaded_origin, MetadataOrigin::LocalHotUpdate);
        assert_eq!(reloaded.latest_game_version, "4.5");
        assert_eq!(store.effective_pools().len(), 14);
        assert!(store.effective_standard_five_star_ids().contains(&1999));

        // Stale downgrade must be ignored without overwriting cache
        let mut stale = load_bundled_metadata().unwrap();
        stale.data_version = "2024.01.01".to_string();
        let stale_res = store
            .install_metadata_bytes(&serde_json::to_vec(&stale).unwrap())
            .unwrap();
        assert!(!stale_res.updated);
        assert_eq!(store.load_best().unwrap().0.data_version, "2099.01.01");

        // WuWa Tracker import preserves future positive pool IDs (e.g. pool #14) instead of dropping them
        let wt = WuwaTrackerExport {
            player_id: "501234567".to_string(),
            pulls: vec![WuwaTrackerPull {
                card_pool_type: 14,
                resource_id: Some(1998),
                quality_level: 5,
                name: "Future Resonator".to_string(),
                time: "2027-01-05T02:00:00.000Z".to_string(),
                resource_type: Some("Resonators".to_string()),
                count: Some(1),
            }],
        };
        let imported = parse_wuwa_tracker_json(&wt, LocaleCode::EnUs).unwrap();
        assert_eq!(imported.pools.get("14").map(Vec::len), Some(1));
    }

    #[test]
    fn hide_uid_and_multi_device_synced_folder_backup_and_merge_work_without_conflicts() {
        use crate::storage::write_file_atomic_with_retry;
        use crate::types::SettingsPatch;

        let shared_cloud_dir = TempDir::new().unwrap();
        let dev_a_dir = TempDir::new().unwrap();
        let dev_b_dir = TempDir::new().unwrap();
        let storage_a = LocalStorage::new(dev_a_dir.path());
        let storage_b = LocalStorage::new(dev_b_dir.path());

        // Atomic write helper writes cleanly without leaving sibling .tmp files
        let atomic_target = dev_a_dir.path().join("atomic-check.json");
        write_file_atomic_with_retry(&atomic_target, br#"{"ok":true}"#).unwrap();
        assert_eq!(
            std::fs::read_to_string(&atomic_target).unwrap(),
            r#"{"ok":true}"#
        );

        // Persist hide_uid toggle through SettingsPatch
        assert!(!storage_a.load_config().unwrap().hide_uid);
        let updated_cfg = storage_a
            .update_settings(SettingsPatch {
                hide_uid: Some(true),
                ..SettingsPatch::default()
            })
            .unwrap();
        assert!(updated_cfg.hide_uid);
        assert!(storage_a.load_config().unwrap().hide_uid);

        // Configure both devices against the same synced folder
        let cloud_path = shared_cloud_dir.path().to_string_lossy().into_owned();
        let cfg_a = storage_a
            .set_sync_folder(Some(cloud_path.clone()), LocaleCode::EnUs)
            .unwrap();
        let cfg_b = storage_b
            .set_sync_folder(Some(cloud_path), LocaleCode::EnUs)
            .unwrap();
        assert!(cfg_a.device_id.is_some());
        assert!(cfg_b.device_id.is_some());
        assert_ne!(cfg_a.device_id, cfg_b.device_id);

        // Device A has pull #1 for UID 106485288
        let mut pools_a = BTreeMap::new();
        pools_a.insert(
            "1".to_string(),
            vec![rec("2026-05-01 10:00:00", 1503, 5, "维里奈", "1")],
        );
        storage_a
            .save_account(&AccountData {
                schema_version: 1,
                game_id: "wuwa".to_string(),
                uid: "106485288".to_string(),
                server_region: ServerRegion::Cn,
                lang: "zh-Hans".to_string(),
                updated_at: "2026-05-01T10:00:00.000Z".to_string(),
                pools: pools_a,
            })
            .unwrap();

        // Device B has pull #1 (overlap) + pull #2 (new) for UID 106485288 AND another account UID 501234567
        let mut pools_b1 = BTreeMap::new();
        pools_b1.insert(
            "1".to_string(),
            vec![
                rec("2026-05-02 10:00:00", 1211, 5, "达妮娅", "1"),
                rec("2026-05-01 10:00:00", 1503, 5, "维里奈", "1"),
            ],
        );
        storage_b
            .save_account(&AccountData {
                schema_version: 1,
                game_id: "wuwa".to_string(),
                uid: "106485288".to_string(),
                server_region: ServerRegion::Cn,
                lang: "zh-Hans".to_string(),
                updated_at: "2026-05-02T10:00:00.000Z".to_string(),
                pools: pools_b1,
            })
            .unwrap();
        let mut pools_b2 = BTreeMap::new();
        pools_b2.insert(
            "2".to_string(),
            vec![rec("2026-05-03 10:00:00", 21010015, 5, "苍鳞千嶂", "2")],
        );
        storage_b
            .save_account(&AccountData {
                schema_version: 1,
                game_id: "wuwa".to_string(),
                uid: "501234567".to_string(),
                server_region: ServerRegion::Global,
                lang: "en".to_string(),
                updated_at: "2026-05-03T10:00:00.000Z".to_string(),
                pools: pools_b2,
            })
            .unwrap();

        // Both devices write distinct compact JSON files without clobbering each other
        let sync_a = storage_a.sync_to_folder("2.0.0", LocaleCode::EnUs).unwrap();
        let sync_b = storage_b.sync_to_folder("2.0.0", LocaleCode::EnUs).unwrap();
        assert_ne!(sync_a.file_path, sync_b.file_path);
        assert_eq!(sync_a.account_count, 1);
        assert_eq!(sync_b.account_count, 2);
        let raw_a = std::fs::read_to_string(&sync_a.file_path).unwrap();
        assert!(!raw_a.contains('\n'), "sync backup should use compact JSON");

        // Drop an unrelated JSON file in the same shared folder; merge must ignore it gracefully
        std::fs::write(
            shared_cloud_dir.path().join("unrelated-notes.json"),
            r#"{"hello":"world"}"#,
        )
        .unwrap();

        // Device A merges from synced folder -> receives Device B's new pull & second UID while keeping current_uid
        let merged = storage_a.merge_from_sync_folder(LocaleCode::EnUs).unwrap();
        assert_eq!(merged.files_scanned, 2);
        assert_eq!(merged.files_merged, 1);
        assert_eq!(merged.added_count, 2);
        assert_eq!(merged.duplicate_count, 1);
        assert_eq!(
            merged.imported_uids,
            vec!["106485288".to_string(), "501234567".to_string()]
        );

        let acc_a = storage_a.load_account("106485288").unwrap().unwrap();
        assert_eq!(acc_a.pools["1"].len(), 2);
        assert!(storage_a.load_account("501234567").unwrap().is_some());
        assert_eq!(
            storage_a.load_config().unwrap().current_uid.as_deref(),
            Some("106485288")
        );

        // Clearing sync folder disables it cleanly
        let cleared = storage_a.set_sync_folder(None, LocaleCode::EnUs).unwrap();
        assert!(cleared.sync_folder_dir.is_none());
        assert!(cleared.last_sync_at.is_none());
        assert!(storage_a.sync_to_folder("2.0.0", LocaleCode::EnUs).is_err());
    }
}
