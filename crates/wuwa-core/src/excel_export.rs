use std::collections::{HashMap, HashSet};

use rust_xlsxwriter::{Color, DocProperties, Format, FormatAlign, FormatBorder, Workbook};

use crate::config::wuwa_pools;
use crate::i18n::{
    backend_messages, excel_strings, format_outcome, localize_known_item_name,
    localize_resource_type,
};
use crate::stats::compute_account_stats;
use crate::types::{AccountData, LocaleCode};

fn sanitize_sheet_name(name: &str, used: &mut HashSet<String>, fallback_key: &str) -> String {
    let mut clean: String = name
        .chars()
        .map(|c| match c {
            '*' | '?' | ':' | '/' | '\\' | '[' | ']' => ' ',
            _ => c,
        })
        .collect::<String>()
        .trim()
        .chars()
        .take(31)
        .collect();

    if clean.is_empty() {
        clean = format!("Pool_{fallback_key}");
    }
    if used.contains(&clean) {
        let prefix: String = clean.chars().take(25).collect();
        clean = format!("{prefix}_{fallback_key}")
            .chars()
            .take(31)
            .collect();
    }
    used.insert(clean.clone());
    clean
}

fn base_cell_format() -> Format {
    Format::new()
        .set_font_name("Microsoft YaHei")
        .set_font_size(10)
        .set_border(FormatBorder::Thin)
        .set_border_color(Color::RGB(0xD6D3CD))
        .set_font_color(Color::RGB(0x27272A))
        .set_align(FormatAlign::VerticalCenter)
}

