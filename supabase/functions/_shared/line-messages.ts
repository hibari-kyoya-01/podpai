import type { ForecastSummary } from './types.ts';

/**
 * LINE Messaging API Flex Message & Hybrid Q&A Builder
 *
 * อ้างอิงชุดสี 4 ระดับจาก docs/design/ui-reference/color-risk-levels.md:
 * - low:      primary #10B981 | bgTint #ECFDF5 | textDark #065F46
 * - moderate: primary #F59E0B | bgTint #FFFBEB | textDark #92400E
 * - high:     primary #F97316 | bgTint #FFF7ED | textDark #9A3412
 * - critical: primary #EF4444 | bgTint #FEF2F2 | textDark #991B1B
 *
 * ข้อจำกัด (CLAUDE.md):
 * - ห้ามใช้คำว่า "วินิจฉัย" หรือ "แม่นยำ 100%"
 * - แสดง Medical Disclaimer ในการ์ดข้อความ
 */

export interface LineQuickReplyItem {
  type: 'action';
  action: {
    type: 'message';
    label: string;
    text: string;
  };
}

export interface LineMessagePayload {
  type: 'text' | 'flex';
  text?: string;
  altText?: string;
  contents?: Record<string, unknown>;
  quickReply?: {
    items: LineQuickReplyItem[];
  };
}

interface Pm25ColorTier {
  levelKey: 'low' | 'moderate' | 'high' | 'critical';
  labelTh: string;
  primary: string;
  bgTint: string;
  textDark: string;
  advice: string;
}

export function getPm25TierForLine(pm25: number): Pm25ColorTier {
  if (pm25 <= 15) {
    return {
      levelKey: 'low',
      labelTh: 'คุณภาพอากาศดี',
      primary: '#10B981',
      bgTint: '#ECFDF5',
      textDark: '#065F46',
      advice: 'สามารถทำกิจกรรมกลางแจ้งได้ตามปกติ',
    };
  }
  if (pm25 <= 37.5) {
    return {
      levelKey: 'moderate',
      labelTh: 'เริ่มมีความเสี่ยง',
      primary: '#F59E0B',
      bgTint: '#FFFBEB',
      textDark: '#92400E',
      advice: 'ผู้ที่มีโรคทางเดินหายใจควรลดเวลาอยู่กลางแจ้งและพกหน้ากากอนามัย',
    };
  }
  if (pm25 <= 75) {
    return {
      levelKey: 'high',
      labelTh: 'เสี่ยงสูง (เฝ้าระวัง)',
      primary: '#F97316',
      bgTint: '#FFF7ED',
      textDark: '#9A3412',
      advice: 'แนะนำสวมหน้ากาก N95 / KF94 เมื่อออกนอกอาคาร และเปิดเครื่องฟอกอากาศ',
    };
  }
  return {
    levelKey: 'critical',
    labelTh: 'วิกฤตต่อสุขภาพปอด',
    primary: '#EF4444',
    bgTint: '#FEF2F2',
    textDark: '#991B1B',
    advice: 'ควรงดกิจกรรมกลางแจ้ง สวมหน้ากาก N95 และปิดประตูหน้าต่างให้มิดชิด',
  };
}

export const DEFAULT_LINE_QUICK_REPLY: { items: LineQuickReplyItem[] } = {
  items: [
    {
      type: 'action',
      action: {
        type: 'message',
        label: 'เช็คค่าฝุ่นวันนี้',
        text: 'เช็คค่าฝุ่นวันนี้',
      },
    },
    {
      type: 'action',
      action: {
        type: 'message',
        label: 'วิธีป้องกันฝุ่น',
        text: 'วิธีป้องกันฝุ่น PM2.5',
      },
    },
    {
      type: 'action',
      action: {
        type: 'message',
        label: 'อาการฉุกเฉิน 1669',
        text: 'อาการฉุกเฉินที่ควรพบแพทย์',
      },
    },
    {
      type: 'action',
      action: {
        type: 'message',
        label: 'หยุดรับแจ้งเตือน',
        text: 'ยกเลิกการแจ้งเตือน',
      },
    },
  ],
};

