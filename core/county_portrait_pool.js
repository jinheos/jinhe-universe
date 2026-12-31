/**
 * 金河县城内置人物高清立绘索引（零手动加载、开箱即用）
 * 数据来源：已验证的现代·金河夜市 R2 高清 WebP 图包（13 位县城角色精选日常/夜场立绘）。
 * 后台仍会自动拉取完整 1,012 张 manifest.json 无缝扩容，此处保证 0ms 首屏即显不空白。
 */

import { isPortraitBlocked } from './portrait_blacklist.js';
import { resolvePluginAssetUrl } from './v3_contracts.js';

export const COUNTY_PORTRAIT_BASE_URL = "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket";

export const COUNTY_DEFAULT_PORTRAITS = Object.freeze({
  "林雅琪": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v6_差异化HQ/01_林雅琪/S1_00001_.webp",
  "周雨柔": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v6_差异化HQ/02_周雨柔/S1_00001_.webp",
  "陈梦瑶": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v6_差异化HQ/03_陈梦瑶/S1_00001_.webp",
  "唐诗涵": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v6_差异化HQ/04_唐诗涵/S1_00001_.webp",
  "苏梓萱": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v5/05_苏梓萱/S1_00001_.webp",
  "宋思媛": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v5/06_宋思媛/S1_00001_.webp",
  "韩予棠": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v5/07_韩予棠/S1_00001_.webp",
  "沈秀莲": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_300张_v5/08_沈秀莲/S1_00001_.webp",
  "陆曼": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_169张_主题立绘/09_陆曼/C13_夜店辣妹_00001_.webp",
  "任小满": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_169张_主题立绘/10_任小满/C13_夜店辣妹_00001_.webp",
  "许楠": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_169张_主题立绘/11_许楠/C13_夜店辣妹_00001_.webp",
  "邓阿桃": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_169张_主题立绘/12_邓阿桃/C13_夜店辣妹_00001_.webp",
  "赵小弦": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/精神小妹_169张_主题立绘/13_赵小弦/C13_夜店辣妹_00001_.webp",
  "秦若微": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/v2_classified/14_秦若微/01_日常SFW/14_秦若微_E01_总裁气场正装.webp",
  "顾清岚": "https://pub-c5b60a181e7842aab0936ffe5839182c.r2.dev/nightmarket/v2_classified/15_顾清岚/01_日常SFW/15_顾清岚_E01_总裁气场正装.webp"
});