/// Generates a multi-sheet styled `.xlsx` workbook in pure Rust via `rust_xlsxwriter`.
/// Includes a localized Summary dashboard sheet, styled per-pool sheets, and lossless `rawData`.
pub fn create_excel_buffer(account: &AccountData, locale: LocaleCode) -> Result<Vec<u8>, String> {
    let overview = compute_account_stats(account);
    if overview.total_pulls == 0 {
        return Err(backend_messages(locale).no_records_to_export.to_string());
    }

    let s = excel_strings(locale);
    let pool_map: HashMap<String, _> = wuwa_pools()
        .into_iter()
        .map(|p| (p.id.clone(), p))
        .collect();

    let mut workbook = Workbook::new();
    let props = DocProperties::new().set_author("WuWa Gacha Export");
    workbook.set_properties(&props);

    let header_fmt = base_cell_format()
        .set_background_color(Color::RGB(0xE6E2D8))
        .set_font_color(Color::RGB(0x1F242D))
        .set_bold()
        .set_align(FormatAlign::Center);
    let row_even_fmt = base_cell_format().set_background_color(Color::RGB(0xFAF9F6));
    let row_odd_fmt = base_cell_format().set_background_color(Color::RGB(0xFFFFFF));
    let row_even_center = row_even_fmt.clone().set_align(FormatAlign::Center);
    let row_odd_center = row_odd_fmt.clone().set_align(FormatAlign::Center);

    let five_star_fmt = base_cell_format()
        .set_background_color(Color::RGB(0xFFF6DF))
        .set_font_color(Color::RGB(0xB7791F))
        .set_bold();
    let five_star_center = five_star_fmt.clone().set_align(FormatAlign::Center);

    let four_star_fmt = base_cell_format()
        .set_background_color(Color::RGB(0xF6F1FF))
        .set_font_color(Color::RGB(0x7C3AED))
        .set_bold();
    let four_star_center = four_star_fmt.clone().set_align(FormatAlign::Center);

    let mut used_names = HashSet::new();

    // 1. Summary sheet
    {
        let sheet = workbook.add_worksheet();
        let sheet_name = sanitize_sheet_name(s.summary_sheet, &mut used_names, "summary");
        sheet.set_name(&sheet_name).map_err(|e| e.to_string())?;
        sheet.set_freeze_panes(1, 0).map_err(|e| e.to_string())?;

        let cols = [
            (s.sum_pool, 26.0),
            (s.sum_total, 12.0),
            (s.sum_five_stars, 12.0),
            (s.sum_four_stars, 12.0),
            (s.sum_avg_five_star, 15.0),
            (s.sum_fifty_fifty, 18.0),
            (s.sum_current_pity, 18.0),
            (s.sum_currency, 16.0),
        ];

        for (col_idx, (title, width)) in cols.iter().enumerate() {
            sheet
                .set_column_width(col_idx as u16, *width)
                .map_err(|e| e.to_string())?;
            sheet
                .write_string_with_format(0, col_idx as u16, *title, &header_fmt)
                .map_err(|e| e.to_string())?;
        }

        for (idx, pool_id) in overview.ordered_pool_ids.iter().enumerate() {
            let row = (idx + 1) as u32;
            let stats = &overview.pools[pool_id];
            let pool_name = pool_map
                .get(pool_id)
                .map(|p| p.names.get(locale).to_string())
                .unwrap_or_else(|| format!("Pool #{pool_id}"));
            let fmt = if row.is_multiple_of(2) {
                &row_even_fmt
            } else {
                &row_odd_fmt
            };
            let fmt_center = if row.is_multiple_of(2) {
                &row_even_center
            } else {
                &row_odd_center
            };

            sheet
                .write_string_with_format(row, 0, &pool_name, fmt)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 1, stats.total_pulls as f64, fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 2, stats.five_star_count as f64, fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 3, stats.four_star_count as f64, fmt_center)
                .map_err(|e| e.to_string())?;

            if let Some(avg) = stats.avg_pulls_per_five_star {
                let rounded = (avg * 100.0).round() / 100.0;
                sheet
                    .write_number_with_format(row, 4, rounded, fmt_center)
                    .map_err(|e| e.to_string())?;
            } else {
                sheet
                    .write_string_with_format(row, 4, "-", fmt_center)
                    .map_err(|e| e.to_string())?;
            }

            let ff_str = match stats.fifty_fifty_win_rate {
                Some(rate) => format!(
                    "{:.1}% ({}/{})",
                    rate * 100.0,
                    stats.fifty_fifty_wins,
                    stats.fifty_fifty_wins + stats.fifty_fifty_losses
                ),
                None => "-".to_string(),
            };
            sheet
                .write_string_with_format(row, 5, &ff_str, fmt_center)
                .map_err(|e| e.to_string())?;

            let pity_str = if stats.is_next_guaranteed {
                format!(
                    "{}/{} ({})",
                    stats.pity5, stats.hard_pity5, s.guaranteed_badge
                )
            } else {
                format!("{}/{}", stats.pity5, stats.hard_pity5)
            };
            sheet
                .write_string_with_format(row, 6, &pity_str, fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 7, stats.currency_spent as f64, fmt_center)
                .map_err(|e| e.to_string())?;
        }
    }

    // 2. Per-pool sheets (chronological oldest -> newest)
    for pool_id in &overview.ordered_pool_ids {
        let stats = &overview.pools[pool_id];
        let pool_name = pool_map
            .get(pool_id)
            .map(|p| p.names.get(locale).to_string())
            .unwrap_or_else(|| format!("Pool_{pool_id}"));
        let sheet_name = sanitize_sheet_name(&pool_name, &mut used_names, pool_id);

        let sheet = workbook.add_worksheet();
        sheet.set_name(&sheet_name).map_err(|e| e.to_string())?;
        sheet.set_freeze_panes(1, 0).map_err(|e| e.to_string())?;

        let cols = [
            (s.col_time, 22.0),
            (s.col_name, 22.0),
            (s.col_type, 12.0),
            (s.col_rank, 10.0),
            (s.col_total, 11.0),
            (s.col_pity, 12.0),
            (s.col_remark, 16.0),
        ];

        for (col_idx, (title, width)) in cols.iter().enumerate() {
            sheet
                .set_column_width(col_idx as u16, *width)
                .map_err(|e| e.to_string())?;
            sheet
                .write_string_with_format(0, col_idx as u16, *title, &header_fmt)
                .map_err(|e| e.to_string())?;
        }

        for (idx, rec) in stats.annotated_records.iter().enumerate() {
            let row = (idx + 1) as u32;
            let (fmt, fmt_center) = if rec.quality_level >= 5 {
                (&five_star_fmt, &five_star_center)
            } else if rec.quality_level == 4 {
                (&four_star_fmt, &four_star_center)
            } else if row.is_multiple_of(2) {
                (&row_even_fmt, &row_even_center)
            } else {
                (&row_odd_fmt, &row_odd_center)
            };

            let display_name = localize_known_item_name(rec.resource_id, &rec.name, locale);
            let display_type =
                localize_resource_type(rec.resource_id, &rec.resource_type, locale);
            let remark = format_outcome(rec.outcome, locale);

            sheet
                .write_string_with_format(row, 0, &rec.time, fmt)
                .map_err(|e| e.to_string())?;
            sheet
                .write_string_with_format(row, 1, &display_name, fmt)
                .map_err(|e| e.to_string())?;
            sheet
                .write_string_with_format(row, 2, &display_type, fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 3, f64::from(rec.quality_level), fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 4, rec.total_index as f64, fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_number_with_format(row, 5, f64::from(rec.pity_index), fmt_center)
                .map_err(|e| e.to_string())?;
            sheet
                .write_string_with_format(row, 6, remark, fmt_center)
                .map_err(|e| e.to_string())?;
        }
    }

    // 3. rawData lossless sheet
    {
        let sheet = workbook.add_worksheet();
        let sheet_name = sanitize_sheet_name("rawData", &mut used_names, "raw");
        sheet.set_name(&sheet_name).map_err(|e| e.to_string())?;
        sheet.set_freeze_panes(1, 0).map_err(|e| e.to_string())?;

        let raw_cols = [
            ("uid", 14.0),
            ("cardPoolType", 14.0),
            ("resourceId", 14.0),
            ("qualityLevel", 14.0),
            ("resourceType", 14.0),
            ("name", 22.0),
            ("count", 10.0),
            ("time", 22.0),
        ];

        for (col_idx, (title, width)) in raw_cols.iter().enumerate() {
            sheet
                .set_column_width(col_idx as u16, *width)
                .map_err(|e| e.to_string())?;
            sheet
                .write_string_with_format(0, col_idx as u16, *title, &header_fmt)
                .map_err(|e| e.to_string())?;
        }

        let mut row = 1u32;
        for pool_id in &overview.ordered_pool_ids {
            if let Some(records) = account.pools.get(pool_id) {
                for rec in records {
                    sheet
                        .write_string(row, 0, &account.uid)
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_string(row, 1, pool_id)
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_number(row, 2, rec.resource_id as f64)
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_number(row, 3, f64::from(rec.quality_level))
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_string(row, 4, &rec.resource_type)
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_string(row, 5, &rec.name)
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_number(row, 6, f64::from(rec.count.max(1)))
                        .map_err(|e| e.to_string())?;
                    sheet
                        .write_string(row, 7, &rec.time)
                        .map_err(|e| e.to_string())?;
                    row += 1;
                }
            }
        }
    }

    workbook.save_to_buffer().map_err(|e| e.to_string())
}