export function buildDailyPm25FlexMessage(params: {
  areaName: string;
  todayPm25: number | null;
  forecast: ForecastSummary;
}): LineMessagePayload {
  const referencePm25 =
    params.todayPm25 ?? params.forecast.peak_pm25_avg ?? 0;
  const tier = getPm25TierForLine(referencePm25);

  const trendText =
    params.forecast.trend === 'rising'
      ? 'แนวโน้ม 3 วัน: สูงขึ้น'
      : params.forecast.trend === 'improving'
        ? 'แนวโน้ม 3 วัน: ดีขึ้น'
        : params.forecast.trend === 'stable'
          ? 'แนวโน้ม 3 วัน: ทรงตัว'
          : 'แนวโน้ม 3 วัน: รอข้อมูลเพิ่มเติม';

  const forecastRows = params.forecast.days.slice(0, 3).map((d) => ({
    type: 'box',
    layout: 'horizontal',
    margin: 'xs',
    contents: [
      {
        type: 'text',
        text: d.date,
        size: 'xs',
        color: '#475569',
        flex: 3,
      },
      {
        type: 'text',
        text: `${d.pm25_avg} µg/m³ (สูงสุด ${d.pm25_max})`,
        size: 'xs',
        weight: 'bold',
        color:
          d.pm25_avg >= params.forecast.alert_threshold_ugm3
            ? '#991B1B'
            : '#0F172A',
        align: 'end',
        flex: 5,
      },
    ],
  }));

  const altText = `แจ้งเตือนฝุ่น PM2.5 (${params.areaName}): ${
    params.todayPm25 !== null ? `${params.todayPm25} µg/m³` : tier.labelTh
  } — ${trendText}`;

  return {
    type: 'flex',
    altText,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: tier.bgTint,
        paddingAll: '14px',
        contents: [
          {
            type: 'box',
            layout: 'horizontal',
            contents: [
              {
                type: 'text',
                text: 'ปอดภัย · แจ้งเตือน PM2.5',
                size: 'xs',
                weight: 'bold',
                color: tier.textDark,
                flex: 3,
              },
              {
                type: 'text',
                text: tier.labelTh,
                size: 'xs',
                weight: 'bold',
                color: tier.primary,
                align: 'end',
                flex: 2,
              },
            ],
          },
          {
            type: 'text',
            text: params.areaName,
            weight: 'bold',
            size: 'md',
            color: '#0F172A',
            margin: 'xs',
            wrap: true,
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '14px',
        spacing: 'sm',
        contents: [
          {
            type: 'box',
            layout: 'baseline',
            contents: [
              {
                type: 'text',
                text:
                  params.todayPm25 !== null ? String(params.todayPm25) : '-',
                size: 'xxl',
                weight: 'bold',
                color: tier.textDark,
                flex: 0,
              },
              {
                type: 'text',
                text: ' µg/m³ (ค่าเฉลี่ยวันนี้)',
                size: 'xs',
                color: '#64748B',
                margin: 'sm',
              },
            ],
          },
          {
            type: 'text',
            text: tier.advice,
            size: 'xs',
            color: '#334155',
            wrap: true,
          },
          {
            type: 'separator',
            margin: 'sm',
          },
          {
            type: 'text',
            text: trendText,
            size: 'xs',
            weight: 'bold',
            color: '#0F766E',
            margin: 'sm',
          },
          ...forecastRows,
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        backgroundColor: '#F8FAFC',
        contents: [
          {
            type: 'text',
            text: 'ค่าประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้ ไม่ใช่การวินิจฉัยทางการแพทย์',
            size: 'xxs',
            color: '#64748B',
            wrap: true,
          },
        ],
      },
    },
    quickReply: DEFAULT_LINE_QUICK_REPLY,
  };
}

const RED_FLAG_KEYWORDS = [
  'หายใจไม่ออก',
  'หายใจลำบาก',
  'หอบเหนื่อย',
  'แน่นหน้าอก',
  'เจ็บหน้าอก',
  'ปากเขียว',
  'ตัวเขียว',
  'ไอเป็นเลือด',
  'หน้ามืด',
  'หมดสติ',
  'เป็นลม',
];

export type QaIntent =
  | 'red_flag_emergency'
  | 'check_pm25'
  | 'protection_tips'
  | 'risk_levels'
  | 'emergency_info'
  | 'unlink'
  | 'fallback';

export function detectQaIntent(text: string): QaIntent {
  const normalized = text.trim().toLowerCase();

  if (RED_FLAG_KEYWORDS.some((kw) => normalized.includes(kw))) {
    return 'red_flag_emergency';
  }
  if (
    normalized.includes('ยกเลิกการแจ้งเตือน') ||
    normalized.includes('หยุดแจ้งเตือน') ||
    normalized === 'unlink'
  ) {
    return 'unlink';
  }
  if (
    normalized.includes('เช็คค่าฝุ่น') ||
    normalized.includes('ค่าฝุ่นวันนี้') ||
    normalized.includes('พยากรณ์')
  ) {
    return 'check_pm25';
  }
  if (
    normalized.includes('ป้องกัน') ||
    normalized.includes('หน้ากาก') ||
    normalized.includes('n95') ||
    normalized.includes('เครื่องฟอก')
  ) {
    return 'protection_tips';
  }
  if (normalized.includes('เกณฑ์') || normalized.includes('ระดับความเสี่ยง')) {
    return 'risk_levels';
  }
  if (normalized.includes('อาการฉุกเฉิน') || normalized.includes('1669')) {
    return 'emergency_info';
  }

  return 'fallback';
}

export function buildStaticQaReply(intent: Exclude<QaIntent, 'check_pm25' | 'unlink'>): LineMessagePayload {
  switch (intent) {
    case 'red_flag_emergency':
      return {
        type: 'text',
        text:
          '🚨 พบสัญญาณอาการเร่งด่วน!\n\n' +
          'หากคุณหรือคนใกล้ตัวมีอาการหายใจไม่ออก แน่น/เจ็บหน้าอก หอบเหนื่อยรุนแรง ปากเขียว ไอเป็นเลือด หรือหน้ามืด\n' +
          '👉 กรุณาไปพบแพทย์ทันที หรือโทรสายด่วนฉุกเฉิน **1669** (สถาบันการแพทย์ฉุกเฉินแห่งชาติ)\n\n' +
          '*ข้อความนี้เป็นการให้ข้อมูลเบื้องต้น ไม่ใช่การวินิจฉัยทางการแพทย์',
        quickReply: DEFAULT_LINE_QUICK_REPLY,
      };

    case 'protection_tips':
      return {
        type: 'text',
        text:
          '😷 วิธีลดการรับฝุ่น PM2.5 ในชีวิตประจำวัน:\n' +
          '1. สวมหน้ากาก N95 / KF94 ที่กระชับใบหน้าเมื่อค่าฝุ่นสูง\n' +
          '2. เปิดเครื่องฟอกอากาศ (HEPA) ในห้องนอนหรือที่ทำงาน\n' +
          '3. ลดกิจกรรมกลางแจ้งในช่วงที่ค่าฝุ่นเกิน 37.5 µg/m³\n' +
          '4. ล้างจมูกด้วยน้ำเกลือหากมีอาการคัดจมูกหรือระคายเคือง\n\n' +
          '*ข้อมูลเพื่อสร้างความตระหนักรู้ ไม่ใช่คำแนะนำทางการแพทย์เฉพาะบุคคล',
        quickReply: DEFAULT_LINE_QUICK_REPLY,
      };

    case 'risk_levels':
      return {
        type: 'text',
        text:
          '📊 เกณฑ์ระดับความเสี่ยงในแอปปอดภัย:\n' +
          '🟢 0–25: ปลอดภัย / สภาพดี\n' +
          '🟡 26–50: เริ่มมีความเสี่ยง\n' +
          '🟠 51–75: เสี่ยงสูง (ต้องเฝ้าระวัง)\n' +
          '🔴 76–100: วิกฤตต่อสุขภาพปอด\n\n' +
          '*คำนวณจากค่าประมาณเชิงเปรียบเทียบ ไม่ใช่การวินิจฉัยโรค',
        quickReply: DEFAULT_LINE_QUICK_REPLY,
      };

    case 'emergency_info':
      return {
        type: 'text',
        text:
          '🩺 อาการทางเดินหายใจที่ควรรีบพบแพทย์ทันที:\n' +
          '• หายใจลำบาก หอบถี่ หรือหายใจมีเสียงหวีด\n' +
          '• แน่นหน้าอก เจ็บหน้าอก หรือใจสั่น\n' +
          '• เวียนศีรษะ หน้ามืด หรือริมฝีปากคล้ำ\n' +
          '• อาการหอบหืดกำเริบที่ไม่ดีขึ้นหลังใช้ยาพ่น\n\n' +
          'กรณีฉุกเฉินโทร **1669** ได้ตลอด 24 ชั่วโมงครับ',
        quickReply: DEFAULT_LINE_QUICK_REPLY,
      };

    case 'fallback':
    default:
      return {
        type: 'text',
        text:
          'สวัสดีครับ จาก "ปอดภัย" 🌿\n' +
          'คุณสามารถกดเลือกหัวข้อจากปุ่มด้านล่าง เพื่อเช็คค่าฝุ่นวันนี้ ดูวิธีป้องกัน หรือเชื่อมต่อบัญชีด้วยรหัส LINK:XXXXXXXX ได้เลยครับ\n\n' +
          '*ข้อมูลทั้งหมดเป็นค่าประมาณเชิงเปรียบเทียบ ไม่ใช่การวินิจฉัยทางการแพทย์',
        quickReply: DEFAULT_LINE_QUICK_REPLY,
      };
  }
}