export const COUNTY_BUILTIN_PORTRAIT_MANIFEST = Object.freeze({
  schema: 'jinhe-media-pack-v1',
  packId: 'nightmarket_builtin_v1',
  cardId: 'jinhe.modern.county',
  title: '金河县城内置高清立绘（已自动就绪）',
  baseUrl: COUNTY_PORTRAIT_BASE_URL,
  updatedAt: '2026-12-25T00:00:00Z',
  items: Object.freeze([
  {
    "id": "01_林雅琪:S1:0964",
    "character": "01_林雅琪",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/01_林雅琪/S1_00001_.webp"
  },
  {
    "id": "01_林雅琪:C13:0127",
    "character": "01_林雅琪",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/01_林雅琪/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "01_林雅琪:S2:0965",
    "character": "01_林雅琪",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/01_林雅琪/S2_00001_.webp"
  },
  {
    "id": "01_林雅琪:C10:0124",
    "character": "01_林雅琪",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/01_林雅琪/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "01_林雅琪:C04:0118",
    "character": "01_林雅琪",
    "slot": "C04",
    "title": "C04_洛丽塔",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "洛丽塔"
    ],
    "file": "精神小妹_169张_主题立绘/01_林雅琪/C04_洛丽塔_00001_.webp"
  },
  {
    "id": "02_周雨柔:S1:0982",
    "character": "02_周雨柔",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/02_周雨柔/S1_00001_.webp"
  },
  {
    "id": "02_周雨柔:C13:0140",
    "character": "02_周雨柔",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/02_周雨柔/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "02_周雨柔:S2:0983",
    "character": "02_周雨柔",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/02_周雨柔/S2_00001_.webp"
  },
  {
    "id": "02_周雨柔:C10:0137",
    "character": "02_周雨柔",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/02_周雨柔/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "02_周雨柔:C07:0134",
    "character": "02_周雨柔",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/02_周雨柔/C07_JK制服_00001_.webp"
  },
  {
    "id": "03_陈梦瑶:S1:0998",
    "character": "03_陈梦瑶",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/03_陈梦瑶/S1_00001_.webp"
  },
  {
    "id": "03_陈梦瑶:C13:0153",
    "character": "03_陈梦瑶",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/03_陈梦瑶/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "03_陈梦瑶:S2:0999",
    "character": "03_陈梦瑶",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/03_陈梦瑶/S2_00001_.webp"
  },
  {
    "id": "03_陈梦瑶:C10:0150",
    "character": "03_陈梦瑶",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/03_陈梦瑶/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "03_陈梦瑶:C07:0147",
    "character": "03_陈梦瑶",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/03_陈梦瑶/C07_JK制服_00001_.webp"
  },
  {
    "id": "04_唐诗涵:S1:1008",
    "character": "04_唐诗涵",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/04_唐诗涵/S1_00001_.webp"
  },
  {
    "id": "04_唐诗涵:C13:0166",
    "character": "04_唐诗涵",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/04_唐诗涵/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "04_唐诗涵:S2:1009",
    "character": "04_唐诗涵",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v6_差异化HQ"
    ],
    "file": "精神小妹_300张_v6_差异化HQ/04_唐诗涵/S2_00001_.webp"
  },
  {
    "id": "04_唐诗涵:C10:0163",
    "character": "04_唐诗涵",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/04_唐诗涵/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "04_唐诗涵:C07:0160",
    "character": "04_唐诗涵",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/04_唐诗涵/C07_JK制服_00001_.webp"
  },
  {
    "id": "05_苏梓萱:S1:0909",
    "character": "05_苏梓萱",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/05_苏梓萱/S1_00001_.webp"
  },
  {
    "id": "05_苏梓萱:C13:0179",
    "character": "05_苏梓萱",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/05_苏梓萱/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "05_苏梓萱:S2:0910",
    "character": "05_苏梓萱",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/05_苏梓萱/S2_00001_.webp"
  },
  {
    "id": "05_苏梓萱:C10:0176",
    "character": "05_苏梓萱",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/05_苏梓萱/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "05_苏梓萱:C07:0173",
    "character": "05_苏梓萱",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/05_苏梓萱/C07_JK制服_00001_.webp"
  },
  {
    "id": "06_宋思媛:S1:0922",
    "character": "06_宋思媛",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/06_宋思媛/S1_00001_.webp"
  },
  {
    "id": "06_宋思媛:C13:0192",
    "character": "06_宋思媛",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/06_宋思媛/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "06_宋思媛:S2:0923",
    "character": "06_宋思媛",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/06_宋思媛/S2_00001_.webp"
  },
  {
    "id": "06_宋思媛:C10:0189",
    "character": "06_宋思媛",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/06_宋思媛/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "06_宋思媛:C07:0186",
    "character": "06_宋思媛",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/06_宋思媛/C07_JK制服_00001_.webp"
  },
  {
    "id": "07_韩予棠:S1:0934",
    "character": "07_韩予棠",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/07_韩予棠/S1_00001_.webp"
  },
  {
    "id": "07_韩予棠:C13:0205",
    "character": "07_韩予棠",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/07_韩予棠/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "07_韩予棠:T01:0734",
    "character": "07_韩予棠",
    "slot": "T01",
    "title": "T01",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_260张_第一人称POV"
    ],
    "file": "精神小妹_260张_第一人称POV/07_韩予棠/T01_00001_.webp"
  },
  {
    "id": "07_韩予棠:C10:0202",
    "character": "07_韩予棠",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/07_韩予棠/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "07_韩予棠:C07:0199",
    "character": "07_韩予棠",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/07_韩予棠/C07_JK制服_00001_.webp"
  },
  {
    "id": "08_沈秀莲:S1:0945",
    "character": "08_沈秀莲",
    "slot": "S1",
    "title": "S1",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/08_沈秀莲/S1_00001_.webp"
  },
  {
    "id": "08_沈秀莲:C13:0218",
    "character": "08_沈秀莲",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/08_沈秀莲/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "08_沈秀莲:S2:0946",
    "character": "08_沈秀莲",
    "slot": "S2",
    "title": "S2",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_300张_v5"
    ],
    "file": "精神小妹_300张_v5/08_沈秀莲/S2_00001_.webp"
  },
  {
    "id": "08_沈秀莲:C10:0215",
    "character": "08_沈秀莲",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/08_沈秀莲/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "08_沈秀莲:C07:0212",
    "character": "08_沈秀莲",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/08_沈秀莲/C07_JK制服_00001_.webp"
  },
  {
    "id": "09_陆曼:C13:0231",
    "character": "09_陆曼",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/09_陆曼/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "09_陆曼:T01:0771",
    "character": "09_陆曼",
    "slot": "T01",
    "title": "T01",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_260张_第一人称POV"
    ],
    "file": "精神小妹_260张_第一人称POV/09_陆曼/T01_00001_.webp"
  },
  {
    "id": "09_陆曼:C10:0228",
    "character": "09_陆曼",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/09_陆曼/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "09_陆曼:C07:0225",
    "character": "09_陆曼",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/09_陆曼/C07_JK制服_00001_.webp"
  },
  {
    "id": "10_任小满:C13:0244",
    "character": "10_任小满",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/10_任小满/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "10_任小满:T01:0788",
    "character": "10_任小满",
    "slot": "T01",
    "title": "T01",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_260张_第一人称POV"
    ],
    "file": "精神小妹_260张_第一人称POV/10_任小满/T01_00001_.webp"
  },
  {
    "id": "10_任小满:C10:0241",
    "character": "10_任小满",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/10_任小满/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "10_任小满:C07:0238",
    "character": "10_任小满",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/10_任小满/C07_JK制服_00001_.webp"
  },
  {
    "id": "11_许楠:C13:0257",
    "character": "11_许楠",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/11_许楠/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "11_许楠:C10:0254",
    "character": "11_许楠",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/11_许楠/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "11_许楠:C07:0251",
    "character": "11_许楠",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/11_许楠/C07_JK制服_00001_.webp"
  },
  {
    "id": "12_邓阿桃:C13:0270",
    "character": "12_邓阿桃",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/12_邓阿桃/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "12_邓阿桃:T01:0822",
    "character": "12_邓阿桃",
    "slot": "T01",
    "title": "T01",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_260张_第一人称POV"
    ],
    "file": "精神小妹_260张_第一人称POV/12_邓阿桃/T01_00001_.webp"
  },
  {
    "id": "12_邓阿桃:C10:0267",
    "character": "12_邓阿桃",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/12_邓阿桃/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "12_邓阿桃:C07:0264",
    "character": "12_邓阿桃",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/12_邓阿桃/C07_JK制服_00001_.webp"
  },
  {
    "id": "13_赵小弦:C13:0283",
    "character": "13_赵小弦",
    "slot": "C13",
    "title": "C13_夜店辣妹",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "夜店辣妹"
    ],
    "file": "精神小妹_169张_主题立绘/13_赵小弦/C13_夜店辣妹_00001_.webp"
  },
  {
    "id": "13_赵小弦:T01:0838",
    "character": "13_赵小弦",
    "slot": "T01",
    "title": "T01",
    "kind": "sfw",
    "tier": "sfw",
    "tags": [
      "精神小妹_260张_第一人称POV"
    ],
    "file": "精神小妹_260张_第一人称POV/13_赵小弦/T01_00001_.webp"
  },
  {
    "id": "13_赵小弦:C10:0280",
    "character": "13_赵小弦",
    "slot": "C10",
    "title": "C10_纯欲居家睡衣",
    "kind": "sfw",
    "tier": "ecchi",
    "tags": [
      "精神小妹_169张_主题立绘",
      "纯欲居家睡衣"
    ],
    "file": "精神小妹_169张_主题立绘/13_赵小弦/C10_纯欲居家睡衣_00001_.webp"
  },
  {
    "id": "13_赵小弦:C07:0277",
    "character": "13_赵小弦",
    "slot": "C07",
    "title": "C07_JK制服",
    "kind": "sfw",
    "tier": "cosplay",
    "tags": [
      "精神小妹_169张_主题立绘",
      "JK制服"
    ],
    "file": "精神小妹_169张_主题立绘/13_赵小弦/C07_JK制服_00001_.webp"
  }
]),
});

