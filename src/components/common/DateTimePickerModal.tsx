import React, { useState, useMemo, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScoreBoardTheme } from "@/constants/theme";
import { useLanguage } from "@/lib/i18n";

interface DateTimePickerModalProps {
  visible: boolean;
  initialValue?: string;
  locale?: string;
  onClose: () => void;
  onConfirm: (formatted: string) => void;
  onClear?: () => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseInitialDate(value?: string): Date {
  if (value && value.trim()) {
    const normalized = value.trim().replace(" ", "T");
    const d = new Date(normalized);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

export function DateTimePickerModal({
  visible,
  initialValue,
  locale = "en",
  onClose,
  onConfirm,
  onClear,
}: DateTimePickerModalProps) {
  const { t } = useLanguage();
  const dateLocale = locale === "pt" ? "pt-PT" : locale === "es" ? "es-ES" : "en-GB";
  const weekdayLocale = locale === "pt" ? "pt-PT" : locale === "es" ? "es-ES" : "en-US";
  const initialDate = useMemo(() => parseInitialDate(initialValue), [initialValue]);

  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [selectedDay, setSelectedDay] = useState(initialDate.getDate());
  const [hour, setHour] = useState(initialDate.getHours());
  const [minute, setMinute] = useState(Math.floor(initialDate.getMinutes() / 5) * 5);

  useEffect(() => {
    if (!visible) return;
    const d = parseInitialDate(initialValue);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
    setSelectedDay(d.getDate());
    setHour(d.getHours());
    setMinute(Math.floor(d.getMinutes() / 5) * 5);
  }, [visible, initialValue]);

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat(dateLocale, {
      month: "long",
      year: "numeric",
    }).format(new Date(calYear, calMonth, 1));
  }, [calYear, calMonth, dateLocale]);

  const weekdays = useMemo(() => {
    const baseMonday = new Date(2026, 10, 30);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + i);
      return new Intl.DateTimeFormat(weekdayLocale, {
        weekday: "short",
      })
        .format(d)
        .replace(".", "")
        .slice(0, 2);
    });
  }, [weekdayLocale]);

  const cells = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7;
    const list: Array<number | null> = [];
    for (let i = 0; i < startOffset; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [calYear, calMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
    const maxDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    if (selectedDay > maxDay) setSelectedDay(maxDay);
  };

  const today = useMemo(() => new Date(), []);
  const isTodayMonth =
    calYear === today.getFullYear() && calMonth === today.getMonth();

  const handleConfirm = () => {
    const formatted = `${calYear}-${pad2(calMonth + 1)}-${pad2(selectedDay)} ${pad2(hour)}:${pad2(minute)}`;
    onConfirm(formatted);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          {/* Month Header */}
          <View style={styles.monthHeader}>
            <TouchableOpacity style={styles.navBtn} onPress={() => shiftMonth(-1)}>
              <Ionicons name="chevron-back" size={18} color={ScoreBoardTheme.onSurface} />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>{monthLabel}</Text>
            <TouchableOpacity style={styles.navBtn} onPress={() => shiftMonth(1)}>
              <Ionicons name="chevron-forward" size={18} color={ScoreBoardTheme.onSurface} />
            </TouchableOpacity>
          </View>

          {/* Weekday Labels */}
          <View style={styles.weekRow}>
            {weekdays.map((wd, idx) => (
              <Text key={idx} style={styles.weekLabel}>
                {wd}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.grid}>
            {cells.map((dayNum, idx) => {
              const isSelected = dayNum === selectedDay;
              const isToday = isTodayMonth && dayNum === today.getDate();
              return (
                <TouchableOpacity
                  key={idx}
                  disabled={!dayNum}
                  style={styles.dayCell}
                  onPress={() => dayNum && setSelectedDay(dayNum)}
                  activeOpacity={0.75}
                >
                  {dayNum ? (
                    <View
                      style={[
                        styles.dayPill,
                        isToday && !isSelected && styles.dayPillToday,
                        isSelected && styles.dayPillSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          isToday && !isSelected && styles.dayTextToday,
                          isSelected && styles.dayTextSelected,
                        ]}
                      >
                        {dayNum}
                      </Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Time Picker Row */}
          <View style={styles.timeRow}>
            <Text style={styles.timeLabel}>{t("dateTimePicker.timeLabel")}</Text>
            <View style={styles.timeControls}>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setHour((h) => (h + 23) % 24)}
                  hitSlop={4}
                >
                  <Ionicons name="chevron-down" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
                </TouchableOpacity>
                <Text style={styles.timeValue}>{pad2(hour)}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setHour((h) => (h + 1) % 24)}
                  hitSlop={4}
                >
                  <Ionicons name="chevron-up" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
                </TouchableOpacity>
              </View>
              <Text style={styles.colon}>:</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setMinute((m) => (m + 55) % 60)}
                  hitSlop={4}
                >
                  <Ionicons name="chevron-down" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
                </TouchableOpacity>
                <Text style={styles.timeValue}>{pad2(minute)}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setMinute((m) => (m + 5) % 60)}
                  hitSlop={4}
                >
                  <Ionicons name="chevron-up" size={14} color={ScoreBoardTheme.onSurfaceVariant} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            {onClear ? (
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => {
                  onClear();
                  onClose();
                }}
              >
                <Text style={styles.clearBtnText}>{t("dateTimePicker.clear")}</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
            <View style={styles.footerRight}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelBtnText}>{t("myMatchesPage.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
                <Text style={styles.confirmBtnText}>{t("dateTimePicker.done")}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: ScoreBoardTheme.surfaceContainer,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    padding: 16,
    gap: 12,
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
  },
  monthTitle: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 15,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  weekRow: {
    flexDirection: "row",
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    color: ScoreBoardTheme.textMuted,
    fontSize: 11,
    fontWeight: "500",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: "14.2857%",
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  dayPill: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  dayPillToday: {
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
  },
  dayPillSelected: {
    backgroundColor: ScoreBoardTheme.onSurface,
  },
  dayText: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  dayTextToday: {
    color: ScoreBoardTheme.onSurface,
    fontWeight: "600",
  },
  dayTextSelected: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontWeight: "600",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: ScoreBoardTheme.borderSubtle,
    paddingTop: 12,
  },
  timeLabel: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "500",
  },
  timeControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ScoreBoardTheme.surfaceContainerLow,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ScoreBoardTheme.borderSubtle,
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 6,
  },
  stepBtn: {
    padding: 2,
  },
  timeValue: {
    color: ScoreBoardTheme.onSurface,
    fontSize: 14,
    fontWeight: "600",
    minWidth: 22,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  colon: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 14,
    fontWeight: "500",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  footerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  clearBtnText: {
    color: ScoreBoardTheme.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelBtnText: {
    color: ScoreBoardTheme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "600",
  },
  confirmBtn: {
    backgroundColor: ScoreBoardTheme.onSurface,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  confirmBtnText: {
    color: ScoreBoardTheme.surfaceContainerLowest,
    fontSize: 13,
    fontWeight: "600",
  },
});