export const COUNTY_PRESET_DNA = Object.freeze({
  林雅琪: {
    appearance: 'young chinese woman, chestnut brown twin pigtails, glossy bold eyeliner, expressive big eyes, silver stud earrings, black lace choker, flushed cheeks, rebellious yet clingy vibe',
    body: '158cm petite slim build, 42kg, B-cup pushed-up cleavage, pale slender legs, faded tattoo scar on outer left thigh, delicate shoulders',
    summary: '皇冠台球厅助教，栗棕色双马尾、拼多多山寨洛丽塔与超短JK裙，护短又黏人。',
  },
  周雨柔: {
    appearance: 'young chinese woman, soft dark shoulder-length hair, gentle watery timid eyes, light natural makeup, slender pale neck, faint blue-black tattoo below left collarbone',
    body: '160cm slender fragile build, 40kg, delicate collarbone and slim wrists, flat-to-small natural chest, thin legs in sheer black tights',
    summary: '龙腾足疗9号技师，清秀单薄、眼神含水轻柔，玫红深V包臀工装裙配薄黑丝。',
  },
  陈梦瑶: {
    appearance: 'young chinese woman, reddish-brown wavy long hair over shoulders, thick natural eyebrows, bright witty eyes, big silver hoop earrings, Hong Kong retro cool beauty',
    body: '165cm balanced athletic-curvy build, 49kg, sleek waist, confident upright posture, long toned legs',
    summary: '金河县潮牌店店员，红棕大波浪、大耳圈与宽皮衣，嘴硬心软的港风御姐。',
  },
  唐诗涵: {
    appearance: 'young chinese woman, dark hair with pink highlights, sweet cheeky smile, glossy lips, playful sparkling eyes, trendy sweet-spicy streetwear aesthetic',
    body: '160cm curvy hourglass petite build, 47kg, natural full C-cup bust, narrow waist and full hips, soft fair skin',
    summary: '金街奶茶店兼职甜辣妹，粉色挑染、大C罩杯纯欲身材，直球热情。',
  },
  苏梓萱: {
    appearance: 'young chinese woman, pure natural straight black hair, clean bare face with translucent porcelain skin, clear shy deer-like eyes, zero tattoos, white camellia innocence',
    body: '157cm petite delicate frame, 43kg, milky snow-white soft skin, slender waist, gentle modest figure',
    summary: '金街美发店洗头学徒，天然白山茶系纯洁川妹子，无纹身、软糯乖巧。',
  },
  宋思媛: {
    appearance: 'young chinese woman, sleek dark wavy hair, cool sultry cat-like eyes, red matte lipstick, minimalist silver jewelry, poised jazz lounge siren aura',
    body: '167cm golden-ratio tall curvy figure, 50kg, narrow waist, peach-shaped hips, graceful long legs',
    summary: '夜色爵士清吧调酒师兼驻唱，冷艳沉稳、举手投足满是拉扯感。',
  },
  韩予棠: {
    appearance: 'young chinese woman, lively soft brown hair, bright expressive puppy eyes, cute animated expression, casual youthful county-town fashion',
    body: '161cm petite tight fit build, 44kg, fair tender skin, well-shaped perky C-cup, slim waist and petite perky hips',
    summary: '开封来金河的黏人小妹，白嫩紧致、嘴快心实、情绪价值拉满。',
  },
  沈秀莲: {
    appearance: 'mature chinese woman in late 30s, neat tied-back dark hair with soft loose strands, warm gentle eyes, soft mature features, homestyle apron or modest fitted dress',
    body: '166cm voluptuous mature hourglass figure, 54kg, abundant E-cup bust, defined waist, plush rounded hips and shapely legs',
    summary: '温婉丰腴的县城美妇，韩予棠母亲，E杯丰乳肥臀沙漏身材。',
  },
  陆曼: {
    appearance: 'elegant chinese woman in late 20s, neat long black hair, refined gold-rimmed glasses, poised calm intellectual face, subtle sensuality beneath cool demeanor',
    body: '165cm toned athletic hourglass figure, 51kg, full teardrop C-cup, 62cm slim waist, sculpted 94cm peach hips from cycling and fitness',
    summary: '金街雅韵琴行古筝老师，金丝眼镜端庄轻熟女，常年骑行练出极品腰臀比。',
  },
  任小满: {
    appearance: 'young chinese woman, sharp short hair with ice-blue bleached tips, three silver helix piercings on left ear, playful fierce smirk, biker girl vibe',
    body: '164cm lean toned streetwear model build, 46kg, tight waist, long straight fair legs, edgy athletic lines',
    summary: '东北机车小太妹，冰蓝挑染短发、三枚耳骨钉、敞怀短皮衣配热裤过膝靴。',
  },
  许楠: {
    appearance: 'young chinese woman, glossy dark slightly wavy long hair, large silver hoop earrings, gentle mature eyes, soft shy blush around ears',
    body: '166cm plush curvy hourglass figure, 49kg, full voluptuous bust, cinched waist, rounded hips and legs in black sheer stockings',
    summary: '皇冠台球厅晚班洛阳温柔御姐，大圈银耳环、深V黑针织配包臀皮裙黑丝。',
  },
  邓阿桃: {
    appearance: 'young chinese woman, playful twin-styled hair, fresh light makeup with glossy lips, tiny sparkling silver tongue stud, mischievous bright eyes',
    body: '159cm petite slender build, 41kg, milky fair skin, tiny waist, straight anime-like legs in lettered grey sheer tights',
    summary: '金街奶茶店川渝甜辣小妹，银色小舌钉、紫色露脐短卫衣配百褶裙与灰丝。',
  },
  赵小弦: {
    appearance: 'young chinese woman, sleek straight glossy black hair, sharp pretty Beijing girl features, teasing arrogant gaze, tiny rhinestone navel ring',
    body: '167cm private-shoot model proportion, 46kg, supple slim waist, perky hips, long smooth fair legs',
    summary: '青禾照相馆修图师兼私房模特，黑直发、水钻脐环、大长腿京腔小妖精。',
  },
  秦若微: {
    appearance: 'mature stunning chinese woman, glossy dark wavy hair, sharp regal executive face, red lips, commanding icy gaze with hidden sensuality',
    body: '170cm voluptuous hourglass figure, full bust, slender waist, long legs in sheer black silk stockings beneath tailored blazer dress',
    summary: 'DLC1 盛华资本省城女总裁，高定套裙下藏水钻透视黑纱与吊带黑丝，高冷反差拉满。',
  },
  顾清岚: {
    appearance: 'cool aristocratic chinese woman, sleek dark hair pinned loosely, smoky eyeliner, aloof predatory eyes, refined porcelain skin',
    body: '169cm statuesque sinuous build, deep cleavage, sculpted waist and hips, killer legs in dark sheer stockings and stilettos',
    summary: 'DLC1 兴隆暗网冷艳女操盘手，秦若微的死对头，外冷内炽的危险御姐。',
  },
});

export function resolveCountyPresetDna(nameOrId) {
  const raw = String(nameOrId || '').trim();
  if (!raw) return null;
  if (COUNTY_PRESET_DNA[raw]) return COUNTY_PRESET_DNA[raw];
  const stripped = raw.replace(/^\d+_/, '').replace(/^actor:/, '').replace(/^present:/, '').trim();
  if (COUNTY_PRESET_DNA[stripped]) return COUNTY_PRESET_DNA[stripped];
  for (const [k, dna] of Object.entries(COUNTY_PRESET_DNA)) {
    if (stripped.includes(k) || k.includes(stripped)) return dna;
  }
  return null;
}

/**
 * 0ms 同步解析县城角色默认立绘地址（支持纯名「林雅琪」或编号名「01_林雅琪」，自动跳过已拉黑废图）。
 */
export function resolveCountyBuiltinPortrait(nameOrId) {
  const raw = String(nameOrId || '').trim();
  if (!raw) return '';
  const stripped = raw.replace(/^\d+_/, '').replace(/^actor:/, '').replace(/^present:/, '').trim();
  let matchedName = '';
  let candidate = '';
  if (COUNTY_DEFAULT_PORTRAITS[raw]) {
    matchedName = raw;
    candidate = COUNTY_DEFAULT_PORTRAITS[raw];
  } else if (COUNTY_DEFAULT_PORTRAITS[stripped]) {
    matchedName = stripped;
    candidate = COUNTY_DEFAULT_PORTRAITS[stripped];
  } else {
    for (const [k, url] of Object.entries(COUNTY_DEFAULT_PORTRAITS)) {
      if (stripped.includes(k) || k.includes(stripped)) {
        matchedName = k;
        candidate = url;
        break;
      }
    }
  }
  if (candidate && !isPortraitBlocked(candidate)) return candidate;
  if (matchedName) {
    for (const it of COUNTY_BUILTIN_PORTRAIT_MANIFEST.items || []) {
      const nm = String(it.character || '').replace(/^\d+_/, '').trim();
      if (nm !== matchedName) continue;
      const u = `${COUNTY_PORTRAIT_BASE_URL}/${it.file}`;
      if (!isPortraitBlocked({ file: it.file, url: u })) return u;
    }
  }
  return candidate;
}

const LIVE_MEDIA_STORAGE_KEY = 'jinhe_county_live_media_v1';

function relLiveAsset(p) {
  return resolvePluginAssetUrl(p);
}

export const COUNTY_BUILTIN_LIVE_CLIPS = Object.freeze({
  林雅琪: relLiveAsset('../assets/live/lin_yaqi_live.mp4'),
});

export function isVideoMediaUrl(url) {
  const clean = String(url || '').trim().split('?')[0].toLowerCase();
  return clean.endsWith('.mp4') || clean.endsWith('.webm') || clean.endsWith('.mov');
}

export function isAnimatedImageUrl(url) {
  const clean = String(url || '').trim().split('?')[0].toLowerCase();
  return clean.endsWith('.gif') || clean.endsWith('.webp');
}

export function loadCustomLiveMediaMap() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(LIVE_MEDIA_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomLiveMediaUrl(girlName, mediaUrl) {
  const key = String(girlName || '').replace(/^\d+_/, '').trim();
  if (!key) return {};
  const map = loadCustomLiveMediaMap();
  const cleanUrl = String(mediaUrl || '').trim();
  if (!cleanUrl) {
    delete map[key];
  } else if (/^(?:https?:\/\/|data:(?:image|video)\/)/i.test(cleanUrl)) {
    map[key] = cleanUrl;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LIVE_MEDIA_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {}
  return map;
}

/**
 * 解析抖音直播间动效源：优先用户/R2 绑定的 MP4/GIF/动图 WebP → 其次内置真人动效视频 → 回落静态 R2 立绘
 */
export function resolveCountyLiveMedia(nameOrId) {
  const key = String(nameOrId || '').replace(/^\d+_/, '').replace(/^actor:/, '').trim();
  const poster = resolveCountyBuiltinPortrait(key);
  const customMap = loadCustomLiveMediaMap();
  const customUrl = customMap[key] || '';
  if (customUrl) {
    return {
      url: customUrl,
      kind: isVideoMediaUrl(customUrl) ? 'video' : 'image',
      isMotion: isVideoMediaUrl(customUrl) || isAnimatedImageUrl(customUrl),
      source: 'custom_r2',
      poster,
    };
  }
  const builtinClip = COUNTY_BUILTIN_LIVE_CLIPS[key] || '';
  if (builtinClip) {
    return {
      url: builtinClip,
      kind: isVideoMediaUrl(builtinClip) ? 'video' : 'image',
      isMotion: true,
      source: 'builtin_live',
      poster,
    };
  }
  return {
    url: poster,
    kind: 'image',
    isMotion: false,
    source: 'static_portrait',
    poster,
  };
}
