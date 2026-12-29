// Engineering Drawing Model (6-Layer Ontology-Enriched EDM) + Standards & V2 KG Design Review Engine
// Pure ES module (runs identically in Browser and Node.js CLI). Zero external dependencies.
import { UNIFIED_KG_V2, enrichWithOntology, evaluateOntologyRulesOnEDM } from './ontology-kg.js';
export { UNIFIED_KG_V2, enrichWithOntology, evaluateOntologyRulesOnEDM };

// 1. Official Standards Index & Rule Governance Metadata
export const STANDARDS_INDEX = {
  'GB/T 10609.1-2008': {
    code: 'GB/T 10609.1-2008',
    title: '技术制图 标题栏',
    category: '01 机械制图',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=0F8577CB9AB82D5819048A87920CABAB'
  },
  'GB/T 14689-2008': {
    code: 'GB/T 14689-2008',
    title: '技术制图 图纸幅面和格式',
    category: '01 机械制图',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=6C3BD0FCD8FFFE7CEC6404FB0180EA96'
  },
  'GB/T 4458.4-2003': {
    code: 'GB/T 4458.4-2003',
    title: '机械制图 尺寸注法',
    category: '01 机械制图',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=08588A5F3FE19F16B9EE8D5D87E064D5'
  },
  'GB/T 4458.5-2003': {
    code: 'GB/T 4458.5-2003',
    title: '机械制图 尺寸公差与配合注法',
    category: '01 机械制图',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=B3D186FBD9E19A097724C5BB61AB2C4C'
  },
  'GB/T 1182-2018': {
    code: 'GB/T 1182-2018',
    title: '产品几何技术规范(GPS) 几何公差 形状、方向、位置和跳动公差标注',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=C87A687A21B36E2F2D3A09BDF03DCA01'
  },
  'GB/T 1800.1-2020': {
    code: 'GB/T 1800.1-2020',
    title: '产品几何技术规范(GPS) 线性尺寸公差 ISO代号体系 第1部分：公差、偏差和配合的基础',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=B2EA3A6454B903DCF466A0CE16F2ED26'
  },
  'GB/T 1800.2-2020': {
    code: 'GB/T 1800.2-2020',
    title: '产品几何技术规范(GPS) 线性尺寸公差 ISO代号体系 第2部分：标准公差带代号及孔、轴的极限偏差表',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'table_lookup',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=8450464EA932756AE6C10593E68AA1AF'
  },
  'GB/T 1804-2000': {
    code: 'GB/T 1804-2000',
    title: '一般公差 未注公差的线性和角度尺寸的公差',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'table_lookup',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=1BF8CFBC644315488F68433EEC2F9D58'
  },
  'GB/T 1184-1996': {
    code: 'GB/T 1184-1996',
    title: '形状和位置公差 未注公差值',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=3BB9267B84AF0E621CCF04C5A055280D'
  },
  'GB/T 131-2006': {
    code: 'GB/T 131-2006',
    title: '产品几何技术规范(GPS) 技术产品文件中表面结构的表示法',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=E83E2264601B94071763C2D0537B927A'
  },
  'GB/T 1958-2017': {
    code: 'GB/T 1958-2017',
    title: '产品几何技术规范(GPS) 几何公差 检测与验证',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=7E583F4C34EDA084FBEADF506B26ECDD'
  },
  'GB/T 39568-2020': {
    code: 'GB/T 39568-2020',
    title: '驱动微电机通用技术要求',
    category: '03 电机及零部件',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=4EE25AD08E9A62335788F7B89CA9EFFA'
  },
  'GB/T 39566-2020': {
    code: 'GB/T 39566-2020',
    title: '微电机 轴向间隙',
    category: '03 电机及零部件',
    priority: 'P0',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=CED5C086E9B411BDD589E6670D83D198'
  },
  'GB/T 47067-2026': {
    code: 'GB/T 47067-2026',
    title: '塑料模塑件公差和验收条件',
    category: '03 电机及零部件',
    priority: 'P1',
    sourceType: 'standard_index',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=B67C911CB44AD61096553E6F2EFE5EE2'
  },
  'GB/T 4208-2017': {
    code: 'GB/T 4208-2017',
    title: '外壳防护等级 (IP 代码)',
    category: '04 产品安全与环保国标 (KG V2)',
    priority: 'P0',
    sourceType: 'kg_national_standard',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=EF06BA2A83CA28F90AD1DC6A76F2BF10'
  },
  'GB/T 30512-2014': {
    code: 'GB/T 30512-2014',
    title: '汽车禁用物质要求',
    category: '04 产品安全与环保国标 (KG V2)',
    priority: 'P0',
    sourceType: 'kg_national_standard',
    url: 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=7AC5C52C44B73B1DA1F0B35DE79A73AF'
  },
  'GB/T 18488-2024': {
    code: 'GB/T 18488-2024',
    title: '电动汽车用驱动电机系统',
    category: '04 产品安全与环保国标 (KG V2)',
    priority: 'P0',
    sourceType: 'kg_national_standard',
    url: ''
  },
  'GB 11552-2009': {
    code: 'GB 11552-2009',
    title: '乘用车内部凸出物 (电动车窗防夹)',
    category: '04 产品安全与环保国标 (KG V2)',
    priority: 'P0',
    sourceType: 'kg_national_standard',
    url: ''
  },
  'QMS-MI164-01 (DRB §5.7.2.2)': {
    code: 'QMS-MI164-01 (DRB §5.7.2.2)',
    title: '摇窗电机设计手册 DRB-减速箱 · 密封圈材料规范',
    category: '06 企业设计规范 DRB (KG V2)',
    priority: 'P0',
    sourceType: 'enterprise_standard',
    url: ''
  },
  'QMS-MI164-01 (DRB §5.1.3.1)': {
    code: 'QMS-MI164-01 (DRB §5.1.3.1)',
    title: '摇窗电机设计手册 DRB-减速箱 · 齿轮盒材料规范',
    category: '06 企业设计规范 DRB (KG V2)',
    priority: 'P0',
    sourceType: 'enterprise_standard',
    url: ''
  },
  'QMS-MI164-01 (DRB §5.1.5.3)': {
    code: 'QMS-MI164-01 (DRB §5.1.5.3)',
    title: '摇窗电机设计手册 DRB-减速箱 · ▲轴间中心距规范',
    category: '06 企业设计规范 DRB (KG V2)',
    priority: 'P0',
    sourceType: 'enterprise_standard',
    url: ''
  },
  'DW303101 注记5': {
    code: 'DW303101 注记5',
    title: 'V28 大壳技术要求 · 专用治具浸水气密检验规范',
    category: '06 企业设计规范 DRB (KG V2)',
    priority: 'P1',
    sourceType: 'enterprise_standard',
    url: ''
  },
  'QMS-MI164-01 (DRB §5.7.4 / §5.2.14.2)': {
    code: 'QMS-MI164-01 (DRB §5.7.4 / §5.2.14.2)',
    title: '摇窗电机设计手册 DRB-减速箱 · O形圈预拉伸与压缩率规范',
    category: '06 企业设计规范 DRB (KG V2)',
    priority: 'P0',
    sourceType: 'enterprise_standard',
    url: ''
  },
  'JC-CASE-07 / ECN231030004': {
    code: 'JC-CASE-07 / ECN231030004',
    title: '失效分析经验库 #7 · 斜齿轮 Ø27 动态密封面异音整改闭环',
    category: '07 历史失效经验库 & ECN (KG V2)',
    priority: 'P0',
    sourceType: 'historical_case',
    url: ''
  },
  'JC-CASE-11 / ECN-260702002': {
    code: 'JC-CASE-11 / ECN-260702002',
    title: '失效分析经验库 #11 · 橡胶件油脂膨胀禁忌 (禁用 EPDM)',
    category: '07 历史失效经验库 & ECN (KG V2)',
    priority: 'P0',
    sourceType: 'historical_case',
    url: ''
  },
  'AS 1100.101-1992': {
    code: 'AS 1100.101-1992',
    title: '澳大利亚技术制图通则（图幅、图栏与第三角投影）',
    category: '01 国际/图面声明制图标准',
    priority: 'P0',
    sourceType: 'drawing_standard',
    url: ''
  },
  'ISO 2768-1': {
    code: 'ISO 2768-1',
    title: '一般公差 未注公差的线性和角度尺寸公差（ISO 体系）',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'drawing_standard',
    url: ''
  },
  'ISO 286-1:2010': {
    code: 'ISO 286-1:2010',
    title: '产品几何技术规范(GPS) 线性尺寸公差 ISO 代号体系（全量公差等级与基本偏差）',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'table_lookup',
    url: ''
  },
  'GB/T 193-2003': {
    code: 'GB/T 193-2003',
    title: '普通螺纹 直径与螺距系列（ISO 261）',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'table_lookup',
    url: ''
  },
  'GB/T 197-2018': {
    code: 'GB/T 197-2018',
    title: '普通螺纹 公差（6H / 6g 及旋合长度）',
    category: '02 GPS与公差',
    priority: 'P1',
    sourceType: 'standard_index',
    url: ''
  },
  'ASME Y14.5-2018': {
    code: 'ASME Y14.5-2018',
    title: '尺寸与几何公差标注标准（ASME 美标体系）',
    category: '02 GPS与公差',
    priority: 'P0',
    sourceType: 'drawing_standard',
    url: ''
  },
  'JIS K 6253': {
    code: 'JIS K 6253',
    title: '硫化橡胶及热塑性橡胶硬度测定方法（JIS A / IRHD）',
    category: '03 专项材料与工艺标准',
    priority: 'P1',
    sourceType: 'drawing_standard',
    url: ''
  },
  'GB/T 3452.1-2005': {
    code: 'GB/T 3452.1-2005',
    title: '液压气动用 O 形橡胶密封圈 第1部分：尺寸系列及公差',
    category: '03 专项材料与工艺标准',
    priority: 'P0',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 3452.2-2007': {
    code: 'GB/T 3452.2-2007',
    title: '液压气动用 O 形橡胶密封圈 第2部分：外观质量检验规范',
    category: '03 专项材料与工艺标准',
    priority: 'P1',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 3452.3-2005': {
    code: 'GB/T 3452.3-2005',
    title: '液压气动用 O 形橡胶密封圈 沟槽尺寸与表面粗糙度规范',
    category: '03 专项材料与工艺标准',
    priority: 'P0',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 531.1-2008': {
    code: 'GB/T 531.1-2008',
    title: '硫化橡胶或热塑性橡胶 压入硬度试验方法（邵氏硬度）',
    category: '03 专项材料与工艺标准',
    priority: 'P1',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 2059-2017': {
    code: 'GB/T 2059-2017',
    title: '铜及铜合金带材（导电/信号端子用黄铜 H65 / C2680）',
    category: '03 专项材料与工艺标准',
    priority: 'P1',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 13914-2013': {
    code: 'GB/T 13914-2013',
    title: '冲压件尺寸公差（金属冲压端子、拉深壳体与支架）',
    category: '03 专项材料与工艺标准',
    priority: 'P0',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 14486-2008': {
    code: 'GB/T 14486-2008',
    title: '塑料模塑件尺寸公差（注塑壳体与齿轮盒）',
    category: '03 专项材料与工艺标准',
    priority: 'P0',
    sourceType: 'standard_index',
    url: ''
  },
  'QC/T 29106-2014': {
    code: 'QC/T 29106-2014',
    title: '汽车电线束技术条件（车用端子压接、镀层与插拔/导通规范）',
    category: '03 专项材料与工艺标准',
    priority: 'P1',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 275-2015': {
    code: 'GB/T 275-2015',
    title: '滚动轴承 轴和外壳配合（轴承安装面公差与粗糙度规范）',
    category: '03 专项材料与工艺标准',
    priority: 'P0',
    sourceType: 'standard_index',
    url: ''
  },
  'GB/T 10125-2021': {
    code: 'GB/T 10125-2021',
    title: '人造气氛腐蚀试验 盐雾试验（金属壳体与镀层耐蚀规范）',
    category: '03 专项材料与工艺标准',
    priority: 'P1',
    sourceType: 'standard_index',
    url: ''
  },
  'DEMO-SPEC-001': {
    code: 'DEMO-SPEC-001',
    title: '机电零件研发评审扩展规则集',
    category: '05 扩展专业规则',
    priority: 'P0',
    sourceType: 'demo_simulated',
    url: ''
  }
};

// Canonical 7 Review States (strictly aligned with PoC Architecture Chapter 7.2)
export const REVIEW_STATES = {
  PASS: { code: 'PASS', label: '通过', desc: '符合当前规则要求' },
  FAIL: { code: 'FAIL', label: '不通过', desc: '证据完整且明确不符合规则约束' },
  WARNING: { code: 'WARNING', label: '风险提示', desc: '存在潜在设计/工艺风险，建议工程师复核' },
  UNKNOWN: { code: 'UNKNOWN', label: '待确认/未知', desc: '缺少功能角色、跨图上下文或覆盖证据，不得等同于通过' },
  NOT_APPLICABLE: { code: 'NOT_APPLICABLE', label: '不适用', desc: '当前零件类型或工艺场景不适用该规则' },
  APPROVED_EXCEPTION: { code: 'APPROVED_EXCEPTION', label: '例外放行', desc: '已登记有效偏离批准或替代要求' },
  EXECUTION_ERROR: { code: 'EXECUTION_ERROR', label: '执行异常', desc: '规则执行器异常' }
};

export const FUNCTIONAL_ROLES = [
  { id: 'UNCONFIRMED', label: '待确认功能角色' },
  { id: 'BearingSeat', label: '轴承安装面 (BearingSeat)' },
  { id: 'SealingSurface', label: '密封配合面 (SealingSurface)' },
  { id: 'MatingInterface', label: '一般装配配合面 (MatingInterface)' },
  { id: 'LocatingInterface', label: '定位基准面 (LocatingInterface)' },
  { id: 'GeneralSurface', label: '非配合普通表面 (GeneralSurface)' }
];

// Exact integer sub-micrometer (0.1 μm = 100 nm) arithmetic helpers:
// preserves half-micrometer ISO 286 limits (e.g. JS7 ±0.0105, f3 -0.0125 -> 0.0305 mm) without premature rounding!
const toUm = mm => Math.round(Number(mm) * 10000);
const fromUm = tenthUm => +(tenthUm / 10000).toFixed(4);
export function fmtMm(mm, digits = 3) {
  if (mm == null || Number.isNaN(mm)) return '—';
  const v = +Number(mm).toFixed(4);
  const effectiveDigits = (digits === 3 && Math.abs(Math.round(v * 10000) % 10) > 0) ? 4 : digits;
  return v.toFixed(effectiveDigits);
}
export function fmtSignedMm(mm) {
  if (mm == null || Number.isNaN(mm)) return '—';
  const v = +Number(mm).toFixed(4);
  const str = Math.abs(v).toFixed(4).replace(/0+$/, '').replace(/\.$/, '.0');
  return (v > 0 ? '+' : v < 0 ? '−' : '0') + (v === 0 ? '' : str);
}

// 2. Full ISO 286-1 / GB/T 1800.1-2020 & GB/T 1800.2-2020 Tolerance Engine (0–500 mm, IT01–IT18, a–zc / A–ZC)
const NOMINAL_STEPS = [
  [0, 3], [3, 6], [6, 10], [10, 18], [18, 30],
  [30, 50], [50, 80], [80, 120], [120, 180], [180, 250], [250, 315],
  [315, 400], [400, 500]
];
// Official ISO 286-1 Standard Tolerance Grades IT01..IT18 (values in micrometers) across the 13 nominal steps
const ISO_IT_UM = {
  '01': [0.3, 0.4, 0.4, 0.5, 0.6, 0.6, 0.8, 1, 1.2, 2, 2.5, 3, 4],
  '0':  [0.5, 0.6, 0.6, 0.8, 1, 1, 1.2, 1.5, 2, 3, 4, 5, 6],
  '1':  [0.8, 1, 1, 1.2, 1.5, 1.5, 2, 2.5, 3.5, 4.5, 6, 7, 8],
  '2':  [1.2, 1.5, 1.5, 2, 2.5, 2.5, 3, 4, 5, 7, 8, 9, 10],
  '3':  [2, 2.5, 2.5, 3, 4, 4, 5, 6, 8, 10, 12, 13, 15],
  '4':  [3, 4, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20],
  '5':  [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27],
  '6':  [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  '7':  [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  '8':  [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  '9':  [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155],
  '10': [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  '11': [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
  '12': [100, 120, 150, 180, 210, 250, 300, 350, 400, 460, 520, 570, 630],
  '13': [140, 180, 220, 270, 330, 390, 460, 540, 630, 720, 810, 890, 970],
  '14': [250, 300, 360, 430, 520, 620, 740, 870, 1000, 1150, 1300, 1400, 1550],
  '15': [400, 480, 580, 700, 840, 1000, 1200, 1400, 1600, 1850, 2100, 2300, 2500],
  '16': [600, 750, 900, 1100, 1300, 1600, 1900, 2200, 2500, 2900, 3200, 3600, 4000],
  '17': [1000, 1200, 1500, 1800, 2100, 2500, 3000, 3500, 4000, 4600, 5200, 5700, 6300],
  '18': [1400, 1800, 2200, 2700, 3300, 3900, 4600, 5400, 6300, 7200, 8100, 8900, 9700]
};
// Official ISO 286-1 Shaft Fundamental Deviations (um): upper deviation `es` for a..h, lower deviation `ei` for k..z
// Note: sub-steps for >50..65/65..80, >80..100/100..120 etc. are handled via fine sub-step lookup for r..z
const SHAFT_ES_UM = {
  a: [-270, -270, -280, -290, -300, -310, -340, -380, -460, -660, -920, -1200, -1500],
  b: [-140, -140, -150, -150, -160, -170, -190, -220, -260, -340, -480, -600, -760],
  c: [-60,  -70,  -80,  -95,  -110, -120, -140, -170, -200, -240, -300, -360, -440],
  d: [-20,  -30,  -40,  -50,  -65,  -80,  -100, -120, -145, -170, -190, -210, -230],
  e: [-14,  -20,  -25,  -32,  -40,  -50,  -60,  -72,  -85,  -100, -110, -125, -135],
  f: [-6,   -10,  -13,  -16,  -20,  -25,  -30,  -36,  -43,  -50,  -56,  -62,  -68],
  g: [-2,   -4,   -5,   -6,   -7,   -9,   -10,  -12,  -14,  -15,  -17,  -18,  -20],
  h: [0,    0,    0,    0,    0,    0,    0,    0,    0,    0,    0,    0,    0]
};
const SHAFT_EI_UM = {
  k_fine: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5],   // IT4..IT7
  k_coarse: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // IT<=3 or IT>=8
  m: [2, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21, 23],
  n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37, 40],
  p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62, 68],
  r: [10, 15, 19, 23, 28, 34, 41, 51, 63, 77, 94, 108, 126],
  s: [14, 19, 23, 28, 35, 43, 53, 71, 92, 122, 158, 190, 232],
  t: [14, 19, 23, 28, 41, 48, 66, 91, 122, 166, 218, 268, 330],
  u: [18, 23, 28, 33, 41, 60, 87, 124, 170, 236, 315, 390, 490],
  v: [18, 23, 28, 39, 55, 68, 102, 146, 202, 284, 385, 485, 600],
  x: [20, 28, 34, 40, 54, 80, 122, 178, 248, 350, 475, 590, 740],
  y: [20, 28, 34, 40, 63, 94, 144, 214, 310, 425, 580, 730, 920],
  z: [26, 35, 42, 50, 73, 112, 172, 258, 365, 520, 710, 900, 1100]
};
// Exact preferred-zone table overrides (GB/T 1800.2-2020) for zero-discrepancy lookup on common fits
const ISO_ZONES_UM = {
  // Shafts (lowercase)
  h5:  [[0,-4], [0,-5], [0,-6], [0,-8], [0,-9], [0,-11], [0,-13], [0,-15], [0,-18], [0,-20], [0,-23], [0,-25], [0,-27]],
  h6:  [[0,-6], [0,-8], [0,-9], [0,-11], [0,-13], [0,-16], [0,-19], [0,-22], [0,-25], [0,-29], [0,-32], [0,-36], [0,-40]],
  h7:  [[0,-10],[0,-12],[0,-15],[0,-18], [0,-21], [0,-25], [0,-30], [0,-35], [0,-40], [0,-46], [0,-52], [0,-57], [0,-63]],
  h8:  [[0,-14],[0,-18],[0,-22],[0,-27], [0,-33], [0,-39], [0,-46], [0,-54], [0,-63], [0,-72], [0,-81], [0,-89], [0,-97]],
  g6:  [[-2,-8],[-4,-12],[-5,-14],[-6,-17],[-7,-20],[-9,-25],[-10,-29],[-12,-34],[-14,-39],[-15,-44],[-17,-49],[-18,-54],[-20,-60]],
  f7:  [[-6,-16],[-10,-22],[-13,-28],[-16,-34],[-20,-41],[-25,-50],[-30,-60],[-36,-71],[-43,-83],[-50,-96],[-56,-108],[-62,-119],[-68,-131]],
  js6: [[3,-3], [4,-4], [4.5,-4.5],[5.5,-5.5],[6.5,-6.5],[8,-8],[9.5,-9.5],[11,-11],[12.5,-12.5],[14.5,-14.5],[16,-16],[18,-18],[20,-20]],
  k6:  [[6,0],  [9,1],  [10,1], [12,1],  [15,2],  [18,2],  [21,2],  [25,3],  [28,3],  [33,4],  [36,4],  [40,4],  [45,5]],
  m6:  [[8,2],  [12,4], [15,6], [18,7],  [21,8],  [25,9],  [30,11], [35,13], [40,15], [46,17], [52,20], [57,21], [63,23]],
  n6:  [[10,4], [16,8], [19,10],[23,12], [28,15], [33,17], [39,20], [45,23], [52,27], [60,31], [66,34], [73,37], [80,40]],
  p6:  [[12,6], [20,12],[24,15],[29,18], [35,22], [42,26], [51,32], [59,37], [68,43], [79,50], [88,56], [98,62], [108,68]],
  // Holes (UPPERCASE)
  H6:  [[6,0],  [8,0],  [9,0],  [11,0],  [13,0],  [16,0],  [19,0],  [22,0],  [25,0],  [29,0],  [32,0],  [36,0],  [40,0]],
  H7:  [[10,0], [12,0], [15,0], [18,0],  [21,0],  [25,0],  [30,0],  [35,0],  [40,0],  [46,0],  [52,0],  [57,0],  [63,0]],
  H8:  [[14,0], [18,0], [22,0], [27,0],  [33,0],  [39,0],  [46,0],  [54,0],  [63,0],  [72,0],  [81,0],  [89,0],  [97,0]],
  H9:  [[25,0], [30,0], [36,0], [43,0],  [52,0],  [62,0],  [74,0],  [87,0],  [100,0], [115,0], [130,0], [140,0], [155,0]],
  G7:  [[12,2], [16,4], [20,5], [24,6],  [28,7],  [34,9],  [40,10], [47,12], [54,14], [61,15], [69,17], [75,18], [83,20]],
  F8:  [[20,6], [28,10],[35,13],[43,16], [53,20], [64,25], [76,30], [90,36], [106,43],[122,50],[137,56],[151,62],[165,68]],
  JS7: [[5,-5], [6,-6], [7.5,-7.5],[9,-9],[10.5,-10.5],[12.5,-12.5],[15,-15],[17.5,-17.5],[20,-20],[23,-23],[26,-26],[28.5,-28.5],[31.5,-31.5]],
  K7:  [[0,-10],[3,-9], [5,-10],[6,-12], [6,-15], [7,-18], [9,-21], [10,-25],[12,-28],[13,-33],[16,-36],[17,-40],[18,-45]],
  M7:  [[-2,-12],[0,-12],[0,-15],[0,-18],[0,-21], [0,-25], [0,-30], [0,-35], [0,-40], [0,-46], [0,-52], [0,-57], [0,-63]],
  N7:  [[-4,-14],[-4,-16],[-4,-19],[-5,-23],[-7,-28],[-8,-33],[-9,-39],[-10,-45],[-12,-52],[-14,-60],[-14,-66],[-16,-73],[-17,-80]],
  P7:  [[-6,-16],[-8,-20],[-9,-24],[-11,-29],[-14,-35],[-17,-42],[-21,-51],[-24,-59],[-28,-68],[-33,-79],[-36,-88],[-41,-98],[-45,-108]]
};

export function lookupISOTolerance(nominalMm, zoneCode) {
  if (!nominalMm || nominalMm <= 0 || !zoneCode) return null;
  const code = String(zoneCode).trim();
  const m = code.match(/^([A-HJ-NP-Z]{1,2}|[a-hj-np-z]{1,2})(01|0|[1-9]|1[0-8])$/);
  const isHole = /^[A-Z]/.test(code);
  const stepIdx = NOMINAL_STEPS.findIndex(([lo, hi]) => (lo === 0 ? nominalMm > 0 && nominalMm <= hi : nominalMm > lo && nominalMm <= hi));
  const row = ISO_ZONES_UM[code];
  let esUm = null, eiUm = null, lookupSource = 'table';

  if (stepIdx >= 0 && row) {
    [esUm, eiUm] = row[stepIdx];
  } else if (stepIdx >= 0 && m) {
    const letterRaw = m[1];
    const gradeStr = m[2];
    const gradeNum = gradeStr === '01' ? -1 : parseInt(gradeStr, 10);
    const it = ISO_IT_UM[gradeStr]?.[stepIdx];
    const letter = letterRaw.toLowerCase();
    if (it != null) {
      lookupSource = 'iso286_formula';
      if (letter === 'js') {
        esUm = +(it / 2).toFixed(2);
        eiUm = -esUm;
      } else if (SHAFT_ES_UM[letter]) {
        const shaftEs = SHAFT_ES_UM[letter][stepIdx];
        if (!isHole) {
          esUm = shaftEs;
          eiUm = shaftEs - it;
        } else {
          // Holes A..H: EI = -es, ES = EI + IT
          eiUm = -shaftEs;
          esUm = eiUm + it;
        }
      } else if (letter === 'k' || SHAFT_EI_UM[letter]) {
        const shaftEi = letter === 'k'
          ? ((gradeNum >= 4 && gradeNum <= 7) ? SHAFT_EI_UM.k_fine[stepIdx] : SHAFT_EI_UM.k_coarse[stepIdx])
          : SHAFT_EI_UM[letter][stepIdx];
        if (!isHole) {
          eiUm = shaftEi;
          esUm = shaftEi + it;
        } else {
          // Holes K..Z: ES = -ei (+ Delta for K,M,N grade<=8 and P..Z grade<=7)
          let delta = 0;
          if (gradeNum >= 3 && ((['k', 'm', 'n'].includes(letter) && gradeNum <= 8) || (!['k', 'm', 'n'].includes(letter) && gradeNum <= 7))) {
            const itPrev = ISO_IT_UM[String(gradeNum - 1)]?.[stepIdx];
            if (itPrev != null) delta = it - itPrev;
          }
          esUm = -shaftEi + delta;
          eiUm = esUm - it;
        }
      }
    }
  }

  if (esUm == null || eiUm == null) {
    const validSyntax = !!m;
    return { supported: false, validSyntax, isHole, zoneCode: code };
  }
  const nomTen = toUm(nominalMm);
  const esTen = Math.round(esUm * 10);
  const eiTen = Math.round(eiUm * 10);
  return {
    supported: true,
    validSyntax: true,
    isHole,
    zoneCode: code,
    lookupSource,
    upperDevMm: fromUm(esTen),
    lowerDevMm: fromUm(eiTen),
    maxLimitMm: fromUm(nomTen + esTen),
    minLimitMm: fromUm(nomTen + eiTen),
    bandwidthMm: fromUm(esTen - eiTen)
  };
}

// GB/T 1804-2000 General Linear Tolerance Table (± mm)
export function lookupGeneralLinearTol(nominalMm, grade = 'm') {
  const g = String(grade || 'm').toLowerCase();
  const table = {
    f: [[0.5,3,0.05],[3,6,0.05],[6,30,0.1],[30,120,0.15],[120,400,0.2],[400,1000,0.3],[1000,2000,0.5]],
    m: [[0.5,3,0.1], [3,6,0.1], [6,30,0.2],[30,120,0.3], [120,400,0.5],[400,1000,0.8],[1000,2000,1.2]],
    c: [[0.5,3,0.2], [3,6,0.3], [6,30,0.5],[30,120,0.8], [120,400,1.2],[400,1000,2.0],[1000,2000,3.0]],
    v: [[0.5,3,null],[3,6,0.5], [6,30,1.0],[30,120,1.5], [120,400,2.5],[400,1000,4.0],[1000,2000,6.0]]
  }[g];
  if (!table || !nominalMm) return null;
  const hit = table.find(([lo, hi]) => (lo === 0.5 ? nominalMm >= 0.5 && nominalMm <= hi : nominalMm > lo && nominalMm <= hi));
  return hit ? hit[2] : null;
}

// GB/T 1804-2000 General Angular Tolerance Table (short side length mm -> ± deg)
export function lookupGeneralAngularTol(shortSideMm = 30, grade = 'm') {
  const g = String(grade || 'm').toLowerCase();
  const table = {
    f: [[0,10,1.0],[10,50,0.5],[50,120,1/3],[120,400,1/6],[400,1e6,1/12]],
    m: [[0,10,1.0],[10,50,0.5],[50,120,1/3],[120,400,1/6],[400,1e6,1/12]],
    c: [[0,10,1.5],[10,50,1.0],[50,120,0.5],[120,400,0.25],[400,1e6,1/6]],
    v: [[0,10,3.0],[10,50,2.0],[50,120,1.0],[120,400,0.5],[400,1e6,1/3]]
  }[g];
  if (!table) return null;
  const hit = table.find(([lo, hi]) => shortSideMm > lo && shortSideMm <= hi) || table[1];
  return hit ? +hit[2].toFixed(4) : null;
}

// GB/T 193-2003 / ISO 261 Standard Metric Thread Pitch Table (nominal diameter -> { coarse, fine[] })
const METRIC_THREAD_TABLE = {
  1.6: { coarse: 0.35, fine: [0.2] },
  2:   { coarse: 0.4,  fine: [0.25] },
  2.5: { coarse: 0.45, fine: [0.35] },
  3:   { coarse: 0.5,  fine: [0.35] },
  3.5: { coarse: 0.6,  fine: [0.35] },
  4:   { coarse: 0.7,  fine: [0.5] },
  5:   { coarse: 0.8,  fine: [0.5] },
  6:   { coarse: 1.0,  fine: [0.75, 0.5] },
  8:   { coarse: 1.25, fine: [1.0, 0.75] },
  10:  { coarse: 1.5,  fine: [1.25, 1.0, 0.75] },
  12:  { coarse: 1.75, fine: [1.5, 1.25, 1.0] },
  14:  { coarse: 2.0,  fine: [1.5, 1.25, 1.0] },
  16:  { coarse: 2.0,  fine: [1.5, 1.0] },
  18:  { coarse: 2.5,  fine: [2.0, 1.5, 1.0] },
  20:  { coarse: 2.5,  fine: [2.0, 1.5, 1.0] },
  22:  { coarse: 2.5,  fine: [2.0, 1.5, 1.0] },
  24:  { coarse: 3.0,  fine: [2.0, 1.5, 1.0] },
  27:  { coarse: 3.0,  fine: [2.0, 1.5] },
  30:  { coarse: 3.5,  fine: [3.0, 2.0, 1.5] },
  36:  { coarse: 4.0,  fine: [3.0, 2.0, 1.5] }
};
export function lookupMetricThreadSpec(nominalMm, pitchMm = null) {
  const row = METRIC_THREAD_TABLE[nominalMm];
  if (!row) return { standardDiameter: false, nominalMm, pitchMm };
  if (pitchMm == null) {
    return { standardDiameter: true, nominalMm, pitchMm: row.coarse, series: 'coarse_default', validPitch: true, row };
  }
  const isCoarse = Math.abs(pitchMm - row.coarse) < 0.005;
  const isFine = row.fine.some(p => Math.abs(pitchMm - p) < 0.005);
  return {
    standardDiameter: true,
    nominalMm,
    pitchMm,
    series: isCoarse ? 'coarse' : (isFine ? 'fine' : 'non_standard'),
    validPitch: isCoarse || isFine,
    row
  };
}

// 3. Structured Annotation Parsers (L1 -> L2/L3/L4/L5 EDM)
function parseBalloonNums(str) {
  const nums = [];
  for (const m of String(str || '').matchAll(/【(\d+)】/g)) nums.push(+m[1]);
  return nums;
}

function parseSignedNum(s) {
  if (s == null) return null;
  const clean = String(s).trim().replace(/−/g, '-').replace(/°/g, '');
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export function parseDimensionSpec(item) {
  const raw = String(item.value || '').trim();
  const balloons = parseBalloonNums(item.label);
  const baseObj = {
    id: item.id,
    item,
    raw,
    label: item.label,
    page: item.page,
    box: item.box,
    source: item.source || 'PDF',
    balloons
  };

  // Reference dimension in parentheses: e.g. "(⌀48.0)", "(33)", "(4-R3.50)"
  const refMatch = raw.match(/^[（(]\s*(?:(\d{1,2})\s*[-×xX]\s*)?([ØΦφ⌀RrMm])?\s*(\d+(?:\.\d+)?)\s*(°|mm)?\s*(.*?)[)）]$/i);
  if (refMatch) {
    const hasExtraTol = /[±+\-−/]/.test(refMatch[5] || '');
    const isAng = refMatch[4] === '°';
    return {
      ...baseObj,
      kind: 'dimension',
      quantity: refMatch[1] ? +refMatch[1] : 1,
      prefix: refMatch[2] ? (/[ØΦφ⌀]/.test(refMatch[2]) ? '⌀' : refMatch[2].toUpperCase()) : '',
      nominal: +refMatch[3],
      unit: isAng ? 'deg' : 'mm',
      unitSource: refMatch[4] ? `局部显式标注 (${refMatch[4]})` : '图纸默认声明 (mm)',
      isAngular: isAng,
      tolType: 'reference',
      hasInvalidRefTol: hasExtraTol
    };
  }

  // Strip auxiliary trailing clause like "，在L2处测量" or "|8"
  const cleaned = raw.replace(/[＋－]/g, c => c === '＋' ? '+' : '-').replace(/，.*$/, '').replace(/\s*\|\d+\s*$/, '').trim();

  // Check boxed theoretical exact dimension: [50] or item.boxedExact
  const boxTxtMatch = cleaned.match(/^\[\s*([ØΦφ⌀Rr])?\s*(\d+(?:\.\d+)?)\s*\]$/);
  if (boxTxtMatch || (item.boxedExact && /^\d+(?:\.\d+)?$/.test(cleaned))) {
    const nom = boxTxtMatch ? +boxTxtMatch[2] : +cleaned;
    return {
      ...baseObj,
      kind: 'dimension',
      quantity: 1,
      prefix: boxTxtMatch?.[1] ? '⌀' : '',
      nominal: nom,
      unit: 'mm',
      unitSource: '图纸默认声明 (mm)',
      isAngular: false,
      tolType: 'theoretical',
      minLimit: nom,
      maxLimit: nom
    };
  }

  // Quantity prefix: "4-⌀8.5", "4×⌀3", "2 x R3"
  let rest = cleaned;
  let quantity = 1;
  const qm = rest.match(/^(\d{1,2})\s*(?:[-×xX]\s*)(?=[ØΦφ⌀RrMmCc\d]|DIA)/);
  if (qm) {
    quantity = +qm[1];
    rest = rest.slice(qm[0].length).trim();
  }
  rest = rest.replace(/^DIA\s*/i, '⌀');

  // Prefix: ⌀, R, M, C
  let prefix = '';
  const pm = rest.match(/^([ØΦφ⌀RrMmCc])\s*(?=\d)/);
  if (pm) {
    const ch = pm[1];
    prefix = /[ØΦφ⌀]/.test(ch) ? '⌀' : ch.toUpperCase();
    rest = rest.slice(pm[0].length).trim();
  }

  // Extract nominal value & optional degree symbol
  const nm = rest.match(/^(\d+(?:\.\d+)?)\s*(°)?\s*([\s\S]*)$/);
  if (!nm) return null;
  const nominal = +nm[1];
  const isAngular = nm[2] === '°';
  const unit = isAngular ? 'deg' : 'mm';
  const tailRaw = (nm[3] || '').trim();
  const explicitUnit = isAngular ? '°' : (/\bmm\b/i.test(tailRaw) ? 'mm' : null);
  const unitSource = explicitUnit ? `局部显式标注 (${explicitUnit})` : '图纸默认声明 (mm)';

  // Hole / thread depth, pitch, tolerance class & through-hole extraction (§3.3 & §3.5)
  let holeSubType = null, depthMm = null, threadPitch = null, threadTolClass = null;
  if (prefix === 'M') {
    const pitchM = tailRaw.match(/^[×xX]\s*(\d+(?:\.\d+)?)/);
    if (pitchM) threadPitch = +pitchM[1];
    const tClassM = tailRaw.match(/\b([4-8][HhGg](?:[4-8][HhGg])?)\b/);
    if (tClassM) threadTolClass = tClassM[1];
    holeSubType = '螺纹孔';
  }
  const depthM = tailRaw.match(/(?:深度?|DP|↧)\s*(\d+(?:\.\d+)?)/i);
  if (depthM) {
    depthMm = +depthM[1];
    if (!holeSubType) holeSubType = '盲孔';
  } else if (/通孔|THRU/i.test(tailRaw)) {
    holeSubType = holeSubType ? `${holeSubType}(通孔)` : '通孔';
  } else if (/沉孔|⌴|CBORE/i.test(tailRaw)) {
    holeSubType = '沉孔';
  }
  const tail = tailRaw
    .replace(/^[×xX]\s*\d+(?:\.\d+)?\s*/, '')
    .replace(/(?:-\s*)?\b[4-8][HhGg](?:[4-8][HhGg])?\b/g, '')
    .replace(/(?:深度?|DP|↧)\s*\d+(?:\.\d+)?\s*(?:mm)?/i, '')
    .replace(/(?:通孔|THRU|均布|EQS)/gi, '')
    .trim();
  const extraMeta = { unitSource, holeSubType, depthMm, threadPitch, threadTolClass };

  // Case A: Symmetric tolerance ±val (e.g. "±0.05", "± 0.1 mm")
  const sym = tail.match(/^±\s*(\d+(?:\.\d+)?)°?(?:\s*mm)?$/i);
  if (sym) {
    const t = +sym[1];
    return {
      ...baseObj, ...extraMeta, kind: 'dimension', quantity, prefix, nominal, unit, isAngular,
      tolType: 'symmetric', upperDev: t, lowerDev: -t,
      maxLimit: isAngular ? +(nominal + t).toFixed(4) : fromUm(toUm(nominal) + toUm(t)),
      minLimit: isAngular ? +(nominal - t).toFixed(4) : fromUm(toUm(nominal) - toUm(t)),
      bandwidth: +(2 * t).toFixed(4)
    };
  }

  // Case B: Asymmetric stacked deviations "+0.04/−0.08", "(+0.04 / -0.08)", "−0.02/−0.05", "+1°/−0°"
  const asymTail = tail.replace(/\s*mm$/i, '').trim()
    .replace(/([0-9°])[ \t]*\r?\n\s*(?=[+\-−]\d)/, '$1/');
  const asym = asymTail.match(/^\(?\s*([+\-−]?\d+(?:\.\d+)?)°?\s*\/\s*([+\-−]?\d+(?:\.\d+)?)°?\s*\)?$/);
  if (asym) {
    const up = parseSignedNum(asym[1]);
    const lo = parseSignedNum(asym[2]);
    const validOrder = up != null && lo != null && up > lo;
    return {
      ...baseObj, ...extraMeta, kind: 'dimension', quantity, prefix, nominal, unit, isAngular,
      tolType: 'asymmetric', upperDev: up, lowerDev: lo,
      upperRaw: asym[1], lowerRaw: asym[2],
      validOrder,
      maxLimit: up != null ? (isAngular ? +(nominal + up).toFixed(4) : fromUm(toUm(nominal) + toUm(up))) : null,
      minLimit: lo != null ? (isAngular ? +(nominal + lo).toFixed(4) : fromUm(toUm(nominal) + toUm(lo))) : null,
      bandwidth: (up != null && lo != null) ? fromUm(toUm(up) - toUm(lo)) : null
    };
  }

  // Case C: ISO Tolerance Zone Code: e.g. "h6", "H7", "H7 (+0.018/0)"
  const iso = tail.match(/^([A-HJ-ZCDE]{1,2}\d{1,2}|[a-hj-zcde]{1,2}\d{1,2})(?:\s*\(([+\-−]?\d+(?:\.\d+)?)\s*\/\s*([+\-−]?\d+(?:\.\d+)?)\))?$/);
  if (iso) {
    const zoneCode = iso[1];
    const isoLookup = !isAngular ? lookupISOTolerance(nominal, zoneCode) : null;
    const explicitUp = iso[2] != null ? parseSignedNum(iso[2]) : null;
    const explicitLo = iso[3] != null ? parseSignedNum(iso[3]) : null;
    const up = isoLookup?.supported ? isoLookup.upperDevMm : explicitUp;
    const lo = isoLookup?.supported ? isoLookup.lowerDevMm : explicitLo;
    return {
      ...baseObj, ...extraMeta, kind: 'dimension', quantity, prefix, nominal, unit, isAngular,
      tolType: 'iso_zone', isoZone: zoneCode, isoLookup,
      explicitUp, explicitLo,
      upperDev: up, lowerDev: lo,
      maxLimit: up != null ? fromUm(toUm(nominal) + toUm(up)) : null,
      minLimit: lo != null ? fromUm(toUm(nominal) + toUm(lo)) : null,
      bandwidth: (up != null && lo != null) ? fromUm(toUm(up) - toUm(lo)) : null
    };
  }

  // Case D: Single limit MAX / min (e.g. "R3.5 MAX", "0.08 max", "0.20max", "6.0 min")
  const lim = tail.match(/^(MAX|min|MIN)(?:\s*mm)?$/i);
  if (lim || /^(?:min|MAX)\s+/i.test(cleaned)) {
    const isMax = /max/i.test(lim ? lim[1] : cleaned);
    return {
      ...baseObj, ...extraMeta, kind: 'dimension', quantity, prefix, nominal, unit, isAngular,
      tolType: isMax ? 'limit_max' : 'limit_min',
      maxLimit: isMax ? nominal : null,
      minLimit: isMax ? null : nominal
    };
  }

  // Case E: Basic untoleranced dimension (e.g. "120 mm", "80", "R0.5", "M6×1.0 深度12")
  if (!tail || /^mm$/i.test(tail)) {
    return {
      ...baseObj, ...extraMeta, kind: 'dimension', quantity, prefix, nominal, unit, isAngular,
      tolType: 'none'
    };
  }

  return null;
}

export function parseGDTSpec(item) {
  const raw = String(item.value || '').trim();
  const m = raw.match(/^([⊥▱∥≡○⌭◎⌖↗⇗∠])\s*(.*)$/);
  if (!m) return null;
  const symbol = m[1];
  const gdtMap = {
    '▱': { name: '平面度', cls: 'form' },
    '○': { name: '圆度', cls: 'form' },
    '⌭': { name: '圆柱度', cls: 'form' },
    '⊥': { name: '垂直度', cls: 'orientation' },
    '∥': { name: '平行度', cls: 'orientation' },
    '∠': { name: '倾斜度', cls: 'orientation' },
    '⌖': { name: '位置度', cls: 'location' },
    '◎': { name: '同轴度', cls: 'location' },
    '≡': { name: '对称度', cls: 'location' },
    '↗': { name: '圆跳动', cls: 'runout' },
    '⇗': { name: '全跳动', cls: 'runout' }
  };
  // Strip trailing Chinese measurement notes (e.g. "，在L2处测量", "，同轴度,在L3和L4测量") before parsing datum letters
  const coreBody = m[2].replace(/[，,]\s*(?:在\s*L|同轴度|测量|局部|全长).*$/i, '').trim();
  const parts = coreBody.split(/\||，(?:公共)?基准\s*/).map(s => s.trim()).filter(Boolean);
  const tolSeg = parts[0] || '';
  const zoneDiameter = /[ØΦφ⌀]/.test(tolSeg);
  const modifier = /Ⓜ|\bM\b/.test(tolSeg) ? 'M' : (/Ⓛ/.test(tolSeg) ? 'L' : '');
  const vm = tolSeg.match(/(\d+(?:\.\d+)?)/);
  const value = vm ? +vm[1] : null;
  const datums = [];
  const rawDatumSeq = [];
  const datumEntries = [];
  let datumSlotCount = 0;
  for (const seg of parts.slice(1)) {
    const cleanSeg = seg.replace(/\bL\d+(?:-[A-Z])?\b/g, '').trim();
    if (!cleanSeg) continue;
    const commonMatch = cleanSeg.match(/\b([A-Z])-([A-Z])\b/);
    if (commonMatch) {
      datumSlotCount++;
      datumEntries.push({ type: 'common', raw: `${commonMatch[1]}-${commonMatch[2]}`, letters: [commonMatch[1], commonMatch[2]] });
    }
    // Support indexed datum targets like M1 / P1 as well as standard single-letter datums A / B / P
    let foundInSeg = false;
    for (const dm of cleanSeg.matchAll(/\b([A-Z]\d)\b|\b([A-Z])\b|([A-Z])(?=-)|(?<=-)([A-Z])/g)) {
      const ch = dm[1] || dm[2] || dm[3] || dm[4];
      if (!ch) continue;
      foundInSeg = true;
      rawDatumSeq.push(ch);
      if (!datums.includes(ch)) datums.push(ch);
      if (!commonMatch) datumEntries.push({ type: dm[1] ? 'target' : 'single', raw: ch, letters: [ch] });
    }
    if (foundInSeg && !commonMatch) datumSlotCount++;
  }
  const duplicateDatums = rawDatumSeq.filter((d, idx) => rawDatumSeq.indexOf(d) !== idx);
  return {
    id: item.id,
    item,
    raw,
    symbol,
    name: gdtMap[symbol]?.name || '几何公差',
    gdtClass: gdtMap[symbol]?.cls || 'other',
    zoneDiameter,
    modifier,
    value,
    datums,
    rawDatumSeq,
    datumSlotCount,
    duplicateDatums: [...new Set(duplicateDatums)],
    datumEntries,
    balloons: parseBalloonNums(item.label),
    page: item.page,
    box: item.box
  };
}

export function parseRoughnessSpec(item) {
  const raw = String(item.value || '').trim();
  const m = raw.match(/^(Ra|Rz|Ry|Rq|▽+)\s*(\d+(?:\.\d+)?)\s*(max|min)?\s*(?:[μµu]m)?$/i);
  if (!m && !/粗糙度/.test(item.label) && !/^(Ra|Rz|Ry|Rq)\s*\d/i.test(raw)) return null;
  const vm = m || raw.match(/^()(\d+(?:\.\d+)?)\s*(max|min)?\s*(?:[μµu]m)?$/i);
  if (!vm) return {id:item.id, item, raw, param:'UNPARSED', value:null, unit:null,
    page:item.page, box:item.box, balloons:parseBalloonNums(item.label)};
  const param = vm[1] && !/^▽/.test(vm[1]) ? vm[1][0].toUpperCase() + vm[1].slice(1).toLowerCase() : 'UNSPECIFIED';
  const limitType = vm[3] ? vm[3].toLowerCase() : null;
  return {
    id: item.id,
    item,
    raw,
    param,
    value: +vm[2],
    limitType,
    unit: 'μm',
    page: item.page,
    box: item.box,
    balloons: parseBalloonNums(item.label)
  };
}

function boxEdgeDist(a, b) {
  if (!a || !b) return Infinity;
  const dx = Math.max(0, Math.max(a[0] - (b[0] + b[2]), b[0] - (a[0] + a[2])));
  const dy = Math.max(0, Math.max(a[1] - (b[1] + b[3]), b[1] - (a[1] + a[3])));
  return Math.hypot(dx, dy);
}

// Build 5-Layer Engineering Drawing Model (EDM)
export function buildEDM(doc, preflight = null, roleOverrides = {}) {
  const items = doc?.items || [];
  const basic = items.filter(i => i.category === '基本信息');
  const revItems = items.filter(i => i.category === '版本记录');
  const noteItems = items.filter(i => i.category === '技术要求');

  const findBasic = re => basic.find(b => re.test(b.label) && String(b.value || '').trim())?.value?.trim() || '';
  const findBasicItem = re => basic.find(b => re.test(b.label) && String(b.value || '').trim()) || null;

  const variantItems = items.filter(i => i.variantSpec);
  const rawPartCode = findBasic(/零件编码|CODE/i);
  const resolvedPartCode = (variantItems.length && (!rawPartCode || /左上表/.test(rawPartCode)))
    ? `${variantItems.map(v => v.variantSpec.code).join(' / ')}${rawPartCode ? ` (${rawPartCode})` : ''}`
    : rawPartCode;

  const materialItems = basic.filter(i => /材料|材质|MATERIAL/i.test(i.label) && String(i.value || '').trim());
  const materialConflict = new Set(materialItems.map(i => i.value.trim().toUpperCase())).size > 1;
  const metadata = {
    docName: doc?.name || '',
    partName: findBasic(/零件名称|物料名称|产品名称|品名|PART\s*NAME/i),
    partNameItem: findBasicItem(/零件名称|物料名称|产品名称|品名|PART\s*NAME/i),
    drawingNo: findBasic(/图纸编号|图号|图样代号|DWG|DRAWING/i),
    drawingNoItem: findBasicItem(/图纸编号|图号|图样代号|DWG|DRAWING/i),
    partCode: resolvedPartCode,
    modelSpec: findBasic(/规格型号|物料规格|产品型号|型号|MODEL|SPEC/i),
    modelSpecItem: findBasicItem(/规格型号|物料规格|产品型号|型号|MODEL|SPEC/i),
    material: materialConflict ? '' : findBasic(/材料|材质|MATERIAL/i),
    materialConflict, materialItems,
    materialItem: findBasicItem(/材料|材质|MATERIAL/i),
    surfaceFinish: findBasic(/表面处理|表面防护|FINISH/i),
    heatTreatment: findBasic(/热处理|HEAT\s*TREATMENT/i),
    scale: findBasic(/比例|SCALE/i),
    scaleItem: findBasicItem(/比例|SCALE/i),
    revision: findBasic(/二维图版本|2D\s*版本|^版本$|REVISION|2D\s*REV/i) || findBasic(/版本|REV/i),
    revisionItem: findBasicItem(/二维图版本|2D\s*版本|^版本$|REVISION|2D\s*REV/i) || findBasicItem(/版本|REV/i),
    rev3D: findBasic(/三维模型版本|3D\s*版本|3D\s*REV/i),
    rev3DItem: findBasicItem(/三维模型版本|3D\s*版本|3D\s*REV/i),
    titleGenTol: findBasic(/未注.*公差|无指示.*公差|一般公差|GENERAL\s*TOL/i),
    titleGenTolItem: findBasicItem(/未注.*公差|无指示.*公差|一般公差|GENERAL\s*TOL/i),
    placeholderItems: basic.filter(b => /#[A-Za-z0-9_]+#|待定|TBD|\?\?\?/i.test(b.value)),
    sheetSize: findBasic(/图幅|SIZE/i) || preflight?.inferredSheet || '',
    projection: findBasic(/投影|视角|PROJECTION/i) || (items.find(i => /PROJECTION|视角|第一角|第三角/i.test(i.value))?.value || ''),
    drawnBy: findBasic(/制图人|设计|DRAWN/i),
    checkedBy: findBasic(/审核人?|CHECKED/i),
    approvedBy: findBasic(/批准人?|APPROVED/i),
    weight: findBasic(/重量|质量|WEIGHT/i),
    sheetPage: findBasic(/页次|页码|SHEET/i),
    date: findBasic(/日期|DATE/i),
    revisions: revItems.map(r => {
      const vm = (r.label + ' ' + r.value).match(/(?:版本|Rev\.?)\s*([A-Z0-9.]+)/i);
      return { id: r.id, rev: vm ? vm[1] : '', label: r.label, text: r.value, item: r };
    })
  };

  // L2 Specifications
  const dimensions = [];
  const unresolvedDimensions = [];
  const gdts = [];
  const roughness = [];
  const datumsDefined = [];

  for (const it of items) {
    if (/^基准\s*[A-Z]\d?$/.test(it.label) || (/^[A-Z]\d?$/.test(it.value) && /基准/.test(it.label))) {
      const dm = (it.value || it.label).match(/([A-Z]\d?)$/);
      if (dm) datumsDefined.push({ letter: dm[1], id: it.id, item: it });
      continue;
    }
    // Also recognize explicit datum target labels on drawing (e.g. M1 / M 1 / P1; exclude title-block sheet sizes A0~A4)
    if (it.category !== '基本信息' && String(it.value || '').trim().length <= 16) {
      const mTargets = String(it.value || '').match(/\b([A-Z])\s*(\d)\b/g);
      if (mTargets) {
        for (const mt of mTargets) {
          const compactMt = mt.replace(/\s+/g, '');
          if (!/^A[0-4]$/.test(compactMt)) datumsDefined.push({ letter: compactMt, id: it.id, item: it });
        }
      }
    }
    const g = parseGDTSpec(it);
    if (g) { gdts.push(g); continue; }
    const r = parseRoughnessSpec(it);
    if (r) { roughness.push(r); continue; }
    if (it.category === '尺寸与公差' && !/特性曲线|电机参数|风机参数|抱闸参数|接线定义/.test(it.customTag || '')) {
      const d = parseDimensionSpec(it);
      if (d) dimensions.push(d);
      else unresolvedDimensions.push(it);
    }
  }

  // Parse Global General Tolerance from Technical Requirements OR Title Block
  const allNotesText = noteItems.map(n => n.value).join(' ； ');
  let generalTolerance = null;
  const gbt1804 = (allNotesText + ' ' + metadata.titleGenTol).match(/(?:GB\/?T\s*1804|ISO\s*2768)\s*[-—:：]?\s*([fmcvFMCV])(?:\s*([HKL]))?/);
  const explicitGenPm = allNotesText.match(/(?:未注|无指示|一般|普通)[^。；\n]{0,22}(?:公差|允许差)[^±\d。；\n]{0,18}±\s*(\d+(?:\.\d+)?)\s*(?:mm)?/) ||
    allNotesText.match(/尺寸(?:公差|允许差)[^±\d。；\n]{0,12}±\s*(\d+(?:\.\d+)?)\s*(?:mm)?/) ||
    metadata.titleGenTol.match(/±\s*(\d+(?:\.\d+)?)/);
  const segmentedGenTable = /普通尺寸[允多]许差|无指示尺寸[允多]许差根据普通[允多]许差/.test(allNotesText);
  if (gbt1804) {
    generalTolerance = { type: 'standard', standard: gbt1804[0].toUpperCase().includes('ISO') ? 'ISO 2768' : 'GB/T 1804', grade: gbt1804[1].toLowerCase(), geomGrade: gbt1804[2] || null };
  } else if (segmentedGenTable) {
    const tolTableItem = noteItems.find(n => /未注公差表|普通尺寸允许差/.test(`${n.label} ${n.value}`));
    const tolScopeText = tolTableItem ? tolTableItem.value : '';
    const pmMatches = [...tolScopeText.matchAll(/±\s*(\d+(?:\.\d+)?)/g)].map(m => +m[1]).filter(n => n > 0 && n <= 1.0);
    generalTolerance = { type: 'standard', standard: '图面普通尺寸允许差表', grade: pmMatches.length ? `分段±${Math.min(...pmMatches)}~±${Math.max(...pmMatches)}mm` : '分段表', geomGrade: null };
  } else if (explicitGenPm) {
    generalTolerance = { type: 'explicit_pm', standard: metadata.titleGenTol ? '标题栏无指示尺寸公差' : '技术要求明示未注公差', explicitMm: +explicitGenPm[1] };
  }
  const hasGeneralFilletChamfer = /未注(?:圆角|倒角)|SHARP\s*EDGES\s*\d|CHAMFER|R\s*\d+(?:\.\d+)?/i.test(allNotesText);
  const hasBurrClause = /毛刺|毛口|飞边|锐边|DEBURR|SHARP\s*EDGES/i.test(allNotesText);

  // Resolve effective limits (inherited general tolerances) on untoleranced dimensions
  for (const d of dimensions) {
    if (d.minLimit != null && d.maxLimit != null) {
      d.effectiveUpperDev = d.upperDev ?? 0;
      d.effectiveLowerDev = d.lowerDev ?? 0;
      d.effectiveMinLimit = d.minLimit;
      d.effectiveMaxLimit = d.maxLimit;
      d.tolSource = d.tolType === 'iso_zone' ? `ISO公差带(${d.isoZone})` : '显式局部公差';
    } else if (d.tolType === 'none' && d.prefix !== 'M' && generalTolerance) {
      let gtVal = null;
      if (d.isAngular) {
        if (generalTolerance.type === 'standard' && /^[fmcv]$/i.test(generalTolerance.grade || '')) {
          gtVal = lookupGeneralAngularTol(30, generalTolerance.grade);
        }
      } else if (generalTolerance.type === 'standard' && /^[fmcv]$/i.test(generalTolerance.grade || '')) {
        gtVal = lookupGeneralLinearTol(d.nominal, generalTolerance.grade);
      } else if (generalTolerance.type === 'explicit_pm' && Number.isFinite(generalTolerance.explicitMm)) {
        gtVal = generalTolerance.explicitMm;
      }
      if (gtVal != null) {
        d.inheritedGeneralTol = gtVal;
        d.effectiveUpperDev = gtVal;
        d.effectiveLowerDev = -gtVal;
        d.effectiveMaxLimit = d.isAngular ? +(d.nominal + gtVal).toFixed(4) : fromUm(toUm(d.nominal) + toUm(gtVal));
        d.effectiveMinLimit = d.isAngular ? +(d.nominal - gtVal).toFixed(4) : fromUm(toUm(d.nominal) - toUm(gtVal));
        d.tolSource = generalTolerance.type === 'standard'
          ? `${generalTolerance.standard}-${generalTolerance.grade}`
          : `${generalTolerance.standard}(±${gtVal}mm)`;
      }
    }
  }

  // L5 Part Family Inference (Ontology-aware domain classification — fine-grained by part × material × process)
  const partText = [metadata.partName || metadata.docName, metadata.modelSpec].filter(Boolean).join(' ');
  const nameAndMat = [partText, metadata.material].join(' ');
  const hasMotorElectricalTable = /额定功率|额定转矩|峰值转矩|线反电势|转子惯量|冷却方式|抱闸参数|Motor\s*parameter/i.test(allNotesText);
  const isPlasticMat = /PA66|PA6|PBT|POM|ABS|PC\b|PP\b|PEEK|GF\d|注塑|塑料|模塑/i.test(`${metadata.material} ${allNotesText}`);
  const isCopperTerminalMat = /C2680|H65|H62|C5191|C5210|C1100|T2|黄铜|磷铜|紫铜|铜带|镀锡/i.test(`${metadata.material} ${allNotesText}`);
  let partFamily = 'general_machined';
  if (/伺服电机|步进电机|驱动电机|永磁同步电机|交流电机|直流电机|马达总成|SERVO\s*MOTOR/i.test(partText) || hasMotorElectricalTable) partFamily = 'motor_assembly';
  else if (/组件|总成|装配|ASSY|ASSEMBLY/i.test(partText)) partFamily = 'assembly_sub';
  else if (/O\s*环|O形圈|密封圈|防水圈|油封|NBR|EPDM|FKM|硅橡胶/i.test(nameAndMat)) partFamily = 'elastomer_seal';
  else if (/端子|插片|弹片|触片|TERMINAL|CONTACT/i.test(partText) || (isCopperTerminalMat && !/壳|盒|轴|齿轮/.test(partText))) partFamily = 'terminal_contact';
  else if (/齿轮盒|减速盒|GEARBOX/i.test(partText) || (/壳体|端盖|外罩|HOUSING|COVER/i.test(partText) && isPlasticMat)) partFamily = 'plastic_housing';
  else if (/轴(?!承座|承端盖)|SHAFT|SPINDLE|ROTOR/i.test(partText)) partFamily = 'motor_shaft';
  else if (/轴承座|端盖|机壳|壳体|大壳|小壳|HOUSING|BRACKET|COVER|FLANGE|BDJ3|SGCD|SPCC/i.test(nameAndMat)) partFamily = 'housing_cover';
  else if (/齿轮|蜗轮|蜗杆|GEAR|PINION|WORM/i.test(partText)) partFamily = 'gear';
  else if (isPlasticMat) partFamily = 'plastic_molded';
  else if (/板|支架|PLATE|MOUNT/i.test(partText)) partFamily = 'plate_bracket';

  // L3 Geometric Feature Occurrence Recovery & Annotation-Feature Binding
  const features = dimensions.map((d, idx) => {
    const fid = `F${String(idx + 1).padStart(2, '0')}`;
    let featureType = 'LinearDimension';
    if (d.prefix === '⌀') {
      if (d.isoLookup) featureType = d.isoLookup.isHole ? 'CylindricalHole' : 'CylindricalShaft';
      else if (d.quantity > 1) featureType = 'PatternHoles';
      else if (partFamily === 'motor_shaft') featureType = 'CylindricalShaft';
      else if (/孔|BORE|HOLE/i.test(d.label)) featureType = 'CylindricalHole';
      else if (d.tolType === 'asymmetric' && d.upperDev <= 0 && partFamily !== 'housing_cover') featureType = 'CylindricalShaft';
      else featureType = partFamily === 'housing_cover' ? 'CylindricalFeature' : 'CylindricalFeature';
    } else if (d.prefix === 'R') featureType = 'FilletOrRadius';
    else if (d.prefix === 'M') featureType = 'ThreadFeature';
    else if (d.prefix === 'C' || d.isAngular) featureType = 'ChamferOrAngle';

    const defaultRole = roleOverrides[d.id] || 'UNCONFIRMED';
    const dwgTag = (metadata.drawingNo || metadata.partCode || 'DWG').replace(/\s+/g, '');
    const revTag = (metadata.revision || '0').replace(/\s+/g, '');
    const valueTypeMap = {
      limit_min: '单边下限 (min)',
      limit_max: '单边上限 (MAX)',
      theoretical: '理论正确尺寸 [X]',
      reference: '参考尺寸 (X)',
      iso_zone: 'ISO 公差带代号',
      asymmetric: '双行极限偏差',
      symmetric: '对称 ± 公差',
      none: d.isAngular ? '未注角度尺寸' : '未注自由尺寸'
    };
    const targetCardinality = d.quantity > 1
      ? `多目标孔组 (×${d.quantity})`
      : (d.prefix === '⌀' ? '单圆柱要素' : (d.prefix === 'R' ? '圆角/半径要素' : '两端点/间距'));
    return {
      featureId: fid,
      objectId: `${dwgTag}@R${revTag}#P${d.page}/${fid}`,
      featureType,
      dim: d,
      functionalRole: defaultRole,
      valueType: valueTypeMap[d.tolType] || '工程尺寸',
      unitSource: d.unitSource || (d.isAngular ? '局部显式标注 (°)' : '图纸默认声明 (mm)'),
      targetCardinality,
      scope: d.quantity > 1 ? `孔组阵列 (×${d.quantity})` : (d.tolType === 'theoretical' ? '理论基准网格' : '局部几何特征'),
      provenance: d.source === 'OCR' ? '局部OCR观测' : (d.tolType === 'iso_zone' ? '矢量观测+国标查表派生' : 'PDF矢量直接观测'),
      verificationStatus: !d.item?.review ? 'confirmed' : 'unverified',
      linkedGDTs: [],
      linkedRoughness: []
    };
  });

  // Bind GD&T & Roughness annotations to nearest plausible geometric feature on same page (L3 refersToFeature)
  const cylFeatures = features.filter(f => f.featureType.startsWith('Cylindrical') || f.featureType === 'PatternHoles');
  for (const g of gdts) {
    const cands = (cylFeatures.length ? cylFeatures : features).filter(f => f.dim.page === g.page);
    let best = null, bestD = Infinity;
    for (const f of cands) {
      const d = boxEdgeDist(g.box, f.dim.box);
      if (d < bestD) { bestD = d; best = f; }
    }
    if (best && bestD <= 0.22) {
      best.linkedGDTs.push(g);
      g.targetFeatureId = best.featureId;
    }
  }
  for (const r of roughness) {
    // General surface roughness sits near top-right or notes; local roughness sits near feature/leader
    const cands = (cylFeatures.length ? cylFeatures : features).filter(f => f.dim.page === r.page);
    let best = null, bestD = Infinity, runnerUpD = Infinity;
    for (const f of cands) {
      const d = boxEdgeDist(r.box, f.dim.box);
      if (d < bestD) { runnerUpD = bestD; bestD = d; best = f; }
      else if (d < runnerUpD) { runnerUpD = d; }
    }
    const unique = best && bestD <= 0.12 && runnerUpD - bestD >= 0.05;
    const overrideRole = roleOverrides[r.id] || (unique && roleOverrides[best.dim.id]) || 'UNCONFIRMED';
    r.functionalRole = overrideRole;
    if (best && bestD <= 0.26) {
      best.linkedRoughness.push(r);
      r.targetFeature = best;
      r.bindDistance = bestD;
      r.bindRunnerUpDistance = runnerUpD;
      // Proximity binding is only "confident" when close AND clearly closer than any competing feature on the same page
      r.bindConfidence = unique ? 'PROXIMITY_UNIQUE' : 'PROXIMITY_AMBIGUOUS';
    }
  }

  const pdfCnt = items.filter(i => (i.source || 'PDF') === 'PDF').length;
  const ocrCnt = items.filter(i => i.source === 'OCR' || i.source === '增强OCR').length;
  const vlmCnt = items.filter(i => i.source === 'VLM').length;
  const coverageComplete = preflight ? preflight.coverageComplete : (items.length > 0 && (pdfCnt > 0 || ocrCnt > 3 || vlmCnt > 3));

  const edmResult = {
    L1_Observation: {
      totalItems: items.length,
      pdfItems: pdfCnt,
      ocrItems: ocrCnt,
      vlmItems: vlmCnt,
      manualItems: items.filter(i => i.source === '手工').length,
      confirmedItems: items.filter(i => !i.review).length,
      primaryMode: vlmCnt > 0 && pdfCnt === 0 ? '多模态VLM视觉兜底解析' : (preflight?.primaryMode || (pdfCnt > 0 ? 'CAD矢量解析' : '图像OCR解析')),
      coverageComplete,
      qualityDiagnostics: preflight?.qualityDiagnostics || null
    },
    L2_Specifications: {
      metadata,
      dimensions,
      unresolvedDimensions,
      gdts,
      roughness,
      datumsDefined,
      generalTolerance,
      hasGeneralFilletChamfer,
      hasBurrClause,
      techNotes: noteItems
    },
    L3_Features: features,
    L5_Context: {
      partFamily,
      partFamilyLabel: {
        motor_assembly: '电机整机/外形与技术参数图 (MotorAssembly)',
        assembly_sub: '组件/子总成装配图 (Assembly)',
        elastomer_seal: '弹性体橡胶密封件 (SealingRing)',
        terminal_contact: '铜合金冲压/折弯导电端子 (Terminal)',
        plastic_housing: '玻纤增强注塑壳体/齿轮盒 (PlasticHousing)',
        motor_shaft: '电机轴类零件 (Shaft)',
        housing_cover: '金属壳体/大壳/轴承座 (MetalHousing)',
        gear: '齿轮/蜗杆传动件 (Gear)',
        plastic_molded: '塑料模塑件 (PlasticMolded)',
        plate_bracket: '冲压板类/安装支架 (Bracket)',
        general_machined: '通用机加工零件 (Machined)'
      }[partFamily]
    },
    rawDoc: doc
  };
  edmResult.L6_Ontology = enrichWithOntology(edmResult);
  return edmResult;
}

// 3.5 Dynamic Standard Profile Router (adapts applicable standards & citations per drawing!)
function buildStandardProfile(edm) {
  const { L2_Specifications: spec, L5_Context: ctx } = edm;
  const meta = spec.metadata;
  const allItemsText = (edm.rawDoc?.items || []).map(i => `${i.label || ''} ${i.value || ''}`).join(' ');
  const notesText = spec.techNotes.map(n => n.value).join(' ； ');
  const combined = `${meta.docName || ''} ${meta.partName || ''} ${meta.material || ''} ${meta.projection || ''} ${allItemsText}`;
  const pf = ctx.partFamily;

  const hasAS1100 = /\bAS\s*1100\b/i.test(combined);
  const hasASME = /\bASME\s*Y14\.5\b/i.test(combined);
  const hasISO2768 = /\bISO\s*2768\b/i.test(combined);
  const hasJisHardness = /\bJIS\s*[AK]\b/i.test(combined);
  const hasSelfGenTable = spec.generalTolerance?.standard === '图面普通尺寸允许差表';
  const hasStampedSteel = /\b(?:BDJ3|SGCD|SPCC|SPHC|SECC|SUS304)\b/i.test(`${meta.material} ${notesText}`);

  const draftingStd = hasAS1100 ? 'AS 1100.101-1992' : 'GB/T 14689-2008';
  const titleStd = hasAS1100 ? 'AS 1100.101-1992' : 'GB/T 10609.1-2008';
  const gdtStd = hasASME ? 'ASME Y14.5-2018' : 'GB/T 1182-2018';

  let genTolStd = 'GB/T 1804-2000';
  let genTolCustomObj = null;
  let genTolReason = '通用线性与角度未注公差国标基准';
  if (hasSelfGenTable) {
    genTolStd = 'DRAWING-GEN-TOL';
    genTolCustomObj = {
      code: '本图《普通尺寸允许差表》',
      title: `图面明示未注公差标准（${spec.generalTolerance.grade || '分段允许差'}）`,
      category: '00 本图声明标准与条款',
      priority: 'P0',
      sourceType: 'drawing_clause',
      url: ''
    };
    genTolReason = '图纸技术要求自带《普通尺寸允许差表》，优先采用本图自声明依据';
  } else if (hasISO2768) {
    genTolStd = 'ISO 2768-1';
    genTolReason = '图纸技术要求明确声明采用 ISO 2768 一般公差体系';
  } else if (pf === 'plastic_housing' || pf === 'plastic_molded') {
    genTolStd = 'GB/T 14486-2008';
    genTolReason = `识别为${ctx.partFamilyLabel}，按塑料模塑件公差体系校核`;
  } else if (pf === 'terminal_contact' || (pf === 'housing_cover' && hasStampedSteel)) {
    genTolStd = 'GB/T 13914-2013';
    genTolReason = `识别为冲压/折弯类零件（${meta.material || pf}），按冲压件尺寸公差体系校核`;
  } else if (pf === 'elastomer_seal') {
    genTolStd = 'GB/T 3452.1-2005';
    genTolReason = '识别为弹性体 O 形密封圈，按橡胶密封圈尺寸公差体系校核';
  }

  const applicableStandards = [];
  const seenCodes = new Set();
  const addStd = (codeOrObj, scope, triggerSource, reason) => {
    const obj = typeof codeOrObj === 'string' ? STANDARDS_INDEX[codeOrObj] : codeOrObj;
    if (!obj || seenCodes.has(obj.code)) return;
    seenCodes.add(obj.code);
    applicableStandards.push({
      code: obj.code,
      title: obj.title,
      sourceType: obj.sourceType,
      url: obj.url || '',
      scope,
      triggerSource,
      reason
    });
  };

  addStd(draftingStd, '图幅格式与审签/投影', hasAS1100 ? '图栏声明 DRAWN TO AS 1100' : '默认国标制图体系',
    hasAS1100 ? '标题栏明示 AS 1100（第三角投影），优先按 AS 1100 并对照 GB/T 14689 校核' : '采用 GB/T 14689 / GB/T 10609.1 规范图幅与图栏');
  addStd(genTolCustomObj || genTolStd, '未注公差覆盖', hasSelfGenTable ? '图面《普通尺寸允许差表》' : (hasISO2768 ? '图面声明 ISO 2768' : `零件域：${ctx.partFamilyLabel}`), genTolReason);
  if (spec.gdts.length > 0) {
    addStd(gdtStd, '几何公差与基准', hasASME ? '图面声明 ASME Y14.5' : `检出 ${spec.gdts.length} 处 GD&T 公差框`,
      hasASME ? '按图面声明 ASME Y14.5 校验 GD&T 框与基准体系' : '按 GB/T 1182 校验基准完整性与圆柱公差带 ⌀ 标注');
  }

  if (pf === 'elastomer_seal') {
    addStd('GB/T 3452.2-2007', 'O环外观与飞边', `零件域：${ctx.partFamilyLabel}`, '核查分型面合模飞边/错位上限与表面缺陷条款');
    addStd(hasJisHardness ? 'JIS K 6253' : 'GB/T 531.1-2008', '橡胶硬度与物性', hasJisHardness ? '图面注记 JIS A 硬度标尺' : `材料：${meta.material || '橡胶'}`, '核查成品硬度标尺与拉伸/压缩永久变形要求');
  } else if (pf === 'terminal_contact') {
    addStd('GB/T 2059-2017', '铜合金带材规范', `材料：${meta.material || '铜合金端子'}`, '校核黄铜/磷铜带材牌号状态、料厚与折弯防开裂要求');
    addStd('GB/T 13914-2013', '冲压件公差与毛刺', `零件域：${ctx.partFamilyLabel}`, '校核冲裁毛刺方向、折弯回弹与冲压公差合理性');
    addStd('QC/T 29106-2014', '车用端子镀层与电性能', `零件名称：${meta.partName || '端子'}`, '核查表面镀锡/镀银层、防氧化及压接/插拔要求');
  } else if (pf === 'plastic_housing' || pf === 'plastic_molded') {
    addStd('GB/T 14486-2008', '注塑件公差与成型工艺', `材料：${meta.material || '工程塑料'}`, '核查注塑公差、分型线/注胶口禁区、拔模与再生料比例上限');
    addStd('GB/T 30512-2014', '车用环保与禁用物质', '车用塑料壳体合规要求', '核查 RoHS / ELV 环保禁用物质声明');
  } else if (pf === 'assembly_sub') {
    addStd('QC/T 29106-2014', '组件装配与电性能检验', `零件域：${ctx.partFamilyLabel}`, '切换装配图审核模式：聚焦包络定位尺寸、BOM 配套与插拔/导通测试');
  } else if (pf === 'housing_cover') {
    if (hasStampedSteel) addStd('GB/T 13914-2013', '金属冲压/拉深壳体工艺', `材料：${meta.material}`, '金属大壳/板材冲压件按冲压工艺与去毛刺规范核查');
    addStd('GB/T 10125-2021', '防腐镀层与盐雾耐蚀', `零件域：${ctx.partFamilyLabel}`, '核查金属壳体镀层厚度/盐雾/防腐与气密防护条款');
  } else if (pf === 'motor_shaft') {
    addStd('GB/T 275-2015', '轴承位配合与表面质量', `零件域：${ctx.partFamilyLabel}`, '核查电机轴热处理硬度区间及轴承安装面粗糙度');
  } else {
    addStd('GB/T 39568-2020', '微电机通用技术要求', `零件域：${ctx.partFamilyLabel}`, '核查通用机加工去毛刺、未注圆角及工艺条款');
  }

  return {
    draftingSystem: hasAS1100 ? 'AS 1100（澳标 · 第三角投影）' : (hasASME ? 'ASME Y14.5（美标）' : 'GB/T（国家标准体系）'),
    draftingStd,
    titleStd,
    gdtStd,
    genTolStd,
    genTolCustomObj,
    hasAS1100,
    hasASME,
    hasISO2768,
    hasJisHardness,
    hasSelfGenTable,
    hasStampedSteel,
    applicableStandards,
    addStd
  };
}

// Deterministic lightweight FNV-1a fingerprint for EvaluationRun Snapshot traceability
const REVIEW_VERSION = '2.3.0';
function fingerprint(payload) {
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `FP-${h.toString(16).toUpperCase().padStart(8, '0')}`;
}

// 4. Deterministic Engineering Review Rule Engine (Dynamic Standards + Domain Rule Packs + KG V2)
export function runDesignReview(edm, { exceptions = {}, manualDecisions = {} } = {}) {
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const results = [];
  const { L1_Observation: obs, L2_Specifications: spec, L3_Features: features, L5_Context: ctx } = edm;
  const meta = spec.metadata;
  const stdProfile = buildStandardProfile(edm);
  const docFingerprint = fingerprint(JSON.stringify([
    meta.docName, meta.drawingNo, meta.revision, obs.coverageComplete,
    edm.rawDoc.items.map(i => [i.id, i.category, i.label, i.value, i.page, i.box, i.review, i.variantSpec]),
    features.map(f => f.functionalRole), spec.roughness.map(r => r.functionalRole)
  ]));

  const pushIssue = ({
    ruleId, title, dimension, priority = 'P0', standardCode, standardObj = null, status,
    actualValue, requiredValue, risk, suggestion, evidenceItem = null, evidenceItems = null,
    confirmTarget = null,
    ruleApprovalStatus = null, ruleReleaseState = null, ruleAuthorization = null,
    ruleSourceVersion = null, ruleSourceFile = null, ruleGovernanceIssues = null,
    isReleasedRule = true, advisoryOnly = false
  }) => {
    const evList = (evidenceItems && evidenceItems.length ? evidenceItems : (evidenceItem ? [evidenceItem] : [])).filter(Boolean);
    const primaryEv = evidenceItem || evList[0] || null;
    const issueKey = `${ruleId}::${primaryEv?.id || title}`;
    // A rule-wide legacy waiver cannot establish which feature was approved.
    const decisionScope = JSON.stringify([REVIEW_VERSION, docFingerprint, issueKey, ruleSourceVersion,
      ruleApprovalStatus, standardCode, requiredValue, actualValue, status,
      evList.map(i => [i.id, i.page, i.box, i.value, i.review])]);
    const manual = manualDecisions[issueKey];
    const mDec = status === 'UNKNOWN' && manual?.scope === decisionScope &&
      ['PASS','FAIL'].includes(manual.status) ? manual : null;
    const exception = exceptions[issueKey];
    const approved = !advisoryOnly && ['FAIL','WARNING'].includes(status) && exception?.scope === decisionScope
      && typeof exception.note === 'string' && exception.note.trim()
      && Date.parse(exception.validUntil) > Date.now();
    const staleDecision = Boolean((manual && !mDec) || (exception && !approved) ||
      (!approved && exceptions[ruleId] && status === 'FAIL'));
    const finalStatus = approved ? 'APPROVED_EXCEPTION'
      : (mDec?.status || status);
    const std = standardObj || STANDARDS_INDEX[standardCode] || {
      code: standardCode || 'GB/T 39568-2020',
      title: '本图动态匹配规范依据',
      category: '00 本图声明标准与条款',
      priority,
      sourceType: 'drawing_clause',
      url: ''
    };
    const finalSuggestion = finalStatus === 'APPROVED_EXCEPTION'
      ? `已按批准偏离放行（备注：${exception.note}，有效至 ${exception.validUntil}）`
      : (mDec
          ? (mDec.status === 'PASS'
              ? `工程师已人工判定通过${mDec.note ? `（备注：${mDec.note}）` : ''}，可随时撤销恢复为待确认`
              : `工程师已人工判定不通过${mDec.note ? `（备注：${mDec.note}）` : ''}，请按风险项组织整改`)
          : suggestion);
    results.push({
      id: `${ruleId}-${results.length + 1}`,
      issueKey,
      decisionScope,
      ruleId,
      title,
      dimension,
      priority,
      standard: std,
      autoStatus: status,
      status: finalStatus,
      manualDecision: mDec || null,
      actualValue,
      requiredValue,
      risk,
      staleDecision,
      suggestion: staleDecision ? `旧审核决定已过期或与当前证据不符，请重新确认。${finalSuggestion}` : finalSuggestion,
      page: primaryEv?.page || 1,
      box: primaryEv?.box || null,
      evidenceId: primaryEv?.id || null,
      evidenceLabel: primaryEv ? `${primaryEv.label}: ${primaryEv.value}` : '全图范围核查',
      evidenceItems: evList.map(it => ({ id: it.id, label: it.label, value: it.value, page: it.page, box: it.box })),
      confirmTarget,
      ruleApprovalStatus,
      ruleReleaseState,
      ruleAuthorization,
      ruleSourceVersion,
      ruleSourceFile,
      ruleGovernanceIssues,
      isReleasedRule,
      advisoryOnly
    });
  };

  const incomplete = spec.unresolvedDimensions || [];
  const missingGeometry = ctx.partFamily === 'general_machined' && !spec.dimensions.length;
  if (incomplete.length || !obs.coverageComplete || missingGeometry || meta.materialConflict) {
    const reasons = [
      !obs.coverageComplete && '预检提示提取覆盖不完整',
      missingGeometry && '机加工件缺少可解析尺寸',
      incomplete.length && `${incomplete.length} 条标注无法解析：${incomplete.slice(0,3).map(i=>i.value).join('、')}`,
      meta.materialConflict && `材料栏冲突：${meta.materialItems.map(i=>i.value).join('、')}`
    ].filter(Boolean);
    pushIssue({ruleId:'R-DOC-EVIDENCE', title:'关键证据提取与一致性', dimension:'完整性及版本',
      status:'UNKNOWN', actualValue:reasons.join('；'), requiredValue:'关键尺寸可解析且图栏证据一致',
      risk:'自动审核无法覆盖未解析或冲突的标注', suggestion:'核对原图并修正提取项，必要时重新解析',
      evidenceItems:[...incomplete, ...(meta.materialConflict ? meta.materialItems : [])]});
  }

  // --- Dimension 1: 完整性及版本治理 ---
  // R-DOC-01: Title block mandatory fields (adapts to complete Motor/Equipment Outline Drawings!)
  const isMotorDatasheet = ctx.partFamily === 'motor_assembly';
  const reqFields = isMotorDatasheet
    ? [
        ['产品/物料名称', meta.partName],
        ['规格型号/编码', meta.modelSpec || meta.drawingNo || meta.partCode],
        ['制造厂商/抬头', (edm.rawDoc?.items?.find(i => i.category === '基本信息' && /公司|厂商|抬头/.test(i.label))?.value) || meta.drawnBy],
        ['版本/日期标识', meta.revision || meta.date]
      ]
    : [
        ['零件名称', meta.partName],
        ['图号/编码', meta.drawingNo || meta.partCode],
        ['材料牌号', meta.material || meta.materialConflict],
        ['比例/页次', meta.scale || (edm.rawDoc?.items?.some(i => /页次/.test(i.label)) ? '1/1' : '')],
        ['版本号', meta.revision]
      ];
  const missingFields = reqFields.filter(([, v]) => !v).map(([k]) => k);
  pushIssue({
    ruleId: 'R-DOC-01',
    title: isMotorDatasheet ? '整机外形图标题栏核心四项完整性校验' : '标题栏核心五项完整性校验',
    dimension: '完整性及版本',
    priority: 'P0',
    standardCode: stdProfile.titleStd,
    status: missingFields.length === 0 ? 'PASS' : (isMotorDatasheet && missingFields.length <= 1 ? 'WARNING' : (obs.coverageComplete ? 'FAIL' : 'UNKNOWN')),
    actualValue: missingFields.length === 0
      ? `${reqFields.length}/${reqFields.length} 齐全（${meta.partName} · ${meta.modelSpec || meta.drawingNo || meta.partCode}${meta.material ? ` · ${meta.material}` : ''}${meta.revision ? ` · Rev ${meta.revision}` : ''}）`
      : `缺失 ${missingFields.length} 项：${missingFields.join('、')}`,
    requiredValue: isMotorDatasheet
      ? 'GB/T 10609.1：电机整机外形与参数图标题栏应具备物料/产品名称、型号规格或编码、制造厂商及受控版本/日期'
      : `${stdProfile.hasAS1100 ? 'AS 1100.101（图面声明）' : 'GB/T 10609.1'}：标题栏须具备零件名称、图号、材料牌号、比例/页次及现行版本号`,
    risk: '元数据残缺会导致投产错版、ERP/BOM 建档失败或错用材料',
    suggestion: missingFields.length === 0 ? '无需整改' : `请在标题栏补齐：${missingFields.join('、')}（若系异构厂标命名可使用「AI 智能归类」对齐）`,
    evidenceItem: meta.partNameItem || meta.drawingNoItem
  });

  // R-DOC-02: Approval signatures, template placeholders (#SH#/#PZ#) & sheet/projection declaration
  const hasPlaceholders = meta.placeholderItems.length > 0;
  const validCheck = meta.checkedBy && !/#/.test(meta.checkedBy);
  const validApprove = meta.approvedBy && !/#/.test(meta.approvedBy);
  const hasSign = !!(meta.drawnBy && (validCheck || validApprove) && !hasPlaceholders);
  const hasProjOrSheet = !!(meta.projection || meta.sheetSize);
  pushIssue({
    ruleId: 'R-DOC-02',
    title: '审签责任链、CAD模板占位符与投影声明校验',
    dimension: '完整性及版本',
    priority: 'P0',
    standardCode: stdProfile.draftingStd,
    status: hasPlaceholders ? 'FAIL' : ((hasSign && hasProjOrSheet) ? 'PASS' : 'WARNING'),
    actualValue: hasPlaceholders
      ? `发现未替换 CAD 模板宏占位符：${meta.placeholderItems.map(p => `${p.label}="${p.value}"`).join('、')}`
      : `签署:${meta.drawnBy || '—'}/${meta.checkedBy || '—'}/${meta.approvedBy || '—'} · 图幅:${meta.sheetSize || '未标'} · 投影:${meta.projection || '未明示'}`,
    requiredValue: `${stdProfile.hasAS1100 ? 'AS 1100.101（第三角投影）' : 'GB/T 14689'}：正式受控图样不得残留 #SH#/#PZ#/TBD 等模板占位符，须具备完整审签责任人及投影视角声明`,
    risk: hasPlaceholders ? '审批栏残留模板宏占位符说明图纸未经正式校审流程直接导出，违反受控文件放行要求' : '缺少投影视角声明在外协加工时易导致镜像报废',
    suggestion: hasPlaceholders ? `请在 PDM/CAD 图栏属性中完成审核/批准电子签章，清除 ${meta.placeholderItems.map(p => p.value).join('/')} 占位符` : ((hasSign && hasProjOrSheet) ? '无需整改' : '建议补全制图/审核/批准签署及视角投影符号声明'),
    evidenceItem: meta.placeholderItems[0] || meta.scaleItem || meta.drawingNoItem,
    evidenceItems: meta.placeholderItems.length ? meta.placeholderItems : [meta.scaleItem || meta.drawingNoItem]
  });

  // R-DOC-04: 2D vs 3D revision sync check (if both exist in title block)
  if (meta.rev3D && meta.revision && meta.rev3D.replace(/^V/i, '') !== meta.revision.replace(/^V/i, '')) {
    pushIssue({
      ruleId: 'R-DOC-04',
      title: '标题栏 2D 图纸版本与 3D 数模版本同步核查',
      dimension: '跨文档及版本',
      priority: 'P1',
      standardCode: stdProfile.titleStd,
      status: 'WARNING',
      actualValue: `2D 图纸版本为 ${meta.revision}，但标题栏关联 3D 数模版本仍为 ${meta.rev3D}`,
      requiredValue: '涉及几何结构或配合尺寸修改时，2D 工程图与 3D 数模版本宜保持同步并在 PDM 中建立明确映射',
      risk: '若仅修改 2D 图纸尺寸而未同步更新 3D 数模，模具 CNC 编程/CAM 加工与装配干涉检查将沿用旧数模导致零件报废',
      suggestion: `请核实本次 2D 升版（${meta.revision}）是否涉及 3D 几何变动；若涉及请同步升版 3D 数模并更新图栏 3D 版本号`,
      evidenceItem: meta.rev3DItem,
      evidenceItems: [meta.revisionItem, meta.rev3DItem]
    });
  }

  // R-DOC-03: Revision table vs current Title Block cross-validation
  if (meta.revisions.length > 0) {
    const latest = meta.revisions[meta.revisions.length - 1];
    const revMatch = !meta.revision || !latest.rev || meta.revision.replace(/^V/i, '') === latest.rev.replace(/^V/i, '');
    // Also check if latest revision mentions material/code change and verify against title block
    let contentConsistent = true;
    let mismatchDetail = '';
    const matChange = latest.text.match(/材料(?:更改|变更)为\s*([A-Za-z0-9\s\-]+)/);
    if (matChange && meta.material) {
      const normA = matChange[1].replace(/[\s\-]/g, '').toUpperCase();
      const normB = meta.material.replace(/[\s\-]/g, '').toUpperCase();
      if (!normB.includes(normA.slice(0, 5)) && !normA.includes(normB.slice(0, 5))) {
        contentConsistent = false;
        mismatchDetail = `变更栏声明材料为 ${matChange[1].trim()}，但标题栏现行材料为 ${meta.material}`;
      }
    }
    pushIssue({
      ruleId: 'R-DOC-03',
      title: '版本履历表与现行图栏交叉一致性',
      dimension: '完整性及版本',
      priority: 'P0',
      standardCode: stdProfile.titleStd,
      status: (revMatch && contentConsistent) ? 'PASS' : 'FAIL',
      actualValue: mismatchDetail || `变更表最新行 Rev ${latest.rev || '—'} vs 标题栏版本 ${meta.revision || '—'}`,
      requiredValue: '修订栏最新版本号及变更内容（材料/编码/关键尺寸）须与图面现行标注严格自洽',
      risk: '改图未改版号或变更栏与图面实际参数脱节，易引发新旧版本混产',
      suggestion: (revMatch && contentConsistent) ? '无需整改' : '请同步更新标题栏版本号与变更表最新记录，核对变更点是否已在图面全部落地',
      evidenceItem: latest.item || meta.revisionItem
    });
  } else {
    pushIssue({
      ruleId: 'R-DOC-03',
      title: '版本履历表与现行图栏交叉一致性',
      dimension: '完整性及版本',
      priority: 'P1',
      standardCode: stdProfile.titleStd,
      status: /^1\.0$|^A$|^V?1\.0$/i.test(meta.revision) ? 'PASS' : 'WARNING',
      actualValue: `当前版本 ${meta.revision || '未标注'}，图面未提取到多行修订履历表`,
      requiredValue: '非首版图纸（如 B版 / V2.0）应保留历史变更记录说明',
      risk: '缺少变更履历会导致复审时无法追溯历史受影响特征',
      suggestion: /^1\.0$|^A$|^V?1\.0$/i.test(meta.revision) ? '首版图纸正常' : '非首版图纸建议补充修订记录表或在 PLM 关联变更单',
      evidenceItem: meta.revisionItem
    });
  }

  // R-DOC-QUAL: Blurry / Scanned / Damaged CMap Source Quality Guardrail
  const qd = obs.qualityDiagnostics;
  if (qd && (qd.isBlurry || qd.isScanMode || (qd.issues && qd.issues.some(x => /乱码|伪矢量/.test(x))))) {
    pushIssue({
      ruleId: 'R-DOC-QUAL',
      title: '图纸源文件清晰度与图层健康度风险预警（防误判护栏）',
      dimension: '完整性及版本',
      priority: 'P0',
      standardCode: stdProfile.draftingStd,
      status: qd.isBlurry ? 'UNKNOWN' : 'WARNING',
      actualValue: `预检检出源文件质量问题：${(qd.issues || []).join('；')}（当前解析模式：${obs.primaryMode}，清晰度评分 ${qd.sharpnessScore ?? '—'}/100）`,
      requiredValue: '正式设计评审与公差核算宜基于 CAD 原生矢量 PDF（保留 TrueType 文字与原始线宽图层）或 ≥300 DPI 高对比扫描件；模糊像素区的微米级公差禁止盲目自动放行 PASS',
      risk: '低清晰度扫描件中 ±/+/−、小数点（如 0.05 与 0.5）、6/8/0 极易发生像素粘连或断笔，直接采信可能引发批量报废或漏审',
      suggestion: '可立即使用顶部「🛠️ 模糊/问题图兜底救援」：① 启用 CV 锐化去底灰重解析；② 调用多模态 VLM 切片精析；③ 对关键公差框选局部 3× 精识并人工复核；④ 向设计方索取原生 CAD 矢量 PDF 或 DXF/STEP PMI 源件'
    });
  }

  // --- Dimension 2: 尺寸与极限偏差逻辑 (GB/T 4458.4 / 4458.5) ---
  const asymDims = spec.dimensions.filter(d => d.tolType === 'asymmetric');
  const invalidAsym = asymDims.filter(d => !d.validOrder);
  if (invalidAsym.length > 0) {
    for (const bad of invalidAsym) {
      pushIssue({
        ruleId: 'R-DIM-01',
        title: '极限偏差上下限数学合法性检查',
        dimension: '尺寸与几何公差',
        priority: 'P0',
        standardCode: 'GB/T 4458.5-2003',
        status: 'FAIL',
        actualValue: `${bad.raw}（上偏差 ${bad.upperDev} ≤ 下偏差 ${bad.lowerDev}）`,
        requiredValue: '上极限偏差 ES/es 必须严格大于下极限偏差 EI/ei（公差带宽 T > 0）',
        risk: '上下偏差颠倒或漏标负号会导致公差带为空集，车间与三坐标无法执行加工与判定',
        suggestion: `请核对 ${bad.raw} 的正负号（例如下偏差是否遗漏负号 −）或修正上下偏差位置`,
        evidenceItem: bad.item
      });
    }
  } else {
    pushIssue({
      ruleId: 'R-DIM-01',
      title: '极限偏差上下限数学合法性检查',
      dimension: '尺寸与几何公差',
      priority: 'P0',
      standardCode: 'GB/T 4458.5-2003',
      status: incomplete.length ? 'UNKNOWN' : 'PASS',
      actualValue: incomplete.length ? '存在未解析标注，无法完整核验上下偏差' : asymDims.length > 0 ? `已核验全部 ${asymDims.length} 处双行上下偏差，均满足上偏差 > 下偏差` : '无双行不对称偏差标注（均采用对称公差或公差带代号）',
      requiredValue: '所有双行极限偏差必须满足 ES > EI 且正负号明确',
      risk: incomplete.length ? '存在未核对公差' : '无异常',
      suggestion: incomplete.length ? '修正未解析标注后重算' : '无需整改',
      evidenceItem: incomplete[0] || asymDims[0]?.item || spec.dimensions[0]?.item
    });
  }

  // R-DIM-02: Ultra-tight tolerance manufacturability warning (< 0.008 mm)
  const tightDims = spec.dimensions.filter(d => !d.isAngular && d.bandwidth != null && d.bandwidth > 0 && d.bandwidth < 0.008);
  pushIssue({
    ruleId: 'R-DIM-02',
    title: '尺寸公差带宽可制造性（IT5级超严公差预警）',
    dimension: '制造与检验',
    priority: 'P1',
    standardCode: 'GB/T 1800.1-2020',
    status: tightDims.length > 0 ? 'WARNING' : 'PASS',
    actualValue: tightDims.length > 0
      ? `发现 ${tightDims.length} 处极窄公差带：${tightDims.map(d => `${d.raw} (T=${d.bandwidth}mm)`).join('；')}`
      : `共校验 ${spec.dimensions.filter(d => d.bandwidth != null).length} 处公差尺寸，最小公差带宽合理`,
    requiredValue: '常规机加工/磨削公差带一般 ≥ 0.008 mm；超窄公差需确认精密磨削/珩磨与检具能力',
    risk: '公差过严会显著推高加工报废率与三坐标/气动量仪检测成本',
    suggestion: tightDims.length > 0 ? '请与工艺/质量确认超严公差是否确属功能必需及现有产线 Cpk 能力' : '无需整改',
    evidenceItem: tightDims[0]?.item || spec.dimensions[0]?.item
  });

  // R-DIM-03: Reference & Theoretical Exact Dimensions syntax
  const refDims = spec.dimensions.filter(d => d.tolType === 'reference');
  const theoDims = spec.dimensions.filter(d => d.tolType === 'theoretical');
  const badRef = refDims.find(d => d.hasInvalidRefTol);
  const orphanTheo = theoDims.length > 0 && spec.gdts.filter(g => g.gdtClass === 'location' || g.gdtClass === 'orientation').length === 0;
  pushIssue({
    ruleId: 'R-DIM-03',
    title: '理论正确尺寸 [X] 与参考尺寸 (X) 标注规范',
    dimension: '制图规范',
    priority: 'P0',
    standardCode: 'GB/T 4458.4-2003',
    status: badRef ? 'FAIL' : (orphanTheo ? 'WARNING' : 'PASS'),
    actualValue: `理论框尺寸 ${theoDims.length} 处 · 括弧参考尺寸 ${refDims.length} 处`,
    requiredValue: '括弧参考尺寸仅作信息参考不得带公差；方框理论正确尺寸不得附公差且须配合位置/方向公差框使用',
    risk: '参考尺寸带公差会导致尺寸链封闭冲突；孤立理论框尺寸会导致加工无公差依据',
    suggestion: badRef ? `请移除参考尺寸 ${badRef.raw} 内的公差或去掉括弧` : (orphanTheo ? '理论正确尺寸框应补充配套的位置度或轮廓度公差框' : '无需整改'),
    evidenceItem: badRef?.item || theoDims[0]?.item || refDims[0]?.item
  });

  // R-DIM-04: Metric Thread Pitch & Tap Depth Engineering Check (GB/T 193-2003 / GB/T 197-2018)
  const threadDims = spec.dimensions.filter(d => d.prefix === 'M' && d.nominal >= 1.6 && d.nominal <= 36);
  if (threadDims.length > 0) {
    const threadFails = [];
    const threadWarns = [];
    let primaryThreadItem = threadDims[0].item;
    const isSoftMat = /铝|AL|ADC|6061|6063|黄铜|塑|PBT|PA66|POM|ABS/i.test(`${meta.material} ${spec.techNotes.map(n => n.value).join(' ')}`);
    const minRatio = isSoftMat ? 1.5 : 1.25;
    for (const td of threadDims) {
      const sp = lookupMetricThreadSpec(td.nominal, td.threadPitch);
      if (td.threadPitch != null && sp.standardDiameter && !sp.validPitch) {
        threadFails.push(`${td.raw}（螺距 ${td.threadPitch} 非 GB/T 193 M${td.nominal} 标准系列：粗牙 ${sp.row.coarse} / 细牙 ${sp.row.fine.join('/')}）`);
        primaryThreadItem = td.item;
      }
      if (td.depthMm != null && td.nominal > 0) {
        const ratio = +(td.depthMm / td.nominal).toFixed(2);
        if (ratio < 1.0) {
          threadFails.push(`${td.raw} 有效旋合深度仅 ${ratio}D（< 1.0D，存在滑丝脱扣高风险）`);
          primaryThreadItem = td.item;
        } else if (ratio < minRatio) {
          threadWarns.push(`${td.raw} 旋合深度 ${ratio}D 偏浅（${isSoftMat ? '软质/塑料件' : '钢件'}建议 ≥ ${minRatio}D）`);
          primaryThreadItem = td.item;
        } else if (ratio > 3.5) {
          threadWarns.push(`${td.raw} 深盲孔螺纹深度达 ${ratio}D（> 3.5D，攻丝排屑困难易断丝锥）`);
          primaryThreadItem = td.item;
        }
      }
      if (!td.threadTolClass && td.threadPitch != null) {
        threadWarns.push(`${td.raw} 未注明细牙螺纹公差带（如 6H/6g）`);
      }
    }
    pushIssue({
      ruleId: 'R-DIM-04',
      title: '公制螺纹螺距标准、公差带与盲孔旋合深度核验',
      dimension: '尺寸与几何公差',
      priority: 'P0',
      standardCode: 'GB/T 193-2003',
      status: threadFails.length ? 'FAIL' : (threadWarns.length ? 'WARNING' : 'PASS'),
      actualValue: threadFails.length
        ? threadFails.join('；')
        : (threadWarns.length ? threadWarns.join('；') : `已核验 ${threadDims.length} 处公制螺纹（${threadDims.map(t => t.raw).slice(0, 4).join('、')}），螺距与深度比例合理`),
      requiredValue: `螺纹螺距须符合 GB/T 193 标准系列；盲孔螺纹旋合深度宜在 ${minRatio}D ~ 3.0D 之间，细牙或精密配合须标注 GB/T 197 公差带 (6H/6g)`,
      risk: '非标螺距会显著增加刀具与紧固件采购成本；过浅易滑丝脱扣，过深（>3.5D）极易在攻丝工序断丝锥报废零件',
      suggestion: threadFails.length || threadWarns.length
        ? '请按 GB/T 193 优先选用标准粗/细牙螺距，核查盲孔有效攻丝深度与底孔余量，并按需补注 6H/6g 公差带'
        : '无需整改',
      evidenceItem: primaryThreadItem
    });
  }

  // R-DIM-05: Revision History Active Spec Landing & Same-Feature Conflicting Tolerance Check
  const revTargetsMap = new Map();
  for (const rv of meta.revisions || []) {
    for (const m of String(rv.text || '').matchAll(/(?:更改为|变更为|改为|调整为)\s*([A-Za-z0-9.+−\-±⌀øφ()（）\s]{2,18}?)(?=[；;。，,]|$)/g)) {
      const target = m[1].trim();
      if (/\d|[A-Z]{2,}/.test(target)) {
        const key = (target.match(/^\(?[⌀øφRr]?\d+(?:\.\d+)?/) || [target])[0].replace(/[()⌀øφ]/g, '');
        revTargetsMap.set(key, { target, revItem: rv.item });
      }
    }
  }
  const activeRevTargets = [...revTargetsMap.values()];
  if (activeRevTargets.length > 0) {
    const normStr = s => String(s || '').toLowerCase()
      .replace(/−/g, '-').replace(/[øφØΦ]/g, '⌀').replace(/×/g, 'x')
      .replace(/(?<=[a-z0-9])-(?=[a-z])/g, '')
      .replace(/[\s,，。；;|、()（）]/g, '');
    const nonRevPool = (edm.rawDoc?.items || []).filter(p => p.category !== '版本记录').map(p => normStr(p.value)).join(' | ');
    const missedRevTargets = activeRevTargets.filter(t => !nonRevPool.includes(normStr(t.target)));
    pushIssue({
      ruleId: 'R-DIM-05',
      title: '版本变更履历现行目标规格图面落地核验',
      dimension: '完整性及版本',
      priority: 'P1',
      standardCode: 'GB/T 10609.1-2008',
      status: missedRevTargets.length ? 'WARNING' : 'PASS',
      actualValue: missedRevTargets.length
        ? `变更栏声明的 ${activeRevTargets.length} 项现行目标规格中，有 ${missedRevTargets.length} 项未在图面正文中直接命中：${missedRevTargets.map(x => `「${x.target}」`).join('、')}`
        : `变更栏全部 ${activeRevTargets.length} 项现行更改目标规格（${activeRevTargets.map(x => x.target).join('、')}）均已在图面正文落地命中`,
      requiredValue: '修订履历表最新生效的“更改为/变更为 X”规格必须与图面视图标注完全同步，防止漏改图面或变更栏描述笔误',
      risk: '变更栏与视图尺寸不同步会导致加工与检验各执一词，引发批量返工或客诉',
      suggestion: missedRevTargets.length
        ? `请重点复核图面视图是否已将变更项更新为 ${missedRevTargets.map(x => x.target).join('、')}（或核对是否因换算/转曲导致未直接匹配）`
        : '无需整改',
      evidenceItem: missedRevTargets[0]?.revItem || activeRevTargets[0]?.revItem
    });
  }

  // --- Dimension 3: ISO 公差带代号查表 & 未注公差覆盖 ---
  // R-TOL-01: ISO Tolerance Zone Validation & Table Lookup (GB/T 1800.2-2020)
  const isoDims = spec.dimensions.filter(d => d.tolType === 'iso_zone');
  if (isoDims.length > 0) {
    for (const d of isoDims) {
      const lk = d.isoLookup;
      const labelHole = /孔|BORE|HOLE/i.test(d.label);
      const labelShaft = /轴(?!承座)|SHAFT/i.test(d.label) || ctx.partFamily === 'motor_shaft';
      const caseMismatch = (lk?.isHole && labelShaft && !labelHole) || (lk && !lk.isHole && labelHole);
      let explicitMismatch = false;
      if (lk?.supported && d.explicitUp != null && d.explicitLo != null) {
        if (Math.abs(d.explicitUp - lk.upperDevMm) > 0.0005 || Math.abs(d.explicitLo - lk.lowerDevMm) > 0.0005) {
          explicitMismatch = true;
        }
      }
      if (!lk?.validSyntax || caseMismatch || explicitMismatch) {
        pushIssue({
          ruleId: 'R-TOL-01',
          title: `ISO 公差带代号及查表核验 (${d.raw})`,
          dimension: '尺寸与几何公差',
          priority: 'P0',
          standardCode: 'GB/T 1800.2-2020',
          status: 'FAIL',
          actualValue: caseMismatch
            ? `${d.raw}（孔/轴大小写代号与特征属性反向）`
            : (explicitMismatch ? `${d.raw} 括号偏差与查表值 (${fmtSignedMm(lk.upperDevMm)}/${fmtSignedMm(lk.lowerDevMm)}) 不一致` : `非法公差带代号 ${d.isoZone}`),
          requiredValue: '内孔特征须采用大写基本偏差代号（如 H7），外圆轴须采用小写代号（如 h6），且极限偏差须与 GB/T 1800.2 一致',
          risk: '孔轴代号大小写混淆或括号偏差查表抄错会直接造成过盈抱死或松旷失效',
          suggestion: caseMismatch ? `请核实特征为外圆轴还是内孔，修正 ${d.isoZone} 的大小写` : '请按 GB/T 1800.2-2020 修正公差带代号或括号极限偏差',
          evidenceItem: d.item
        });
      } else if (!lk.supported) {
        pushIssue({
          ruleId: 'R-TOL-01',
          title: `ISO 公差带代号查表核验 (${d.raw})`,
          dimension: '尺寸与几何公差',
          priority: 'P0',
          standardCode: 'GB/T 1800.2-2020',
          status: 'UNKNOWN',
          actualValue: `${d.raw}（非常用公差带或超出内置常用表范围，未内置极限偏差值）`,
          requiredValue: '需对照完整授权 GB/T 1800.2-2020 表格核验极限偏差',
          risk: '非常用公差带若不附注极限偏差值，车间需人工查表易出错',
          suggestion: '建议在图纸上并列附注括号极限偏差值或导入完整企业授权公差表',
          evidenceItem: d.item
        });
      } else {
        pushIssue({
          ruleId: 'R-TOL-01',
          title: `ISO 公差带代号及查表核验 (${d.raw})`,
          dimension: '尺寸与几何公差',
          priority: 'P0',
          standardCode: 'GB/T 1800.2-2020',
          status: 'PASS',
          actualValue: `${d.raw} → 偏差 ${fmtSignedMm(lk.upperDevMm)}/${fmtSignedMm(lk.lowerDevMm)} mm，极限尺寸 [${fmtMm(lk.minLimitMm)} ~ ${fmtMm(lk.maxLimitMm)}] mm`,
          requiredValue: '符合 GB/T 1800.2 标准公差带代号语法及孔轴大小写规范',
          risk: '无异常',
          suggestion: '无需整改',
          evidenceItem: d.item
        });
      }
    }
  }

  // R-TOL-02: Untoleranced dimensions & General Tolerance coverage (dynamically routed by part/drawing standard)
  const freeDims = spec.dimensions.filter(d => d.tolType === 'none' && d.prefix !== 'M');
  if (freeDims.length > 0 && !spec.generalTolerance) {
    const recStdCode = stdProfile.genTolCustomObj?.code || stdProfile.genTolStd;
    pushIssue({
      ruleId: 'R-TOL-02',
      title: '未注线性/角度尺寸一般公差覆盖检查',
      dimension: '尺寸与几何公差',
      priority: 'P0',
      standardCode: stdProfile.genTolStd,
      standardObj: stdProfile.genTolCustomObj,
      status: obs.coverageComplete ? 'FAIL' : 'UNKNOWN',
      actualValue: `发现 ${freeDims.length} 处未单独注公差的线性/圆角尺寸（如 ${freeDims.slice(0, 3).map(d => d.raw).join('、')}），且图面未见未注公差标准声明`,
      requiredValue: `凡存在未单独注出公差的自由尺寸，须在技术要求或标题栏按 ${recStdCode} 声明一般公差等级或图面允许差表`,
      risk: '缺少未注公差约束将导致自由尺寸在来料检验与供应商争议时缺乏法定验收依据',
      suggestion: `请在《技术要求》或标题栏补充未注尺寸公差标准（当前零件类型推荐引用 ${recStdCode}）`,
      evidenceItem: freeDims[0]?.item
    });
  } else {
    const gtDesc = spec.generalTolerance
      ? (spec.generalTolerance.type === 'standard'
          ? `已声明 ${spec.generalTolerance.standard}-${spec.generalTolerance.grade} 级（覆盖 ${freeDims.length} 处自由尺寸）`
          : `已声明全局未注允许差 ±${spec.generalTolerance.explicitMm} mm（覆盖 ${freeDims.length} 处自由尺寸）`)
      : '全部尺寸均已单独注出显式公差，无自由尺寸遗漏';
    pushIssue({
      ruleId: 'R-TOL-02',
      title: '未注线性/角度尺寸一般公差覆盖检查',
      dimension: '尺寸与几何公差',
      priority: 'P0',
      standardCode: stdProfile.genTolStd,
      standardObj: stdProfile.genTolCustomObj,
      status: incomplete.length ? 'UNKNOWN' : 'PASS',
      actualValue: incomplete.length ? '存在未解析标注，无法确认公差覆盖' : gtDesc,
      requiredValue: '所有尺寸均须由局部显式公差或全局未注公差条款完整覆盖',
      risk: incomplete.length ? '存在未核对公差' : '无异常',
      suggestion: incomplete.length ? '修正未解析标注后重算' : '无需整改',
      evidenceItem: incomplete[0] || spec.techNotes[0] || freeDims[0]?.item
    });
  }

  // --- Dimension 4: 几何公差 GD&T 与基准引用完整性 (GB/T 1182-2018 / ASME Y14.5) ---
  const definedSet = new Set(spec.datumsDefined.map(d => d.letter));
  if (spec.gdts.length > 0) {
    // R-GDT-01: Dangling / Undefined Datum Reference Check!
    const danglingGDTs = [];
    for (const g of spec.gdts) {
      const missingDatums = g.datums.filter(d => !definedSet.has(d));
      if (missingDatums.length > 0) danglingGDTs.push({ g, missingDatums });
    }
    if (danglingGDTs.length > 0) {
      for (const { g, missingDatums } of danglingGDTs) {
        pushIssue({
          ruleId: 'R-GDT-01',
          title: `几何公差基准引用完整性（悬空基准 ${missingDatums.join('、')}）`,
          dimension: '尺寸与几何公差',
          priority: 'P0',
          standardCode: stdProfile.gdtStd,
          status: obs.coverageComplete ? 'FAIL' : 'UNKNOWN',
          actualValue: `公差框「${g.raw}」引用了基准 ${g.datums.join('、')}，但图面仅定义了基准 [${[...definedSet].join(', ') || '无'}]，缺失基准 [${missingDatums.join(', ')}]`,
          requiredValue: '几何公差框引用的每一级有序基准字母（第一/第二/第三基准），必须在相应视图特征上明确标注对应的基准符号框',
          risk: '悬空未定义的基准使检测坐标系无法建立，三坐标测量（CMM）与检具设计无法执行',
          suggestion: `请在图纸对应定位面/轴线上补充基准符号框 [${missingDatums.join(']、[')}]，或修正公差框「${g.raw}」内的基准字母`,
          evidenceItem: g.item
        });
      }
    } else {
      pushIssue({
        ruleId: 'R-GDT-01',
        title: '几何公差基准引用完整性校验',
        dimension: '尺寸与几何公差',
        priority: 'P0',
        standardCode: stdProfile.gdtStd,
        status: 'PASS',
        actualValue: `共核验 ${spec.gdts.length} 处几何公差框，所引用的基准 [${[...new Set(spec.gdts.flatMap(g => g.datums))].join(', ') || '无'}] 在图面均有明确定义`,
        requiredValue: '所有几何公差引用的基准必须在图面完整定义且无悬空引用',
        risk: '无异常',
        suggestion: '无需整改',
        evidenceItem: spec.datumsDefined[0]?.item || spec.gdts[0]?.item
      });
    }

    // R-GDT-02: Form vs Orientation/Location/Runout datum & value syntax
    const syntaxBad = spec.gdts.find(g =>
      (g.value == null || g.value <= 0) ||
      (g.gdtClass === 'form' && g.datums.length > 0) ||
      ((g.gdtClass === 'orientation' || g.gdtClass === 'runout' || g.symbol === '◎') && g.datums.length === 0)
    );
    pushIssue({
      ruleId: 'R-GDT-02',
      title: '几何公差框语法（形状/方向/跳动基准约束）',
      dimension: '尺寸与几何公差',
      priority: 'P0',
      standardCode: stdProfile.gdtStd,
      status: syntaxBad ? 'FAIL' : 'PASS',
      actualValue: syntaxBad ? `公差框「${syntaxBad.raw}」语法不合规` : `全部 ${spec.gdts.length} 处几何公差框符号、公差值与基准格结构合规`,
      requiredValue: '平面度/圆度等形状公差不得引用基准；垂直度/平行度/同轴度/跳动公差必须关联基准且公差值 > 0',
      risk: '几何公差语法错误会导致图纸语义歧义与检验标准冲突',
      suggestion: syntaxBad ? `请按 ${stdProfile.gdtStd} 修正公差框「${syntaxBad.raw}」的基准格或公差数值` : '无需整改',
      evidenceItem: syntaxBad?.item || spec.gdts[0]?.item
    });

    // R-GDT-03: Position / Coaxiality cylindrical tolerance zone ⌀ symbol warning
    const noDiaLoc = spec.gdts.filter(g => (g.symbol === '⌖' || g.symbol === '◎') && !g.zoneDiameter);
    if (noDiaLoc.length > 0) {
      pushIssue({
        ruleId: 'R-GDT-03',
        title: '位置度/同轴度圆柱公差带直径符 ⌀ 规范提示',
        dimension: '尺寸与几何公差',
        priority: 'P1',
        standardCode: stdProfile.gdtStd,
        status: 'WARNING',
        actualValue: `${noDiaLoc.map(g => `「${g.raw}」`).join('、')} 公差值前未标注直径符号 ⌀`,
        requiredValue: '孔轴轴线位置度与同轴度公差带为圆柱区域时，公差值前应加注符号 ⌀（如 ⌖ ⌀0.12 | A | B）',
        risk: '漏标 ⌀ 会使圆柱形公差带退化为两平行平面间的单向公差带，导致正交方向失控或检具理解偏差',
        suggestion: `请确认受控要素是否为圆柱轴线/孔组中心，若是请在公差值前补注 ⌀`,
        evidenceItem: noDiaLoc[0].item
      });
    }
  }

  // R-GDT-04: Independent Datum Definition Legality + Frame Reference Validity & Ⓜ/Ⓛ Compliance (GB/T 1182-2018)
  // Runs whenever EITHER datum definitions OR GDT frames exist (standalone datum O is caught & pinned to its own item ID!)
  if (spec.gdts.length > 0 || spec.datumsDefined.length > 0) {
    const gdtFrameFails = [];
    const gdtFrameWarns = [];
    const forbiddenLetters = new Set(['I', 'O', 'Q']);
    const badDefinedItems = spec.datumsDefined.filter(d => forbiddenLetters.has(String(d.letter || '')[0]));
    let primaryGdtFrameItem = badDefinedItems[0]?.item || spec.gdts[0]?.item || spec.datumsDefined[0]?.item;

    if (badDefinedItems.length) {
      const badLetters = [...new Set(badDefinedItems.map(d => d.letter))];
      gdtFrameFails.push(`基准符号使用了国标禁用易混淆字母 [${badLetters.join(', ')}]（${stdProfile.gdtStd} 禁用 I/O/Q，易与 1/0 混淆）`);
    }
    for (const g of spec.gdts) {
      if (g.duplicateDatums?.length) {
        gdtFrameFails.push(`公差框「${g.raw}」重复引用了同一基准 [${g.duplicateDatums.join(', ')}]`);
        if (!badDefinedItems.length) primaryGdtFrameItem = g.item;
      }
      if (g.datumSlotCount > 3) {
        gdtFrameFails.push(`公差框「${g.raw}」基准级数达 ${g.datumSlotCount} 级（超过第一/第二/第三基准 3 级上限）`);
        if (!badDefinedItems.length) primaryGdtFrameItem = g.item;
      }
      if (g.modifier && (g.gdtClass === 'runout' || g.symbol === '▱' || g.symbol === '○' || g.symbol === '⌭')) {
        gdtFrameFails.push(`公差框「${g.raw}」在${g.name}上误用了实体修饰符 ${g.modifier === 'M' ? 'Ⓜ' : 'Ⓛ'}（${stdProfile.gdtStd} 规定形状/跳动公差不得附加 Ⓜ/Ⓛ）`);
        if (!badDefinedItems.length) primaryGdtFrameItem = g.item;
      }
      const badRefLetters = g.datums.filter(l => forbiddenLetters.has(l[0]));
      if (badRefLetters.length) {
        gdtFrameFails.push(`公差框「${g.raw}」引用了禁用基准字母 [${badRefLetters.join(', ')}]（${stdProfile.gdtStd} 禁用 I/O/Q）`);
        if (!badDefinedItems.length) primaryGdtFrameItem = g.item;
      }
    }
    pushIssue({
      ruleId: 'R-GDT-04',
      title: 'GD&T 基准定义与公差框合法性（禁用字母/重复基准/级数）及 Ⓜ/Ⓛ 修饰符核验',
      dimension: '尺寸与几何公差',
      priority: 'P0',
      standardCode: stdProfile.gdtStd,
      status: gdtFrameFails.length ? 'FAIL' : (gdtFrameWarns.length ? 'WARNING' : 'PASS'),
      actualValue: gdtFrameFails.length
        ? gdtFrameFails.join('；')
        : (gdtFrameWarns.length ? gdtFrameWarns.join('；') : `已核验 ${spec.datumsDefined.length} 处基准定义与 ${spec.gdts.length} 处公差框：无 I/O/Q 禁用字母、无重复基准、级数 ≤3 且 Ⓜ/Ⓛ 修饰符使用合规`),
      requiredValue: `${stdProfile.gdtStd}：基准字母禁用 I/O/Q；同一公差框不得重复基准且最多 3 级基准；平面度/圆度/圆柱度/跳动公差禁止附加 Ⓜ/Ⓛ`,
      risk: '基准系非法或修饰符误用会导致三坐标（CMM）无法建立唯一数学约束或实体补偿计算报错',
      suggestion: gdtFrameFails.length || gdtFrameWarns.length
        ? `请按 ${stdProfile.gdtStd} 替换禁用基准字母、清理重复基准或移除形状/跳动公差上的 Ⓜ/Ⓛ 修饰符`
        : '无需整改',
      evidenceItem: primaryGdtFrameItem
    });
  }

  // --- Dimension 5: 表面粗糙度与功能面专业规则 (GB/T 131-2006 + DEMO-SPEC-001) ---
  const precisionCyl = features.filter(f =>
    f.dim.prefix === '⌀' &&
    (f.dim.tolType === 'iso_zone' || (f.dim.bandwidth != null && f.dim.bandwidth <= 0.06))
  );
  const preferredRa = [0.025, 0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.3, 12.5, 25, 50];

  if (spec.roughness.length === 0 && precisionCyl.length > 0) {
    pushIssue({
      ruleId: 'R-SURF-01',
      title: '精密配合圆柱面表面粗糙度标注检查',
      dimension: '材料与工艺',
      priority: 'P0',
      standardCode: 'GB/T 131-2006',
      status: 'WARNING',
      actualValue: `图面含 ${precisionCyl.length} 处精密直径特征（如 ${precisionCyl.slice(0, 2).map(f => f.dim.raw).join('、')}），未提取到 Ra/Rz 表面粗糙度标注`,
      requiredValue: 'IT6/IT7 级配合孔轴表面应明确标注表面粗糙度参数（如 Ra 0.8 / Ra 1.6）或在右上角声明其余表面粗糙度',
      risk: '缺少粗糙度约束会导致精密配合面刀纹过深，初期运行磨损后配合间隙超差或密封渗漏',
      suggestion: '请核实原图是否存在转曲粗糙度符号（可手工补录），或在配合孔/轴表面补充 Ra 粗糙度要求',
      evidenceItem: precisionCyl[0].dim.item
    });
  } else if (spec.roughness.length > 0) {
    const invalidSurface = spec.roughness.find(r => !Number.isFinite(r.value) || r.param === 'UNSPECIFIED');
    const nonStdRa = spec.roughness.find(r => r.param === 'Ra' && !preferredRa.some(p => Math.abs(p - r.value) < 0.005));
    pushIssue({
      ruleId: 'R-SURF-01',
      title: '表面结构表示法与粗糙度参数检查',
      dimension: '材料与工艺',
      priority: 'P0',
      standardCode: 'GB/T 131-2006',
      status: invalidSurface ? 'UNKNOWN' : nonStdRa ? 'WARNING' : 'PASS',
      actualValue: invalidSurface ? `无法确认粗糙度参数或单位：${invalidSurface.raw}` : `已识别 ${spec.roughness.length} 处粗糙度标注：${spec.roughness.map(r => `${r.param} ${r.value}${r.limitType ? ' ' + r.limitType : ''} μm`).join('、')}`,
      requiredValue: 'Ra/Rz 表面粗糙度参数与上限标识须清晰可追溯，Ra 宜选用 GB/T 131 优先数列（0.2, 0.4, 0.8, 1.6, 3.2, 6.3, 12.5 μm）',
      risk: invalidSurface ? '无法提取完整表面结构要求' : nonStdRa ? '非优先系列粗糙度数值不利于工艺标准化与粗糙度样块比对' : '无异常',
      suggestion: invalidSurface ? '请核对表面粗糙度参数及单位' : nonStdRa ? `建议将 ${nonStdRa.raw} 调整为标准优先值序列` : '无需整改',
      evidenceItem: (invalidSurface || nonStdRa || spec.roughness[0]).item
    });

    // R-FUNC-01: Functional Role Driven Rule — Bearing Seat / Sealing Surface Roughness (GB/T 275 / GB/T 3452.3)
    for (const r of spec.roughness) {
      const role = r.functionalRole || 'UNCONFIRMED';
      const targetDesc = r.targetFeature ? `（关联特征 ${r.targetFeature.featureId}: ${r.targetFeature.dim.raw}）` : '';
      if (['BearingSeat','SealingSurface'].includes(role) &&
          (r.param !== 'Ra' || !Number.isFinite(r.value) || r.limitType === 'min' || r.unit !== 'μm')) {
        pushIssue({ruleId:'R-FUNC-01', title:`功能面粗糙度证据不足 ${targetDesc}`, dimension:'功能设计',
          standardCode:role === 'BearingSeat' ? 'GB/T 275-2015' : 'GB/T 3452.3-2005',
          status:'UNKNOWN', actualValue:r.raw, requiredValue:'须有可确认的 Ra 上限（μm）',
          risk:'参数、单位或限值方向不符，无法比较 Ra 上限', suggestion:'请确认原始标注和适用的 Ra 要求',
          evidenceItem:r.item, confirmTarget:{itemId:r.id,currentRole:role}});
      } else if (role === 'UNCONFIRMED') {
        pushIssue({
          ruleId: 'R-FUNC-01',
          title: `功能配合面粗糙度上限核验 ${targetDesc}`,
          dimension: '功能设计',
          priority: 'P0',
          standardCode: 'GB/T 275-2015',
          status: 'UNKNOWN',
          actualValue: `${r.raw} ${targetDesc} · 当前目标表面功能角色未确认`,
          requiredValue: 'GB/T 275-2015 / GB/T 3452.3：若该圆柱面功能角色为轴承安装面 (BearingSeat) 或动态密封面，则须满足 Ra ≤ 0.8 μm；未确认角色前不得盲目放行 PASS',
          risk: '若该表面实际装配滚动轴承或密封圈且 Ra > 0.8 μm，微观峰谷被压平后会引起轴承内圈松动、微动磨损或渗漏异响',
          suggestion: '请在下方确认该表面的真实工程功能角色，或直接点击「人工通过 / 人工不通过」完成签审判定',
          evidenceItem: r.item,
          confirmTarget: { itemId: r.id, currentRole: role }
        });
      } else if (role === 'BearingSeat') {
        const ok = r.value <= 0.8 + 1e-6;
        pushIssue({
          ruleId: 'R-FUNC-01',
          title: `轴承安装面粗糙度上限核验 ${targetDesc}`,
          dimension: '功能设计',
          priority: 'P0',
          standardCode: 'GB/T 275-2015',
          status: ok ? 'PASS' : 'FAIL',
          actualValue: `已确认功能角色：轴承安装面 (BearingSeat) · 实标 ${r.param} = ${r.value} μm`,
          requiredValue: 'GB/T 275-2015：滚动轴承配合安装面表面粗糙度须满足 Ra ≤ 0.8 μm（特殊工况须持有批准偏离单）',
          risk: ok ? '符合轴承安装面粗糙度上限要求' : `实标 Ra ${r.value} μm > 允许上限 0.8 μm，存在轴承配合面早期磨损、跑圈与 NVH 噪声风险`,
          suggestion: ok ? '无需整改' : `请将轴承安装面粗糙度由 Ra ${r.value} 加严至 Ra 0.8（磨削加工），或登记有效偏离批准`,
          evidenceItem: r.item,
          confirmTarget: { itemId: r.id, currentRole: role }
        });
      } else if (role === 'SealingSurface') {
        const ok = r.value <= 0.8 + 1e-6;
        pushIssue({
          ruleId: 'R-FUNC-01',
          title: `密封配合面粗糙度上限核验 ${targetDesc}`,
          dimension: '功能设计',
          priority: 'P0',
          standardCode: 'GB/T 3452.3-2005',
          status: ok ? 'PASS' : 'FAIL',
          actualValue: `已确认功能角色：密封配合面 (SealingSurface) · 实标 ${r.param} = ${r.value} μm`,
          requiredValue: 'GB/T 3452.3-2005：动态油封/O型圈密封面宜满足 Ra ≤ 0.8 μm',
          risk: ok ? '符合密封表面粗糙度要求' : `Ra ${r.value} μm 过粗易划伤唇形油封导致早期漏油/漏气失效`,
          suggestion: ok ? '无需整改' : `建议将密封配合面粗糙度加严至 Ra 0.8 或 Ra 0.4`,
          evidenceItem: r.item,
          confirmTarget: { itemId: r.id, currentRole: role }
        });
      } else {
        pushIssue({
          ruleId: 'R-FUNC-01',
          title: `功能配合面粗糙度上限核验 ${targetDesc}`,
          dimension: '功能设计',
          priority: 'P0',
          standardCode: 'GB/T 275-2015',
          status: 'NOT_APPLICABLE',
          actualValue: `已确认功能角色：${FUNCTIONAL_ROLES.find(x => x.id === role)?.label || role}（非轴承/密封精密面）`,
          requiredValue: 'GB/T 275-2015 / GB/T 3452.3 仅适用于轴承安装面或密封配合面',
          risk: '不适用该条轴承/密封面上限约束',
          suggestion: '无需执行轴承/密封面上限约束',
          evidenceItem: r.item,
          confirmTarget: { itemId: r.id, currentRole: role }
        });
      }
    }
  }

  // --- Dimension 6: 材料工艺与分品类专属规则包 + 图面自有条款升格 + 检验气泡 ---
  const allNotesJoined = spec.techNotes.map(n => n.value).join('；');
  const allTextJoined = (edm.rawDoc?.items || []).map(i => `${i.label || ''} ${i.value || ''}`).join('；');
  // R-MAT-01: Domain-aware process & flash/deburr/molding/assembly specification check
  if (ctx.partFamily === 'elastomer_seal') {
    const flashDims = spec.dimensions.filter(d => d.tolType === 'limit_max' && d.nominal <= 0.5);
    const hasDefectClause = /变形|歪斜|缺损|毛边|飞边|气泡|裂纹/.test(allNotesJoined);
    pushIssue({
      ruleId: 'R-MAT-01',
      title: '橡胶密封件合模飞边/错位极限与外观缺陷规范检查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'GB/T 3452.2-2007',
      status: (flashDims.length > 0 && hasDefectClause) ? 'PASS' : 'WARNING',
      actualValue: `局部合模飞边/错位上限标注 ${flashDims.length} 处（${flashDims.map(d => d.raw).slice(0, 3).join('、') || '未见'}）· 外观缺陷条款:${hasDefectClause ? '已声明' : '未见'}`,
      requiredValue: 'GB/T 3452.2：模压弹性体密封圈须明确分型面飞边/合模错位允许上限（如 0.08 max / 0.20 max）及无缺损歪斜要求',
      risk: '分型面飞边超差会破坏动静密封接触线导致减速箱进水渗脂',
      suggestion: (flashDims.length > 0 && hasDefectClause) ? '无需整改' : '建议补充局部放大分型面飞边/错位上限与外观缺陷条款',
      evidenceItem: flashDims[0]?.item || spec.techNotes[0]
    });
  } else if (ctx.partFamily === 'terminal_contact') {
    const hasBurrOrShear = /毛刺|毛口|飞边|塌角|压痕|划伤|变形/.test(allNotesJoined);
    const hasBendR = spec.dimensions.some(d => d.prefix === 'R') || /折弯|弯折|圆角|R\s*\d/i.test(allNotesJoined);
    pushIssue({
      ruleId: 'R-MAT-01',
      title: '铜合金冲压端子毛刺方向、折弯圆角与冲裁外观规范',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'GB/T 13914-2013',
      status: (hasBurrOrShear && hasBendR) ? 'PASS' : 'WARNING',
      actualValue: `技术要求 ${spec.techNotes.length} 条 · 冲裁毛刺/外观条款:${hasBurrOrShear ? '已声明' : '未见'} · 折弯圆角 R 标注:${hasBendR ? '有' : '未见'}`,
      requiredValue: 'GB/T 13914：铜带冲压折弯端子须明确去毛刺/毛刺方向控制及折弯内圆角过渡（防止半硬态黄铜折弯开裂及插接划伤护套）',
      risk: '冲裁毛刺超标或折弯内圆角过小会导致插拔力异常、线束护套刮伤及高低温振动下端子微裂纹',
      suggestion: (hasBurrOrShear && hasBendR) ? '无需整改' : '建议在《技术要求》明确冲裁毛刺允许上限/方向及未注折弯内圆角要求',
      evidenceItem: spec.techNotes.find(n => /毛刺|折弯|变形|表面/.test(n.value)) || spec.techNotes[0]
    });
  } else if (ctx.partFamily === 'plastic_housing' || ctx.partFamily === 'plastic_molded') {
    const hasGateOrParting = /分型线|注胶口|浇口|顶针|缩痕|缩水|拔模|飞边|毛刺/.test(allTextJoined);
    const hasRegrind = /再生材料|回料|水口料/.test(allTextJoined);
    pushIssue({
      ruleId: 'R-MAT-01',
      title: '注塑壳体/模塑件分型线、浇口禁区与成型外观规范',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'GB/T 14486-2008',
      status: hasGateOrParting ? 'PASS' : 'WARNING',
      actualValue: `分型线/浇口/毛刺成型要求:${hasGateOrParting ? '已明确' : '未见'} · 再生料比例管控:${hasRegrind ? '已明示' : '未见'}`,
      requiredValue: 'GB/T 14486 / GB/T 47067：注塑功能壳体须明确配合安装面禁止分型线/浇口、飞边毛刺控制及拔模/缩痕验收准则',
      risk: '安装密封面或齿轮基准面残留浇口/分型线毛刺会导致壳体合箱漏水、垂直度偏斜与啮合异音',
      suggestion: hasGateOrParting ? '无需整改' : '建议在《技术要求》或对应视图补充关键安装面禁分型线/禁注胶口、无缩痕毛刺及拔模斜度要求',
      evidenceItem: (edm.rawDoc?.items || []).find(i => /分型线|注胶口|毛刺/.test(i.value)) || spec.techNotes[0]
    });
  } else if (ctx.partFamily === 'motor_assembly') {
    const paramText = spec.techNotes.map(n => `${n.label} ${n.value}`).join('；');
    const hasPowerOrTorque = /额定功率|额定转矩|Rated\s*power|Rated\s*torque/i.test(paramText);
    const hasVoltageOrSpeed = /额定电压|额定转速|Rated\s*voltage|Rated\s*speed/i.test(paramText);
    const hasWiring = /引出线|接线|防水接头|航插|端子排/i.test(paramText);
    pushIssue({
      ruleId: 'R-MAT-01',
      title: '电机整机电气性能参数表与出线接口定义完整性核查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'GB/T 30549-2014',
      status: (hasPowerOrTorque && hasVoltageOrSpeed && hasWiring) ? 'PASS' : 'WARNING',
      actualValue: `已提取参数/技术条目 ${spec.techNotes.length} 项 · 功率/转矩:${hasPowerOrTorque ? '有' : '未见'} · 电压/转速:${hasVoltageOrSpeed ? '有' : '未见'} · 接线/接头定义:${hasWiring ? '有' : '未见'}`,
      requiredValue: '电机整机外形与参数图应完整明示额定功率、额定电压/电流、额定转速/转矩及动力/编码器接线引脚与防水接头规格',
      risk: '缺少核心电气参数或出线引脚定义会导致驱动器选型失配、错线烧毁或现场接插件无法对接',
      suggestion: (hasPowerOrTorque && hasVoltageOrSpeed && hasWiring) ? '无需整改' : '建议补齐缺失的额定电气参数或引出线位号/接头规格表',
      evidenceItem: spec.techNotes[0] || meta.partNameItem
    });
  } else if (ctx.partFamily === 'assembly_sub') {
    const hasAssySpec = /装配|组合|注塑|压接|导通|拉拔|插拔|外观|毛刺|尺寸/.test(allTextJoined);
    pushIssue({
      ruleId: 'R-MAT-01',
      title: '组件装配图包络定位尺寸与装配工艺要求核查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'QC/T 29106-2014',
      status: hasAssySpec ? 'PASS' : 'WARNING',
      actualValue: `组件图提取尺寸 ${spec.dimensions.length} 处 · 技术要求 ${spec.techNotes.length} 条（已切换装配图规则包，跳过单件切削未注倒角约束）`,
      requiredValue: 'QC/T 29106：组件装配图须具备关键装配包络/插针间距定位尺寸、子件配套/材料标识及防错装配要求',
      risk: '组件装配图若缺少定位基准或装配工艺约束，会导致端子错位、护套干涉或批量装配不良',
      suggestion: hasAssySpec ? '无需整改' : '建议补充子件 BOM 明细及装配定位/极性防错要求',
      evidenceItem: spec.techNotes[0] || spec.dimensions[0]?.item
    });
  } else {
    const procStd = (ctx.partFamily === 'housing_cover' && stdProfile.hasStampedSteel) ? 'GB/T 13914-2013' : 'GB/T 39568-2020';
    pushIssue({
      ruleId: 'R-MAT-01',
      title: '去毛刺/未注圆角及工艺技术要求完整性',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: procStd,
      status: (spec.hasBurrClause && spec.hasGeneralFilletChamfer) ? 'PASS' : 'WARNING',
      actualValue: `技术要求共 ${spec.techNotes.length} 条 · 去毛刺/飞边说明:${spec.hasBurrClause ? '有' : '未见'} · 未注圆角/倒角:${spec.hasGeneralFilletChamfer ? '有' : '未见'}`,
      requiredValue: '机电零件图纸应明确去毛刺/飞边清理要求及未注圆角/倒角过渡规范，避免应力集中与装配划伤',
      risk: '电机壳体/轴类残留毛刺脱落进入气隙会导致定转子擦碰、绕组击穿或轴承卡滞',
      suggestion: (spec.hasBurrClause && spec.hasGeneralFilletChamfer) ? '无需整改' : '建议在《技术要求》中补充“未注圆角/倒角 R0.3~R0.5，去净毛刺飞边”等工艺条款',
      evidenceItem: spec.techNotes[0]
    });
  }

  // R-MAT-02: Domain-specific mechanical/surface/coating/environmental specification check
  if (ctx.partFamily === 'elastomer_seal') {
    const hasRubberHardness = /IRHD|JIS\s*A|邵氏|Shore|硬度/i.test(allNotesJoined);
    const hasTensileOrTear = /拉伸|切断|抗拉|扯断/i.test(allNotesJoined);
    const hasCompSet = /永久变形|压缩率/i.test(allNotesJoined);
    const hasMechOrCompSet = hasTensileOrTear || hasCompSet;
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '橡胶密封件硬度标尺、力学性能与压缩永久变形条款核查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: stdProfile.hasJisHardness ? 'JIS K 6253' : 'GB/T 531.1-2008',
      status: (hasRubberHardness && hasMechOrCompSet) ? 'PASS' : 'WARNING',
      actualValue: `橡胶硬度标尺:${hasRubberHardness ? '已标明' : '未见'} · 拉伸/切断力学要求:${hasTensileOrTear ? '已标明' : '未见'} · 压缩永久变形要求:${hasCompSet ? '已标明' : '未见（若项目要求高温回弹考核请核对材料规范）'}`,
      requiredValue: `${stdProfile.hasJisHardness ? 'JIS K 6253（图面声明）' : 'GB/T 531.1'}：弹性体密封件应明确成品硬度标尺及允许范围（如 IRHD M / JIS A / Shore A），并分别核对拉伸/切断力学指标与压缩永久变形要求`,
      risk: hasCompSet ? '无异常' : '图面已标明硬度与拉伸/切断力学要求，但未单独声明压缩永久变形，高温长期受压工况需核对材料规范',
      suggestion: (hasRubberHardness && hasMechOrCompSet) ? (hasCompSet ? '无需整改' : '已满足基础力学与硬度条款；若项目要求压缩永久变形考核，请补充对应材料规范或试验记录') : '建议补充成品硬度标尺（如 IRHD M / JIS A）及拉伸/压缩永久变形技术要求',
      evidenceItem: spec.techNotes.find(n => /IRHD|JIS\s*A|硬度|永久变形|拉伸/i.test(n.value)) || meta.materialItem
    });
  } else if (ctx.partFamily === 'terminal_contact') {
    const hasPlating = /镀锡|镀银|镀镍|镀金|电镀|镀层|表面处理|钝化|防氧化/i.test(allTextJoined);
    const hasEnv = /RoHS|REACH|ELV|禁用物质|无铅|30512/i.test(allTextJoined);
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '导电端子铜带材料状态、表面镀层及环保合规核查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: hasPlating ? 'QC/T 29106-2014' : 'GB/T 2059-2017',
      status: hasPlating ? 'PASS' : 'WARNING',
      actualValue: `基体材料:${meta.material || '未明示'} · 表面镀层(镀锡/镀银/镍等):${hasPlating ? '已声明' : '未见'} · RoHS/环保条款:${hasEnv ? '已声明' : '未见'}`,
      requiredValue: 'GB/T 2059 / QC/T 29106：车用导电端子应明确铜合金带材牌号硬度态（如 C2680-H / H65）、表面镀层厚度与可焊/耐蚀性要求',
      risk: '铜端子未规定镀层或防氧化条款会导致接触电阻升高、温升烧蚀及焊点虚焊',
      suggestion: hasPlating ? '无需整改' : '建议在《技术要求》补充表面镀层种类与膜厚（如亮锡/雾锡 ≥3μm，底镍 ≥1μm）及 RoHS 合规要求',
      evidenceItem: spec.techNotes.find(n => /镀|表面|RoHS|无铅/i.test(n.value)) || meta.materialItem
    });
  } else if (ctx.partFamily === 'plastic_housing' || ctx.partFamily === 'plastic_molded') {
    const hasRegrindOrColor = /再生材料|颜色|本色|PBT|PA66|GF\d|阻燃|UL94/i.test(allTextJoined);
    const hasEnv = /RoHS|REACH|ELV|禁用物质|30512/i.test(allTextJoined);
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '玻纤注塑壳体材料牌号、再生料管控与环保规范核查',
      dimension: '客户及风险',
      priority: 'P1',
      standardCode: hasEnv ? 'GB/T 30512-2014' : 'GB/T 14486-2008',
      status: hasRegrindOrColor ? 'PASS' : 'WARNING',
      actualValue: `材料:${meta.material || '未标'} · 再生料/色号/指定料管控:${hasRegrindOrColor ? '已声明' : '未见'} · RoHS/禁用物质:${hasEnv ? '已声明' : '未见'}`,
      requiredValue: 'GB/T 14486 / GB/T 30512：车用玻纤注塑壳体应明确指定料号、再生材料比例上限（如 0% max）、颜色及禁用物质合规要求',
      risk: '未限制再生料回用比例会导致玻纤断裂、壳体强度与耐蠕变性能骤降并诱发装配开裂',
      suggestion: hasRegrindOrColor ? '无需整改' : '建议明确指定原料牌号与再生料上限（0% max），并核对 RoHS / GB/T 30512 要求',
      evidenceItem: (edm.rawDoc?.items || []).find(i => /再生材料|PBT|PA66|指定材料/.test(i.value)) || meta.materialItem
    });
  } else if (ctx.partFamily === 'motor_assembly') {
    const paramText = spec.techNotes.map(n => `${n.label} ${n.value}`).join('；');
    const hasInsul = /绝缘等级|Insulation\s*(?:class|level)/i.test(paramText);
    const hasDielectric = /绝缘耐压|Dielectric\s*strength|耐压/i.test(paramText);
    const hasIP = /防护等级|Protection\s*class|\bIP\d{2}\b/i.test(paramText);
    const hasCool = /冷却方式|Cooling\s*method/i.test(paramText);
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '电机整机绝缘等级、耐压安全、IP 防护与冷却方式核查',
      dimension: '客户及风险',
      priority: 'P0',
      standardCode: 'GB/T 4208-2017',
      status: (hasInsul && hasIP) ? 'PASS' : 'WARNING',
      actualValue: `绝缘等级:${hasInsul ? '已标明' : '未见'} · 绝缘耐压:${hasDielectric ? '已标明' : '未见'} · IP 防护等级:${hasIP ? '已标明' : '未见'} · 冷却方式:${hasCool ? '已标明' : '未见'}`,
      requiredValue: 'GB/T 4208 / 电机安规：整机图纸须明确绕组绝缘等级（如 F/H 级）、工频耐压试验值、外壳防护等级（如 IP54/IP65）及冷却方式',
      risk: '缺少绝缘耐压或防护等级要求将导致电气安规风险与现场进尘进水失效',
      suggestion: (hasInsul && hasIP) ? '无需整改（建议同步核查型式试验报告与实测耐压记录）' : '建议补充绕组绝缘等级、绝缘耐压及外壳防护等级 IP 代码',
      evidenceItem: spec.techNotes.find(n => /绝缘|防护|IP|冷却/i.test(`${n.label} ${n.value}`)) || spec.techNotes[0]
    });
  } else if (ctx.partFamily === 'assembly_sub') {
    const hasElecOrPull = /导通|耐压|绝缘|插拔|拉拔|拉力|力值|气密|测试|实验|检验/i.test(allTextJoined);
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '组件总成电性能/机械保持力与出厂检验规范核查',
      dimension: '制造与检验',
      priority: 'P1',
      standardCode: 'QC/T 29106-2014',
      status: hasElecOrPull ? 'PASS' : 'WARNING',
      actualValue: hasElecOrPull ? '已包含组件电性能/拉拔/检验试验条款' : '图面未提取到导通/绝缘/插拔保持力等组件出厂检验要求',
      requiredValue: 'QC/T 29106：端子及电连接组件应明确端子保持力/拉拔力、导通与绝缘耐压检验基准',
      risk: '缺少端子保持力或导通试验条款会导致装车后退针、虚接或接触不良失效',
      suggestion: hasElecOrPull ? '无需整改' : '建议在组件图技术要求中补充端子拉拔保持力与 100% 导通/外观检验规范',
      evidenceItem: spec.techNotes[0] || meta.partNameItem
    });
  } else if (ctx.partFamily === 'motor_shaft') {
    const hm = allNotesJoined.match(/(?:HRC|HBW|HV)\s*(\d+(?:\.\d+)?)\s*(?:[~～\-−]\s*(\d+(?:\.\d+)?))?/i) ||
      (edm.rawDoc?.items || []).map(i => i.value).join(' ').match(/(?:HRC|HBW|HV)\s*(\d+(?:\.\d+)?)\s*(?:[~～\-−]\s*(\d+(?:\.\d+)?))?/i);
    const span = (hm && hm[2]) ? Math.abs(+hm[2] - +hm[1]) : 0;
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '电机轴热处理硬度区间规范性检查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'GB/T 39568-2020',
      status: !hm ? 'WARNING' : (span > 10 ? 'WARNING' : 'PASS'),
      actualValue: hm ? `已声明硬度要求：${hm[0]}（带宽 ${span || 0}）` : `材料 ${meta.material || '钢轴'} 未提取到调质/高频淬火硬度区间`,
      requiredValue: '合金钢/碳钢电机轴应明确调质或表面感应淬火硬度区间（如 HRC 28~32，常规控制带宽 ≤ 8 HRC）',
      risk: '轴类缺少热处理硬度要求会导致输出轴扭转屈服、键槽挤压变形或轴承位磨损',
      suggestion: !hm ? '建议在技术要求中明确热处理工艺与硬度区间（如 HRC 28~32）' : (span > 10 ? '硬度允许跨度偏宽，建议收窄至 4~6 HRC 以稳定机械性能' : '无需整改'),
      evidenceItem: spec.techNotes.find(n => /HRC|HBW|HV|热处理|调质|淬火/i.test(n.value)) || meta.materialItem
    });
  } else if (ctx.partFamily === 'housing_cover') {
    const hasSaltOrCoat = /盐雾|镀层|镀锌|电泳|阳极氧化|钝化|防腐/i.test(allNotesJoined);
    pushIssue({
      ruleId: 'R-MAT-02',
      title: '金属壳体表面防护镀层与盐雾耐蚀规范核查',
      dimension: '材料与工艺',
      priority: 'P1',
      standardCode: 'GB/T 10125-2021',
      status: hasSaltOrCoat ? 'PASS' : 'WARNING',
      actualValue: hasSaltOrCoat
        ? '已声明表面防腐镀层/盐雾耐蚀条款（环保禁用物质/RoHS 均质材料合规由 JC-R-SUBSTANCES 独立核查）'
        : '技术要求未见表面防腐镀层或盐雾试验条款',
      requiredValue: 'GB/T 10125：金属冲压壳体应明确表面防护镀层膜厚与中性盐雾耐蚀等级（禁用物质合规单独执行 GB/T 30512 均质材料核查）',
      risk: '缺少防腐镀层或盐雾耐蚀条款会导致车载潮湿环境下早期生锈',
      suggestion: hasSaltOrCoat ? '无需整改（禁用物质证据请见 JC-R-SUBSTANCES）' : '建议补充表面防腐镀层膜厚及 GB/T 10125 盐雾耐蚀要求',
      evidenceItem: spec.techNotes.find(n => /盐雾|镀层|10125/i.test(n.value)) || meta.materialItem
    });
  }

  // R-CLAUSE-01: Drawing-Clause Self-Binding — elevate explicit drawing-declared specialized clauses into traceable checks
  const specialClauses = [];
  const clausePatterns = [
    { key: 'env', re: /RoHS|REACH|ELV|禁用物质|GB\/?T\s*30512|无铅/i, tag: '环保禁用物质 (GB/T 30512 / RoHS)', stdCode: 'GB/T 30512-2014' },
    { key: 'coat', re: /镀层厚度|镀锡|镀银|镀镍|镀锌|盐雾/i, tag: '表面镀层/耐蚀要求', stdCode: 'GB/T 10125-2021' },
    { key: 'parting', re: /分型线|注胶口|不允许有.*浇口|综合面/i, tag: '关键安装面分型线/浇口禁区', stdCode: 'GB/T 14486-2008' },
    { key: 'leak', re: /漏气实验|气密|不能冒泡/i, tag: '浸水气密/漏气试验规范', stdCode: 'GB/T 4208-2017' },
    { key: 'torque', re: /拧紧扭矩|\d+(?:\.\d+)?\s*N\s*[·.]?\s*m\b/i, tag: '紧固装配扭矩防开裂要求', stdCode: 'GB/T 14486-2008' },
    { key: 'cpk', re: /CPK\s*[≥>=]\s*\d|抽样检查/i, tag: '特殊特性 CPK / 抽检管控条款', stdCode: 'GB/T 1958-2017' }
  ];
  for (const cp of clausePatterns) {
    const hitItem = (edm.rawDoc?.items || []).find(i => (i.category === '技术要求' || i.category === '其他标注') && cp.re.test(String(i.value || '')));
    if (hitItem) {
      specialClauses.push({ ...cp, item: hitItem });
      stdProfile.addStd(cp.stdCode, `图面自声明：${cp.tag}`, `本图条款「${String(hitItem.value).slice(0, 26)}」`, `图面直接声明${cp.tag}，自动升格绑定对应标准依据`);
    }
  }
  if (specialClauses.length > 0) {
    const primaryClause = specialClauses[0];
    pushIssue({
      ruleId: 'R-CLAUSE-01',
      title: `本图自声明专属技术条款合规映射（命中 ${specialClauses.length} 项）`,
      dimension: '客户及风险',
      priority: 'P1',
      standardObj: {
        code: `本图技术要求 + ${specialClauses.map(c => c.stdCode).filter((v, i, a) => a.indexOf(v) === i).slice(0, 2).join(' / ')}`,
        title: `图面明示专属条款动态升格依据（${specialClauses.map(c => c.tag).join('、')}）`,
        category: '00 本图声明标准与条款',
        priority: 'P1',
        sourceType: 'drawing_clause',
        url: ''
      },
      status: 'PASS',
      actualValue: specialClauses.map(c => `【${c.tag}】${String(c.item.value).slice(0, 42)}`).join(' ｜ '),
      requiredValue: '图面自声明的环保、镀层/盐雾、分型线禁区及气密试验条款须在首件检验（FAIR）与工艺卡中逐项承接',
      risk: '图面专属条款若未传递至检验计划，量产阶段易出现漏检或客户审核不符合项',
      suggestion: '已自动抽取并映射至对应国标/工艺控制项，建议同步纳入首件检验控制计划',
      evidenceItem: primaryClause.item,
      evidenceItems: specialClauses.map(c => c.item)
    });
  }

  // R-INSP-01: Inspection Balloon Continuity & Orphan Check (FAI / GB/T 1958)
  const allBalloons = [];
  let orphanBalloonItem = null;
  for (const it of edm.rawDoc?.items || []) {
    const nums = parseBalloonNums(it.label);
    allBalloons.push(...nums);
    if (/^【\d+】$/.test(String(it.value || '').trim())) orphanBalloonItem = it;
  }
  if (allBalloons.length > 0) {
    const uniq = [...new Set(allBalloons)].sort((a, b) => a - b);
    const maxNo = uniq[uniq.length - 1];
    const missingNos = [];
    for (let k = 1; k <= maxNo; k++) if (!uniq.includes(k)) missingNos.push(k);
    pushIssue({
      ruleId: 'R-INSP-01',
      title: '首件检验气泡号【1~N】连号与绑定核验',
      dimension: '制造与检验',
      priority: 'P1',
      standardCode: 'GB/T 1958-2017',
      status: (missingNos.length === 0 && !orphanBalloonItem) ? 'PASS' : 'WARNING',
      actualValue: `最大气泡号 【${maxNo}】，已提取 ${uniq.length} 个唯一编号${missingNos.length ? `，断号：【${missingNos.join('】【')}】` : '（1~' + maxNo + ' 连续无断号）'}${orphanBalloonItem ? '，含未绑定孤立气泡' : ''}`,
      requiredValue: 'FAI 检验气泡号应从 1 连续编排且逐一明确指向受控尺寸、公差或技术要求条款',
      risk: '气泡断号或孤立悬浮会导致首件检验报告（FAIR / PPAP）漏检关键尺寸',
      suggestion: (missingNos.length === 0 && !orphanBalloonItem) ? '无需整改' : `请复核断号气泡【${missingNos.slice(0, 6).join('】【')}】对应特征是否漏标或跳号`,
      evidenceItem: orphanBalloonItem
    });
  }

  // --- Dimension 7: V2 知识图谱本体关联与跨文档规则推理 (KG V2 Ontology Graph-Pattern Rules) ---
  if (edm.L6_Ontology) {
    const kgIssues = evaluateOntologyRulesOnEDM(edm, edm.L6_Ontology);
    for (const ki of kgIssues) {
      pushIssue(ki);
      if (ki.standardCode) {
        stdProfile.addStd(ki.standardCode, `本体规则 ${ki.ruleId}`, `V2 本体对齐：${edm.L6_Ontology.identity?.masterPart?.label || ctx.partFamilyLabel}`, ki.title);
      }
    }
  }

  // Summary Metrics (Strictly separating Coverage vs Accuracy / Pass Rate & Released vs Unreleased Advisory Rules!)
  const counts = { PASS: 0, FAIL: 0, ADVISORY_FAIL: 0, WARNING: 0, UNKNOWN: 0, NOT_APPLICABLE: 0, APPROVED_EXCEPTION: 0, EXECUTION_ERROR: 0 };
  for (const r of results) {
    counts[r.status] = (counts[r.status] || 0) + 1;
    if (r.status === 'FAIL' && r.advisoryOnly) counts.ADVISORY_FAIL += 1;
  }
  const blockingFailCount = counts.FAIL - counts.ADVISORY_FAIL;
  const hasUnreleasedAdvisory = results.some(r => r.advisoryOnly && (r.status === 'FAIL' || r.status === 'WARNING' || r.status === 'UNKNOWN'));
  const applicableTotal = results.length - counts.NOT_APPLICABLE;
  const autoResolved = applicableTotal - counts.UNKNOWN - counts.EXECUTION_ERROR;
  const autoCoveragePct = applicableTotal > 0 ? Math.round((autoResolved / applicableTotal) * 100) : 100;
  const manualDecisionCount = results.filter(r => r.manualDecision).length;
  const elapsedMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart));
  const runKey = fingerprint(JSON.stringify([REVIEW_VERSION, docFingerprint,
    results.map(r => [r.issueKey, r.status, r.advisoryOnly, r.manualDecision, r.staleDecision, r.suggestion])]));
  const dimensionCount = spec.dimensions.length + incomplete.length;

  // Rule-to-Input DependencyIndex (supports V2 Architecture Ch.6.3 / Ch.11.2 incremental change impact analysis)
  const dependencyIndex = {};
  for (const r of results) {
    const deps = new Set();
    if (/^R-DOC/.test(r.ruleId)) deps.add('metadata').add('revisions');
    if (/^R-DIM|^R-TOL/.test(r.ruleId)) deps.add('dimensions').add('generalTolerance');
    if (r.ruleId === 'R-DIM-05') deps.add('revisions');
    if (/^R-GDT/.test(r.ruleId)) deps.add('gdts').add('datums');
    if (/^R-SURF|^R-FUNC/.test(r.ruleId)) deps.add('roughness').add('functionalRole');
    if (/^R-MAT|^R-CLAUSE/.test(r.ruleId)) deps.add('material').add('techNotes');
    if (/^R-INSP/.test(r.ruleId)) deps.add('balloons');
    if (/^JC-R-/.test(r.ruleId)) deps.add('ontology').add('material').add('dimensions');
    dependencyIndex[r.ruleId] = [...deps];
  }

  return {
    results,
    counts,
    blockingFailCount,
    advisoryFailCount: counts.ADVISORY_FAIL,
    applicableTotal,
    autoResolved,
    autoCoveragePct,
    dimensionCoveragePct: dimensionCount ? Math.round(100 * spec.dimensions.length / dimensionCount) : null,
    manualDecisionCount,
    runMeta: {
      runId: `RUN-${docFingerprint.slice(3)}-${runKey.slice(3)}`,
      engineVersion: REVIEW_VERSION,
      timestamp: new Date().toISOString(),
      docFingerprint,
      elapsedMs,
      totalRules: results.length,
      applicableTotal,
      autoCoveragePct
    },
    dependencyIndex,
    standardProfile: {
      draftingSystem: stdProfile.draftingSystem,
      partFamily: ctx.partFamily,
      partFamilyLabel: ctx.partFamilyLabel,
      applicableStandards: stdProfile.applicableStandards
    },
    // Only released/standard rules trigger automatic REJECT_NEEDS_FIX; unreleased advisory-only rules force PENDING_ENGINEER_REVIEW.
    overallGate: blockingFailCount > 0 ? 'REJECT_NEEDS_FIX' : ((counts.UNKNOWN > 0 || counts.WARNING > 0 || counts.EXECUTION_ERROR > 0 || hasUnreleasedAdvisory) ? 'PENDING_ENGINEER_REVIEW' : 'READY_FOR_SIGN_OFF')
  };
}

// 5.5 1D Tolerance Stackup Engine — Exact Micrometer Worst-Case + Statistical RSS (3σ)
export function evaluateToleranceStackup(links = [], { minAllowedMm = 0.0, maxAllowedMm = 0.5, kSigma = 3 } = {}) {
  const validLinks = (links || []).filter(l => l && Number.isFinite(Number(l.nominalMm)));
  if (validLinks.length < 2) {
    return { status: 'UNKNOWN', message: '请至少添加 2 个尺寸环（含增环 + / 减环 −）以执行 1D 尺寸链叠加计算' };
  }
  let wcMinUm = 0, wcMaxUm = 0, nomUm = 0, midSumUm = 0, varSumUm2 = 0;
  const details = [];
  for (const l of validLinks) {
    const sign = Number(l.sign) < 0 ? -1 : 1;
    const nUm = toUm(l.nominalMm);
    const upUm = toUm(l.upperDevMm ?? 0);
    const loUm = toUm(l.lowerDevMm ?? 0);
    const loLim = nUm + loUm;
    const hiLim = nUm + upUm;
    const halfTolUm = (hiLim - loLim) / 2;
    const midUm = (hiLim + loLim) / 2;

    nomUm += sign * nUm;
    midSumUm += sign * midUm;
    if (sign > 0) {
      wcMaxUm += hiLim;
      wcMinUm += loLim;
    } else {
      wcMaxUm -= loLim;
      wcMinUm -= hiLim;
    }
    const v2 = halfTolUm * halfTolUm;
    varSumUm2 += v2;
    details.push({
      label: l.label || '尺寸环',
      sign,
      nominalMm: Number(l.nominalMm),
      upperDevMm: fromUm(upUm),
      lowerDevMm: fromUm(loUm),
      halfTolMm: fromUm(halfTolUm),
      tolSource: l.tolSource || '显式公差',
      _v2: v2,
      _halfTolUm: halfTolUm
    });
  }

  const wcHalfTolUm = (wcMaxUm - wcMinUm) / 2;
  const rssHalfTolUm = Math.sqrt(varSumUm2);
  const rssMinUm = Math.round(midSumUm - rssHalfTolUm);
  const rssMaxUm = Math.round(midSumUm + rssHalfTolUm);
  const minAllowUm = toUm(minAllowedMm);
  const maxAllowUm = toUm(maxAllowedMm);

  const wcInWindow = wcMinUm >= minAllowUm && wcMaxUm <= maxAllowUm;
  const rssInWindow = rssMinUm >= minAllowUm && rssMaxUm <= maxAllowUm;
  const totalHalfSum = details.reduce((s, d) => s + d._halfTolUm, 0) || 1;
  for (const d of details) {
    d.wcContribPct = +((d._halfTolUm / totalHalfSum) * 100).toFixed(1);
    d.rssContribPct = varSumUm2 > 0 ? +((d._v2 / varSumUm2) * 100).toFixed(1) : 0;
    delete d._v2;
    delete d._halfTolUm;
  }
  const topDriver = [...details].sort((a, b) => b.rssContribPct - a.rssContribPct)[0];

  let status = 'PASS';
  let conclusion = '';
  if (wcInWindow) {
    conclusion = `极值法 [${fmtMm(fromUm(wcMinUm))} ~ ${fmtMm(fromUm(wcMaxUm))}] mm 与统计法 RSS(3σ) [${fmtMm(fromUm(rssMinUm))} ~ ${fmtMm(fromUm(rssMaxUm))}] mm 均落在目标窗口 [${fmtMm(minAllowedMm)} ~ ${fmtMm(maxAllowedMm)}] mm 内，100% 满足互换装配要求。`;
  } else if (rssInWindow) {
    status = 'WARNING';
    conclusion = `极值法 [${fmtMm(fromUm(wcMinUm))} ~ ${fmtMm(fromUm(wcMaxUm))}] mm 超出目标窗口，但统计法 RSS(3σ) [${fmtMm(fromUm(rssMinUm))} ~ ${fmtMm(fromUm(rssMaxUm))}] mm 满足窗口（主要方差贡献环：「${topDriver?.label}」占 ${topDriver?.rssContribPct}%）；建议评估统计装配风险或加严主贡献环公差。`;
  } else {
    status = 'FAIL';
    conclusion = `极值法 [${fmtMm(fromUm(wcMinUm))} ~ ${fmtMm(fromUm(wcMaxUm))}] mm 与统计法 RSS(3σ) [${fmtMm(fromUm(rssMinUm))} ~ ${fmtMm(fromUm(rssMaxUm))}] mm 均超出目标窗口 [${fmtMm(minAllowedMm)} ~ ${fmtMm(maxAllowedMm)}] mm，存在明确干涉/超差风险！首要优化环：「${topDriver?.label}」（RSS 方差贡献 ${topDriver?.rssContribPct}%）。`;
  }

  return {
    status,
    linkCount: details.length,
    nominalMm: fromUm(nomUm),
    meanMm: fromUm(Math.round(midSumUm)),
    wcMinMm: fromUm(wcMinUm),
    wcMaxMm: fromUm(wcMaxUm),
    wcToleranceMm: fromUm(wcMaxUm - wcMinUm),
    wcHalfTolMm: fromUm(Math.round(wcHalfTolUm)),
    rssMinMm: fromUm(rssMinUm),
    rssMaxMm: fromUm(rssMaxUm),
    rssHalfTolMm: fromUm(Math.round(rssHalfTolUm)),
    kSigma,
    allowedRange: [minAllowedMm, maxAllowedMm],
    wcInWindow,
    rssInWindow,
    topDriver,
    links: details,
    conclusion
  };
}

// 5. Cross-Drawing Shaft-Hole Mating Fit Calculator (Exact Micrometer Precision)
export function evaluateShaftHoleFit(shaftDim, holeDim, { minAllowedMm = 0.0, maxAllowedMm = 0.030 } = {}) {
  if (!shaftDim || !holeDim) {
    return { status: 'UNKNOWN', message: '请选择需要校核的轴外径特征与配合孔内径特征' };
  }
  if (shaftDim.minLimit == null || shaftDim.maxLimit == null || holeDim.minLimit == null || holeDim.maxLimit == null) {
    return {
      status: 'UNKNOWN',
      shaftRaw: shaftDim.raw,
      holeRaw: holeDim.raw,
      message: '轴或孔缺少显式极限偏差（或非常用公差带），无法直接计算极限配合间隙，请补充公差后计算'
    };
  }
  const sMinUm = toUm(shaftDim.minLimit), sMaxUm = toUm(shaftDim.maxLimit);
  const hMinUm = toUm(holeDim.minLimit), hMaxUm = toUm(holeDim.maxLimit);

  // Clearance = Hole - Shaft (negative clearance = interference!)
  const minClearanceUm = hMinUm - sMaxUm;
  const maxClearanceUm = hMaxUm - sMinUm;
  const minClearanceMm = fromUm(minClearanceUm);
  const maxClearanceMm = fromUm(maxClearanceUm);

  let fitType = '过渡配合 (Transition Fit)';
  if (minClearanceUm >= 0) fitType = '间隙配合 (Clearance Fit)';
  else if (maxClearanceUm <= 0) fitType = '过盈配合 (Interference Fit)';

  const nominalMismatch = Math.abs(shaftDim.nominal - holeDim.nominal) >= 0.5;
  const inWindow = minClearanceUm >= toUm(minAllowedMm) && maxClearanceUm <= toUm(maxAllowedMm);

  let status = inWindow ? 'PASS' : 'FAIL';
  let conclusion = '';
  if (nominalMismatch) {
    status = 'FAIL';
    conclusion = `公称直径失配！轴公称直径 ⌀${shaftDim.nominal} mm 与配合孔 ⌀${holeDim.nominal} mm 相差 ${Math.abs(shaftDim.nominal - holeDim.nominal).toFixed(3)} mm（计算间隙 ${fmtMm(minClearanceMm)} ~ ${fmtMm(maxClearanceMm)} mm），存在跨版本改轴未改孔的装配干涉/失配错误！`;
  } else if (inWindow) {
    conclusion = `${fitType}，极限间隙 [${fmtMm(minClearanceMm)} ~ ${fmtMm(maxClearanceMm)}] mm 落在目标允许区间 [${fmtMm(minAllowedMm)} ~ ${fmtMm(maxAllowedMm)}] mm 内，满足配合设计要求。`;
  } else {
    conclusion = `${fitType}，极限间隙 [${fmtMm(minClearanceMm)} ~ ${fmtMm(maxClearanceMm)}] mm 超出目标允许区间 [${fmtMm(minAllowedMm)} ~ ${fmtMm(maxAllowedMm)}] mm，需调整公差带或确认过盈压装工艺。`;
  }

  return {
    status,
    fitType,
    nominalMismatch,
    shaftRaw: shaftDim.raw,
    holeRaw: holeDim.raw,
    shaftLimits: [shaftDim.minLimit, shaftDim.maxLimit],
    holeLimits: [holeDim.minLimit, holeDim.maxLimit],
    minClearanceMm,
    maxClearanceMm,
    fitToleranceMm: fromUm(maxClearanceUm - minClearanceUm),
    allowedRange: [minAllowedMm, maxAllowedMm],
    standard: STANDARDS_INDEX['DEMO-SPEC-001'],
    conclusion
  };
}

// 6. Cross-Version Semantic Diff & Impacted Rule Re-review Engine (Chapter 8.2 / 9.1)
function semanticSignature(item, idxInCat) {
  const bNums = parseBalloonNums(item.label);
  if (bNums.length > 0) return `${item.category}::B${bNums.join('_')}`;
  if (item.category === '基本信息') return `BASIC::${item.label}`;
  if (item.category === '版本记录') return `REV::${item.label}`;
  if (/粗糙度/.test(item.label) || /^(?:Ra|Rz)/i.test(item.value)) return `SURF::${idxInCat}`;
  if (/^基准/.test(item.label)) return `DATUM::${item.value}`;
  if (/[⊥▱∥≡○◎⌖↗⇗]/.test(item.value)) return `GDT::${item.value[0]}::${idxInCat}`;
  if (item.category === '技术要求') {
    const cm = String(item.value).match(/^(\d+)[、.．]/);
    return `NOTE::${cm ? cm[1] : idxInCat}`;
  }
  // Spatial + prefix fallback for unballooned dimensions
  const pm = String(item.value).match(/^(?:\d+[-×xX])?[ØΦφ⌀RrMmCc]?/);
  const qx = item.box ? Math.round(item.box[0] * 8) : 0;
  const qy = item.box ? Math.round(item.box[1] * 8) : 0;
  return `DIM::${pm ? pm[0] : ''}::${qx}_${qy}::${idxInCat}`;
}

export function runVersionDiffReview(edmV1, reviewV1, edmV2, reviewV2, fitCheckV2 = null) {
  const items1 = edmV1.rawDoc?.items || [];
  const items2 = edmV2.rawDoc?.items || [];

  const buildMap = list => {
    const catCounters = {};
    const map = new Map();
    for (const it of list) {
      catCounters[it.category] = (catCounters[it.category] || 0) + 1;
      const sig = semanticSignature(it, catCounters[it.category]);
      map.set(sig, it);
    }
    return map;
  };

  const m1 = buildMap(items1);
  const m2 = buildMap(items2);

  const modified = [];
  const added = [];
  const removed = [];
  let unchangedCount = 0;

  for (const [sig, it2] of m2.entries()) {
    const it1 = m1.get(sig);
    if (!it1) {
      added.push({ sig, v2: it2 });
    } else if (String(it1.value).trim() !== String(it2.value).trim()) {
      const depIdx = reviewV2?.dependencyIndex || {};
      const changedDepKeys = new Set();
      if (/粗糙度/.test(it2.label) || /^(?:Ra|Rz)/i.test(it2.value)) changedDepKeys.add('roughness').add('functionalRole');
      if (/[⊥▱∥≡○⌭◎⌖↗⇗]/.test(it2.value) || /^基准/.test(it2.label)) changedDepKeys.add('gdts').add('datums');
      if (it2.category === '尺寸与公差' && !/粗糙度/.test(it2.label)) changedDepKeys.add('dimensions').add('generalTolerance');
      if (it2.category === '基本信息') {
        changedDepKeys.add('metadata');
        if (/材料|材质/.test(it2.label)) changedDepKeys.add('material').add('ontology');
      }
      if (it2.category === '技术要求') changedDepKeys.add('techNotes').add('generalTolerance');
      if (it2.category === '版本记录') changedDepKeys.add('revisions');
      const impactSet = new Set();
      for (const [rid, rdeps] of Object.entries(depIdx)) {
        if (rdeps.some(dk => changedDepKeys.has(dk))) impactSet.add(rid);
      }
      if (changedDepKeys.has('dimensions')) impactSet.add('跨图轴孔配合/尺寸链重算');
      const impactRules = [...impactSet];
      modified.push({ sig, label: it2.label, oldVal: it1.value, newVal: it2.value, v1: it1, v2: it2, impactRules });
    } else {
      unchangedCount++;
    }
  }
  for (const [sig, it1] of m1.entries()) {
    if (!m2.has(sig)) removed.push({ sig, v1: it1 });
  }

  // Compare rule states V1 -> V2 to identify Suggested Closures vs Newly Introduced Issues
  const r1ByKey = new Map(reviewV1.results.map(r => [`${r.ruleId}::${r.title.replace(/（.*?）/g, '')}`, r]));
  const resolvedIssues = [];
  const regressedIssues = [];

  for (const r2 of reviewV2.results) {
    const k = `${r2.ruleId}::${r2.title.replace(/（.*?）/g, '')}`;
    const r1 = r1ByKey.get(k);
    if (r1 && (r1.status === 'FAIL' || r1.status === 'WARNING') && r2.status === 'PASS') {
      resolvedIssues.push({ ruleId: r2.ruleId, title: r2.title, from: r1.status, to: r2.status, detail: `${r1.actualValue} → ${r2.actualValue}`, v2Issue: r2 });
    } else if (r2.status === 'FAIL' && (!r1 || r1.status !== 'FAIL')) {
      regressedIssues.push({ ruleId: r2.ruleId, title: r2.title, from: r1?.status || 'NEW', to: r2.status, detail: r2.actualValue, v2Issue: r2 });
    }
  }

  if (fitCheckV2 && fitCheckV2.status === 'FAIL') {
    regressedIssues.push({
      ruleId: 'R-FIT-01',
      title: '跨图关联重检：轴—孔配合间隙失配风险',
      from: 'PASS',
      to: 'FAIL',
      detail: fitCheckV2.conclusion,
      v2Issue: null
    });
  }

  return {
    v1Name: edmV1.L2_Specifications.metadata.docName,
    v2Name: edmV2.L2_Specifications.metadata.docName,
    v1Rev: edmV1.L2_Specifications.metadata.revision || 'V1',
    v2Rev: edmV2.L2_Specifications.metadata.revision || 'V2',
    modified,
    added,
    removed,
    unchangedCount,
    resolvedIssues,
    regressedIssues
  };
}

// Format structured dimension tolerance limits accurately (fixing unilateral min/MAX vs untoleranced)
export function formatDimLimitDesc(d, generalTol = null) {
  const unitStr = d.unit === 'deg' ? '°' : ' mm';
  if (d.minLimit != null && d.maxLimit != null) {
    if (d.tolType === 'theoretical') return `理论正确尺寸 [${d.nominal}${unitStr}]（不继承未注公差）`;
    return `[${fmtMm(d.minLimit)} ~ ${fmtMm(d.maxLimit)}]${unitStr}`;
  }
  if (d.tolType === 'limit_min') return `单边下限 ≥ ${fmtMm(d.minLimit)}${unitStr}（不按未注公差处理）`;
  if (d.tolType === 'limit_max') return `单边上限 ≤ ${fmtMm(d.maxLimit)}${unitStr}（不按未注公差处理）`;
  if (d.tolType === 'reference') return `参考尺寸 (${d.nominal}${unitStr})（仅参考，不继承公差）`;
  if (d.tolType === 'iso_zone') return `公差带 ${d.isoZone}（待核验完整国标表）`;
  if (d.prefix === 'M') return `螺纹规格 M${d.nominal}（按螺纹标准判定）`;
  if (generalTol) {
    if (generalTol.type === 'standard') {
      const gVal = !d.isAngular ? lookupGeneralLinearTol(d.nominal, generalTol.grade) : null;
      return gVal != null
        ? `继承 ${generalTol.standard}-${generalTol.grade} (±${gVal} mm)`
        : `继承 ${generalTol.standard}-${generalTol.grade}`;
    }
    return `继承全局未注公差 (±${generalTol.explicitMm} mm)`;
  }
  return '无显式公差（未见全局未注公差）';
}

// Structured Technical Requirement Clause Parser (Schema V0.3 §3.6 — Full 8-Element Breakdown)
export function parseTechRequirement(item) {
  const raw = String(item.value || '').trim();
  const balloons = parseBalloonNums(item.label);
  const cm = raw.match(/^(\d+)[、.．\s]+(.*)$/);
  const clauseNo = cm ? +cm[1] : null;
  const body = cm ? cm[2].trim() : raw;

  let reqType = '通用技术要求';
  let target = '整件';
  const params = [];
  const units = new Set();
  const conditions = [];
  const acceptances = [];
  let processStage = '常规工序（未分前后阶段）';

  const stdRefs = [...body.matchAll(/(?:GB\/?T|ISO|QC\/?T|ASTM|DIN|RoHS|REACH)[\s\-]*[A-Z0-9.\-]*/gi)]
    .map(m => m[0].replace(/\s+/g, ' ').replace(/GB\/T-/i, 'GB/T ').trim())
    .filter(s => s.length >= 4);

  if (/未注|无指示|一般公差|GB\/?T\s*1804|ISO\s*2768|DIMENSIONS\s*IN/i.test(body)) {
    reqType = '一般公差 / 单位声明';
    target = '全图未注公差尺寸与棱边';
    const pm = body.match(/±\s*\d+(?:\.\d+)?\s*(?:mm|°)?/);
    const rf = body.match(/未注(?:圆角|倒角)\s*[RC]?\d+(?:\.\d+)?/i);
    if (pm) { params.push(`未注线性公差 ${pm[0]}`); units.add(pm[0].includes('°') ? '°' : 'mm'); }
    if (rf) { params.push(rf[0]); units.add('mm'); }
    acceptances.push('局部明示公差优先于全局一般公差');
  } else if (/氧化|电镀|镀层|钝化|喷涂|电泳|盐雾|防腐|表面处理/i.test(body)) {
    reqType = '表面处理与耐蚀要求';
    target = '零件外露/指定表面';
    processStage = /处理前|镀前|氧化前/.test(body)
      ? '处理前尺寸'
      : (/处理后|镀后|氧化后/.test(body) ? '处理后尺寸' : '处理前后尺寸阶段未明示（待确认）');
    const proc = body.match(/(?:本色)?(?:阳极氧化|硬质氧化|镀锌|镀镍|镀铬|发黑|钝化|电泳|喷涂)/);
    const thick = body.match(/(?:厚度|膜厚)[^0-9]{0,6}(?:min|≥)?[:：]?\s*\d+(?:\.\d+)?\s*(?:μm|um|mm)/i);
    const salt = body.match(/盐雾(?:试验)?\s*\d+\s*(?:h|小时)/i);
    if (proc) params.push(`工艺：${proc[0]}`);
    if (thick) { params.push(thick[0]); units.add(/mm/i.test(thick[0]) ? 'mm' : 'μm'); }
    if (salt) { conditions.push(salt[0]); units.add('h'); }
    const acc = body.match(/无腐蚀|无锈蚀|无起泡|无脱落|结合力良好/);
    if (acc) acceptances.push(acc[0]);
  } else if (/热处理|调质|淬火|渗碳|HRC|HBW|HV/i.test(body)) {
    reqType = '热处理与硬度要求';
    target = /局部|轴颈|表面/.test(body) ? '指定热处理区域' : '整件基体';
    processStage = /热处理后|淬火后/.test(body) ? '热处理后精加工/检验' : '热处理前后尺寸阶段未明示（待确认）';
    const hd = body.match(/(?:HRC|HBW|HV)\s*\d+(?:\.\d+)?(?:\s*[~～\-−]\s*\d+(?:\.\d+)?)?/i);
    if (hd) { params.push(`硬度 ${hd[0]}`); units.add(hd[0].match(/HRC|HBW|HV/i)[0].toUpperCase()); }
    const depth = body.match(/(?:硬化层|渗碳层)[^0-9]{0,6}\d+(?:\.\d+)?(?:\s*[~～\-−]\s*\d+(?:\.\d+)?)?\s*mm/i);
    if (depth) { params.push(depth[0]); units.add('mm'); }
    acceptances.push('硬度与金相组织符合规定区间');
  } else if (/气密|密封|保压|漏气|耐压|抽样|检验|试验/i.test(body)) {
    reqType = '密封 / 性能检验要求';
    target = '内腔/密封承压结构';
    const press = body.match(/\d+(?:\.\d+)?\s*(?:MPa|kPa|bar)/i);
    const dur = body.match(/\d+(?:\.\d+)?\s*(?:s|秒|min|h|小时)/i);
    if (press) { params.push(`压力 ${press[0]}`); units.add(press[0].match(/MPa|kPa|bar/i)[0]); }
    if (dur) { conditions.push(`保压/持续 ${dur[0]}`); units.add(dur[0].match(/s|秒|min|h|小时/i)[0]); }
    if (/浸入水中|水检|压降/.test(body)) conditions.push(body.match(/浸入水中|水检|压降/)[0]);
    const acc = body.match(/不得冒泡|无气泡|无泄漏|不得漏气|压降[^，。；]{0,12}/);
    if (acc) acceptances.push(acc[0]);
  } else if (/IRHD|JIS\s*A|成品硬度|拉伸\s*\d|切断时|永久变形|恒定压缩/i.test(body)) {
    reqType = '弹性体物理与耐老化性能';
    target = '模压橡胶成品';
    processStage = '硫化成型后成品检验';
    const irhd = body.match(/(?:IRHD\s*[A-Z]?法?|JIS\s*A)\s*\d+(?:\.\d+)?\s*[~～\-−]\s*\d+(?:\.\d+)?/i);
    const force = body.match(/\d+(?:\.\d+)?\s*N\s*(?:min|max)?/i);
    const comp = body.match(/压缩率\s*\d+%/);
    const tempDur = body.match(/\d+\s*°?C[^0-9]{0,6}\d+\s*(?:小时|h)/i);
    const setMax = body.match(/永久变形量?\s*\d+(?:\.\d+)?%\s*(?:max|以下)?/i);
    if (irhd) { params.push(`硬度 ${irhd[0]}`); units.add('IRHD/Shore'); }
    if (force) { params.push(`力学载荷 ${force[0]}`); units.add('N'); }
    if (comp) { conditions.push(comp[0]); units.add('%'); }
    if (tempDur) { conditions.push(tempDur[0]); units.add('℃·h'); }
    if (setMax) { acceptances.push(setMax[0]); units.add('%'); }
    const postDia = body.match(/线径[^0-9⌀]*[⌀]?\d+(?:\.\d+)?\s*[~～]\s*\d+(?:\.\d+)?\s*mm/i);
    if (postDia) { acceptances.push(postDia[0]); units.add('mm'); }
  } else if (/壁厚|测量点|关键尺寸|▲/.test(body)) {
    reqType = '关键几何控制与壁厚要求';
    target = /壁厚/.test(body) ? '冲压圆筒部/平面部壁厚' : '图面 ▲ 标记关键特性';
    for (const wm of body.matchAll(/(?:圆筒部|平面部)?壁厚[:：]?\s*\d+(?:\.\d+)?\s*(?:min|max)/gi)) {
      params.push(wm[0]);
      units.add('mm');
    }
    if (/▲/.test(body)) acceptances.push('纳入特殊特性/CPK重点管控');
  } else if (/毛刺|毛口|飞边|锐边|裂纹|变形|歪斜|缺损|磕碰|DEBURR|SHARP\s*EDGES/i.test(body)) {
    reqType = '外观与去毛刺工艺';
    target = '全部棱边与加工表面';
    const edge = body.match(/(?:倒角|锐边|EDGES)\s*[C]?\d+(?:\.\d+)?/i);
    if (edge) { params.push(edge[0]); units.add('mm'); }
    else params.push('去毛刺/倒钝锐边');
    acceptances.push('不得有毛刺、飞边、裂纹、磕碰或变形');
  } else if (/RoHS|REACH|禁用物质|环保/i.test(body)) {
    reqType = '环保与禁用物质合规';
    target = '原材料及表面镀层';
    params.push(stdRefs.join(' / ') || '有害物质限值');
    acceptances.push('符合环保指令（需供应商检测报告佐证）');
  }

  return {
    id: item.id,
    clauseNo,
    reqType,
    target,
    parameters: params.length ? params.join(' · ') : '定性工艺要求（保留原文证据）',
    unit: [...units].join(' / ') || '—',
    condition: conditions.join(' · ') || '图面未明示专项试验条件',
    acceptance: acceptances.join('；') || '按原文描述验收',
    standardRef: [...new Set(stdRefs)].join('、') || '—',
    scope: balloons.length ? `受控特性 【${balloons.join('】【')}】` : '全局适用',
    processStage,
    raw,
    page: item.page,
    box: item.box
  };
}

function unionNormBoxes(boxes, pad = 0.008) {
  const valid = boxes.filter(b => b && b.length === 4);
  if (!valid.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of valid) {
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]);
    x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]);
  }
  const l = Math.max(0, x0 - pad), t = Math.max(0, y0 - pad);
  return [l, t, Math.min(1, x1 + pad) - l, Math.min(1, y1 + pad) - t];
}

// Compute Spatial Zone Coverage, CoverageAssertion Matrix, 6-Relation Graph, View/Vector Telemetry & 8-Dimension Readiness
export function computeCompletenessReport(edm, review, preflight = null, contextState = {}) {
  const items = edm.rawDoc?.items || [];
  const { L1_Observation: obs, L2_Specifications: spec, L3_Features: feats } = edm;
  const pfPage = preflight?.pages?.[0] || null;
  const vecStats = pfPage?.vectorStats || null;
  const relConfirm = contextState.relationConfirmations || {};

  // 1) Spatial Functional Zones (for direct translucent overlay on the CAD canvas)
  const basicItems = items.filter(i => i.category === '基本信息' && i.box && i.box[0] > 0.45 && i.box[1] > 0.45);
  const revItems = items.filter(i => i.category === '版本记录' && i.box);
  const noteItems = items.filter(i => i.category === '技术要求' && i.box);
  const varItems = items.filter(i => i.category === '料号变体' && i.box);
  const dimGdtItems = items.filter(i => (i.category === '尺寸与公差' || /^基准/.test(i.label)) && i.box);
  const ont = edm.L6_Ontology || null;

  const zones = [];
  const tbBox = pfPage?.regions?.titleBlock || unionNormBoxes(basicItems.map(i => i.box), 0.014);
  if (tbBox) zones.push({ id: 'titleBlock', label: '标题栏元数据区', status: '完整覆盖', count: basicItems.length, box: tbBox, color: '#2e6b3e' });
  const revBox = pfPage?.regions?.revisionTable || unionNormBoxes(revItems.map(i => i.box), 0.010);
  if (revBox) zones.push({ id: 'revisionTable', label: '修订履历表区', status: '完整覆盖', count: revItems.length, box: revBox, color: '#b57424' });
  const varBox = pfPage?.regions?.variantTable || unionNormBoxes(varItems.map(i => i.box), 0.010);
  if (varBox) zones.push({ id: 'variantTable', label: '一图多料号变体表区', status: '本体变体绑定', count: varItems.length, box: varBox, color: '#5d54a4' });
  const noteBox = unionNormBoxes(noteItems.map(i => i.box), 0.012);
  if (noteBox) zones.push({ id: 'techNotes', label: '技术要求段落区', status: '结构化拆解', count: noteItems.length, box: noteBox, color: '#27707d' });
  const viewBox = unionNormBoxes(dimGdtItems.map(i => i.box), 0.022);
  if (viewBox) zones.push({ id: 'mainViews', label: '主视图与尺寸公差标注区', status: '已提取绑定', count: dimGdtItems.length, box: viewBox, color: '#4f7d32' });

  // 1b) Detected Views & Section Cuts (§3.2 — live preflight OR fallback scan on items)
  let viewsDetected = pfPage?.viewsDetected || [];
  if (!viewsDetected.length) {
    viewsDetected = [];
    for (const it of items) {
      const v = String(it.value || '').trim();
      if (/^(?:[A-Z]-[A-Z]|剖视图\s*[A-Z]-[A-Z]|SECTION\s+[A-Z]-[A-Z]|DETAIL\s+[A-Z]|局部放大\s*[A-Z]?|向视图\s*[A-Z]?)$/i.test(v)) {
        const nearScale = items.find(o => o !== it && /^\d+:\d+$/.test(String(o.value || '').trim()) &&
          o.box && it.box && Math.abs(o.box[0] - it.box[0]) < 0.08 && Math.abs(o.box[1] - it.box[1]) < 0.06);
        viewsDetected.push({
          name: v,
          kind: /DETAIL|局部放大/i.test(v) ? '局部放大视图' : (/向视图/.test(v) ? '向视图' : '剖视图'),
          localScale: nearScale?.value || null,
          itemId: it.id,
          box: it.box
        });
      }
    }
  }

  // 2) Annotation <-> Feature & Datum Relation Graph (for SVG leader lines + interactive confirmation table!)
  const datumByLetter = new Map(spec.datumsDefined.map(d => [d.letter, d]));
  const relations = [];
  const relationRecords = [];
  let datumLinksTotal = 0, datumLinksResolved = 0;

  for (const g of spec.gdts) {
    if (!g.box) continue;
    for (const letter of g.datums) {
      datumLinksTotal++;
      const dObj = datumByLetter.get(letter);
      const isCommon = g.datumEntries?.some(de => de.type === 'common' && de.letters.includes(letter));
      const relKey = `gdt-datum:${g.id}:${letter}`;
      if (dObj?.item?.box) {
        datumLinksResolved++;
        relations.push({
          kind: 'gdt_datum',
          status: 'resolved',
          fromBox: g.box,
          toBox: dObj.item.box,
          page: g.page,
          label: `${g.symbol}${g.value ?? ''} → 基准[${letter}]`
        });
        relationRecords.push({
          relKey,
          relType: '基准符号 → 基准要素',
          sourceText: `${g.symbol} ${g.zoneDiameter ? '⌀' : ''}${g.value ?? ''} | ${g.datums.join('|')}`,
          targetText: isCommon ? `共同基准 [${letter}] (组合基准轴线)` : `基准框 [${letter}]`,
          method: '公差框解析 + 基准标识闭环',
          status: relConfirm[relKey] || 'confirmed',
          ambiguity: '已定位基准符号，其附着实体表面仍可按需复核',
          itemId: g.id,
          targetItemId: dObj.item.id
        });
      } else {
        relationRecords.push({
          relKey,
          relType: '基准符号 → 基准要素',
          sourceText: `${g.symbol} ${g.value ?? ''} | ${letter}`,
          targetText: `缺失基准 [${letter}]`,
          method: '基准引用校验',
          status: 'conflict',
          ambiguity: `图面未找到基准 [${letter}] 定义框`,
          itemId: g.id,
          targetItemId: null
        });
      }
    }
    const tgt = feats.find(f => f.featureId === g.targetFeatureId);
    if (tgt?.dim?.box) {
      const relKey = `gdt-feat:${g.id}:${tgt.featureId}`;
      relations.push({
        kind: 'gdt_feature',
        status: relConfirm[relKey] === 'confirmed' ? 'confirmed' : 'candidate',
        fromBox: g.box,
        toBox: tgt.dim.box,
        page: g.page,
        label: `${g.name} → ${tgt.featureId}`
      });
      relationRecords.push({
        relKey,
        relType: '标注 → 几何要素',
        sourceText: `${g.name} ${g.symbol}${g.value ?? ''}`,
        targetText: `${tgt.featureId} (${tgt.dim.raw})`,
        method: '同页空间邻近候选',
        status: relConfirm[relKey] || 'candidate',
        ambiguity: '启发式邻近绑定，建议确认是否精确指向该圆柱/孔组',
        itemId: g.id,
        targetItemId: tgt.dim.id
      });
    }
  }
  for (const r of spec.roughness) {
    if (r.box && r.targetFeature?.dim?.box) {
      const relKey = `ra-feat:${r.id}:${r.targetFeature.featureId}`;
      const isRoleConfirmed = r.functionalRole && r.functionalRole !== 'UNCONFIRMED';
      relations.push({
        kind: 'roughness_feature',
        status: (isRoleConfirmed || relConfirm[relKey] === 'confirmed') ? 'confirmed' : 'unconfirmed',
        fromBox: r.box,
        toBox: r.targetFeature.dim.box,
        page: r.page,
        label: `${r.raw} → ${r.targetFeature.featureId}`
      });
      relationRecords.push({
        relKey,
        relType: '表面规格 → 适用表面',
        sourceText: r.raw,
        targetText: `${r.targetFeature.featureId} (${r.targetFeature.dim.raw})`,
        method: isRoleConfirmed ? '已确认功能面关联' : '同页邻近启发式',
        status: (isRoleConfirmed || relConfirm[relKey] === 'confirmed') ? 'confirmed' : 'candidate',
        ambiguity: isRoleConfirmed ? `功能角色已确认为 ${r.functionalRole}` : '需确认 Ra 是否作用于该表面及其功能角色',
        itemId: r.id,
        targetItemId: r.targetFeature.dim.id
      });
    }
  }

  // 2b) Six Core Relationships Summary (Schema V0.3 §2.2 — Page 5 Table)
  const confirmedRoleCount = Object.values(contextState.roleOverrides || {}).filter(v => v && v !== 'UNCONFIRMED').length;
  const sixRelations = [
    {
      name: '标注 → 几何要素',
      question: '直径/长度/孔组约束哪个孔或端面？',
      status: feats.length ? 'candidate' : 'missing',
      badge: feats.length ? `已建 ${feats.length} 特征候选` : '未提取',
      detail: `已区分单圆柱、两端点与多目标孔组（${feats.filter(f => f.dim.quantity > 1).length} 处孔组阵列），支持点击确认`
    },
    {
      name: '基准符号 → 基准要素',
      question: '基准 A/B/A-B 指向哪个面或轴线？',
      status: datumLinksTotal === 0 ? 'na' : (datumLinksResolved === datumLinksTotal ? 'confirmed' : 'conflict'),
      badge: datumLinksTotal ? `闭环 ${datumLinksResolved}/${datumLinksTotal}` : '无基准引用',
      detail: spec.datumsDefined.length ? `已定位基准框 [${spec.datumsDefined.map(d => d.letter).join(', ')}]，区分共同基准与顺序基准` : '当前图面未定义基准框'
    },
    {
      name: '表面规格 → 适用表面',
      question: 'Ra 粗糙度或表面处理约束哪个面？',
      status: spec.roughness.length ? (spec.roughness.every(r => r.functionalRole !== 'UNCONFIRMED') ? 'confirmed' : 'candidate') : 'unconfirmed_absent',
      badge: spec.roughness.length ? `${spec.roughness.length} 处粗糙度` : '未检出Ra(待核实)',
      detail: spec.roughness.length ? '已挂接最近几何特征候选；需人工确认具体适用表面与处理前后阶段' : '需核实原图是否为无粗糙度要求或转曲符号未覆盖'
    },
    {
      name: '要素表示 → 视图 → 实体',
      question: '主视/剖视/局部视图是否表达同一要素？',
      status: viewsDetected.length ? 'candidate' : 'partial',
      badge: viewsDetected.length ? `识别 ${viewsDetected.length} 处剖/局视图` : '单视图/未标剖切名',
      detail: viewsDetected.length ? `检测到 ${viewsDetected.map(v => `${v.name}${v.localScale ? ` (${v.localScale})` : ''}`).join('、')}；跨视图同一要素合并需人工确认` : '已建立视图标注包围区，跨视图同一实体对应需后续拓扑/人工确认'
    },
    {
      name: '要素 → 功能角色',
      question: '是否为轴承安装面/密封面/定位面？',
      status: confirmedRoleCount > 0 ? 'confirmed' : (ont?.matingInterfaces?.some(mi => mi.roles?.length) ? 'candidate' : 'external'),
      badge: confirmedRoleCount > 0 ? `已确认 ${confirmedRoleCount} 处` : (ont?.matingInterfaces?.some(mi => mi.roles?.length) ? `本体候选: ${ont.matingInterfaces[0].roles.join('/')}` : '待工程师确认'),
      detail: ont?.matingInterfaces?.some(mi => mi.roles?.length)
        ? `V2 本体通过 playsRole 提示候选角色（${ont.matingInterfaces.flatMap(mi => mi.roles).filter(Boolean).join('、')}），支持工程师一键确认`
        : '单张 2D 图不可自动推定功能角色，可在审核问题卡片中一键指派并实时重判'
    },
    {
      name: '要素 → 配合对象',
      question: '与哪张图纸的哪个特征配合、适用何版本？',
      status: contextState.mateLoaded ? 'confirmed' : (ont?.matingInterfaces?.length ? 'candidate' : 'external'),
      badge: contextState.mateLoaded ? '已载入配合件' : (ont?.matingInterfaces?.length ? `本体锁定 ${ont.matingInterfaces.length} 处对偶件` : '需配合件PDF/BOM'),
      detail: contextState.mateLoaded
        ? '已挂载配合件图纸，可在「跨图配合」执行微米级间隙校核'
        : (ont?.matingInterfaces?.length
          ? `V2 本体通过 matesWith 定位对偶特征：${ont.matingInterfaces.map(mi => `${mi.partnerOwnerPart}·${mi.partnerEntity?.label || ''}`).join('；')}（待补实图闭环公差）`
          : '单图固有缺失，可在「跨图配合 / 版本对比」上传配合件 PDF 补齐')
    }
  ];

  // 3) Structured Technical Requirements (8-element breakdown)
  const structuredNotes = spec.techNotes.map(parseTechRequirement);

  // 4) Dimension Breakdown
  const dimBreakdown = {
    asymmetric: spec.dimensions.filter(d => d.tolType === 'asymmetric').length,
    symmetric: spec.dimensions.filter(d => d.tolType === 'symmetric').length,
    isoZone: spec.dimensions.filter(d => d.tolType === 'iso_zone').length,
    unilateral: spec.dimensions.filter(d => d.tolType === 'limit_min' || d.tolType === 'limit_max').length,
    theoretical: spec.dimensions.filter(d => d.tolType === 'theoretical').length,
    reference: spec.dimensions.filter(d => d.tolType === 'reference').length,
    untoleranced: spec.dimensions.filter(d => d.tolType === 'none').length,
    holeWithDepth: spec.dimensions.filter(d => d.holeSubType || d.depthMm != null).length
  };
  const rawDimItemsCount = items.filter(i => i.category === '尺寸与公差' && !/[⊥▱∥≡○◎⌖↗⇗]/.test(i.value) && !/^(?:Ra|Rz|Ry|Rq|▽)/i.test(i.value)).length;
  const dimParseRate = rawDimItemsCount > 0 ? Math.min(100, Math.round((spec.dimensions.length / rawDimItemsCount) * 100)) : 100;

  // 4b) CoverageAssertion Matrix (Schema V0.3 §2.3 & §3.7 — Never equate "未检出" with "原图未标注"!)
  const m = spec.metadata;
  const coreHit = [m.partName, m.drawingNo || m.partCode, m.material, m.scale || m.sheetPage || items.some(i => /页次/.test(i.label)), m.revision].filter(Boolean).length;
  const isVector = obs.primaryMode.includes('矢量');
  const ocrCnt = obs.ocrItems || 0;
  const uncoveredStrokes = vecStats?.strokesUncovered ?? null;

  const coverageAssertions = [
    {
      zone: '标题栏元数据区',
      method: isVector ? '并查集表格拓扑 + 键值识别' : '全图切片 OCR',
      readability: isVector ? '高清晰矢量文字层' : '栅格图像',
      assertion: coreHit === 5 ? 'COMPLETE' : 'PARTIAL',
      assertionLabel: coreHit === 5 ? '完整检查 (COMPLETE)' : '部分检查 (PARTIAL)',
      evidence: `核心五项 ${coreHit}/5 · 审签/日期/页次(${m.sheetPage || '1/1'}) · ${basicItems.length} 项带坐标`
    },
    {
      zone: '修订履历表区',
      method: isVector ? '表头定位 + 按行拓扑归拢' : 'OCR 文本提取',
      readability: isVector ? '高清晰矢量表格' : '栅格图像',
      assertion: m.revisions.length ? 'COMPLETE' : 'UNCONFIRMED_ABSENT',
      assertionLabel: m.revisions.length ? '完整检查 (COMPLETE)' : '未检出多行表 (待确认)',
      evidence: m.revisions.length ? `已按行提取 ${m.revisions.length} 条修订记录（最新 Rev ${m.revisions[m.revisions.length - 1].rev || m.revision}）` : '图面未检出独立修订履历网格（首版单图常见）'
    },
    {
      zone: '主视图尺寸与公差区',
      method: isVector ? '局部阅读坐标系 + 上下偏差归拢' : 'OCR 提取',
      readability: isVector ? (ocrCnt > 0 ? '矢量+局部转曲混合' : '高清晰原生矢量') : '栅格待复核',
      assertion: dimParseRate >= 90 ? 'COMPLETE' : 'PARTIAL',
      assertionLabel: dimParseRate >= 90 ? '完整检查 (COMPLETE)' : '部分检查 (PARTIAL)',
      evidence: `结构化 ${spec.dimensions.length} 项 (${dimParseRate}%) · 单位来源与单边极限已分型${uncoveredStrokes != null ? ` · 未覆盖微笔划 ${uncoveredStrokes}` : ''}`
    },
    {
      zone: '形位公差与基准区',
      method: '矢量矩形框拓扑 + 9类符号几何解码',
      readability: isVector ? '矢量图元几何可读' : '栅格符号受限',
      assertion: spec.gdts.length ? (datumLinksResolved === datumLinksTotal ? 'COMPLETE' : 'NEEDS_REVIEW') : 'UNCONFIRMED_ABSENT',
      assertionLabel: spec.gdts.length ? (datumLinksResolved === datumLinksTotal ? '完整检查 (COMPLETE)' : '存在冲突待复核') : '未检出 (待确认无GD&T)',
      evidence: spec.gdts.length ? `解码 ${spec.gdts.length} 处公差框 · 基准闭环 ${datumLinksResolved}/${datumLinksTotal}` : '未检测到多格公差框；若原图含栅格/非标符号建议人工目视确认'
    },
    {
      zone: '表面粗糙度符号区',
      method: '文字流 Ra/Rz 匹配 + 邻近特征绑定',
      readability: isVector ? '文字可读（纯转曲▽符号需核实）' : '栅格符号受限',
      assertion: spec.roughness.length ? 'PARTIAL' : 'UNCONFIRMED_ABSENT',
      assertionLabel: spec.roughness.length ? '已提取·关系待确认' : '未检出·不可直判缺失',
      evidence: spec.roughness.length ? `提取 ${spec.roughness.length} 处粗糙度，需人工确认功能面角色与适用范围` : '遵循“未识别到 ≠ 原图未标注”：纯图形转曲▽符号建议人工抽核'
    },
    {
      zone: '技术要求段落区',
      method: isVector ? '文字流/未覆盖笔划连通域整块OCR + 8要素拆解' : '段落 OCR',
      readability: ocrCnt > 0 ? `含 ${ocrCnt} 项转曲笔划 OCR 恢复` : '矢量文本直接可读',
      assertion: structuredNotes.length ? (ocrCnt > 0 ? 'PARTIAL' : 'COMPLETE') : 'UNCONFIRMED_ABSENT',
      assertionLabel: structuredNotes.length ? (ocrCnt > 0 ? 'OCR恢复·建议复核' : '完整检查 (COMPLETE)') : '未检出段落',
      evidence: structuredNotes.length ? `结构化拆解 ${structuredNotes.length} 条条款（对象/参数/单位/条件/验收准则/标准/阶段）` : '图面未提取到《技术要求》段落块'
    }
  ];

  // 5) 6-Zone Drawing Extraction Completeness Checklist (what IS on the PDF!)
  const zoneChecks = [
    { name: '标题栏元数据', pct: Math.round((coreHit / 5) * 100), detail: `核心字段 ${coreHit}/5 完整提取（图号/名称/材料/比例/版本 · 页次 ${m.sheetPage || '1/1'}）`, state: coreHit === 5 ? 'full' : 'partial' },
    { name: '尺寸与公差语法', pct: dimParseRate, detail: `结构化解析 ${spec.dimensions.length} 项（双行 ${dimBreakdown.asymmetric} · 对称 ${dimBreakdown.symmetric} · ISO代号 ${dimBreakdown.isoZone} · 单边极限 ${dimBreakdown.unilateral} · 理论/参考 ${dimBreakdown.theoretical + dimBreakdown.reference}）`, state: dimParseRate >= 90 ? 'full' : 'partial' },
    { name: '形位公差与基准链', pct: datumLinksTotal > 0 ? Math.round((datumLinksResolved / datumLinksTotal) * 100) : 100, detail: spec.gdts.length ? `解码 ${spec.gdts.length} 处公差框 · 定义基准 [${spec.datumsDefined.map(d => d.letter).join(',') || '无'}] · 基准引用闭环 ${datumLinksResolved}/${datumLinksTotal}` : '当前图面未检出形位公差框', state: datumLinksResolved === datumLinksTotal ? 'full' : 'warn' },
    { name: '技术要求 8 要素拆解', pct: structuredNotes.length ? 100 : 0, detail: structuredNotes.length ? `已拆解 ${structuredNotes.length} 条条款（覆盖 ${[...new Set(structuredNotes.map(n => n.reqType))].slice(0, 3).join('、')}）` : '图面未提取到技术要求段落', state: structuredNotes.length ? 'full' : 'partial' },
    { name: '版本履历与视图标识', pct: m.revisions.length ? 100 : (m.revision ? 80 : 0), detail: `${m.revisions.length ? `修订记录 ${m.revisions.length} 行` : `单版本 ${m.revision || '未标'}`} · 视图/剖视标识 ${viewsDetected.length} 处${viewsDetected.length ? `（${viewsDetected.map(v => v.name).join('、')}）` : ''}`, state: m.revisions.length ? 'full' : 'partial' },
    { name: '标注 ↔ 要素候选关联', pct: feats.length ? Math.min(100, Math.round(((spec.gdts.filter(g => g.targetFeatureId).length + spec.roughness.filter(r => r.targetFeature).length + feats.length) / (spec.gdts.length + spec.roughness.length + feats.length)) * 100)) : 0, detail: `已构建 ${feats.length} 个 V0.3 工程事实对象与 ${relations.length} 条图面关联连线`, state: 'candidate' }
  ];
  const overallExtractionPct = Math.round(zoneChecks.slice(0, 5).reduce((s, z) => s + z.pct, 0) / 5);

  // 6) 8-Dimension Information Readiness Breakdown (Schema V0.3 Chapter 2.1)
  const hasRoughnessUnconfirmed = spec.roughness.some(r => r.functionalRole === 'UNCONFIRMED');
  const eightDims = [
    { name: '信息完整性', candRules: 7, extracted: coreHit === 5 ? 90 : Math.round(coreHit * 18), confirm: 10, external: 0, note: `图栏 ${coreHit}/5 + 页次(${m.sheetPage || '1/1'}) + 修订表 ${m.revisions.length} 行已提取` },
    { name: '制图规范性', candRules: 49, extracted: 68, confirm: 22, external: 10, note: `已采集粗/细/虚线图元、投影声明、理论框与 ${viewsDetected.length} 处视图标识；引线落点与字体规范待复核` },
    { name: '尺寸与公差', candRules: 64, extracted: dimParseRate >= 90 ? 80 : 60, confirm: 15, external: 5, note: `尺寸极限、单边边界、单位来源、ISO查表与9类GD&T已解析；${hasRoughnessUnconfirmed ? '表面功能角色待确认' : '局部关系可逐项确认'}` },
    { name: '材料与工艺', candRules: 2, extracted: (m.material && structuredNotes.length) ? 65 : 35, confirm: 15, external: 20, note: '材料牌号与技术要求 8 要素已拆解；交付状态及处理前后尺寸阶段需外部工艺文件' },
    { name: '可制造与可检验', candRules: 5, extracted: 50, confirm: 20, external: 30, note: '孔径/孔深、气泡连号与超严公差已提取；机台实际 Cpk 与检具 MSA 需质量工艺资料' },
    { name: '设计合理性', candRules: 1, extracted: 35, confirm: 30, external: 35, note: '单图尺寸与粗糙度已就绪；功能面意图、载荷工况与三维尺寸链需设计输入' },
    { name: '跨图与跨文档', candRules: 7, extracted: contextState.mateLoaded || contextState.diffLoaded ? 55 : 30, confirm: 20, external: contextState.mateLoaded || contextState.diffLoaded ? 25 : 50, note: '支持上传配合件算微米级间隙与跨版本 Semantic Diff；装配 BOM 与标准件目录需外部导入' },
    { name: '质量风险与闭环', candRules: 10, extracted: 25, confirm: 15, external: 60, note: '已生成可定位问题清单与偏离放行台账；DFMEA / 控制计划 / 8D 失效库需质量文档接入' }
  ];

  // 7) Full 10-Category External Context Pack Checklist (Schema V0.3 Chapter 04 — Page 10 + V2 Ontology Integration)
  const hasOntBom = !!(ont?.bomPlacements?.length);
  const hasOntStd = !!(ont?.linkedClauses?.length || ont?.drbSpecs?.length);
  const hasOntCases = !!(ont?.directCases?.length || ont?.familyCases?.length);
  const externalNeeds = [
    { item: '功能面与设计意图', minInfo: '轴承安装面/密封面/定位面角色、基准选择目的、目标间隙', supports: '功能面规格、基准合理性、尺寸链', owner: '设计工程师', ready: confirmedRoleCount > 0 },
    { item: '配合件图纸与装配 BOM', minInfo: hasOntBom ? `V2本体已定位 ${ont.bomPlacements[0].occurrence.label} 及对偶件线索；待补对偶件实图 PDF` : '配合件图号/版本、装配位置、配合双方特征、标准件/外购件身份', supports: '跨图配合间隙、跨图一致性', owner: '设计 / PLM', ready: !!contextState.mateLoaded },
    { item: '历史版本与变更单 (ECN/ECR)', minInfo: '历史对照版 PDF、影响特征清单、变更授权与整改闭环记录', supports: '跨版本 Semantic Diff 与回归复审', owner: '研发 / PLM', ready: !!contextState.diffLoaded },
    { item: '项目评审 Checklist', minInfo: '适用零件族、正式检查项、严重度分级、必需证据与人工职责', supports: '确定八维评审范围与验收口径', owner: '研发 / 质量', ready: false },
    { item: '项目标准配置及企业规范', minInfo: hasOntStd ? `V2 本体图谱已挂载 QMS-MI164-01 (DRB) 与 ${ont.linkedClauses.length} 条国标/企标条款` : '国标/企标有效版本、冲突优先顺序、项目合格限值依据', supports: '基于本体图模式执行企标与国标规则', owner: '标准化 / 知识图谱', ready: hasOntStd },
    { item: '轴承及其他标准件目录', minInfo: '确切型号、外圈/内圈公差、推荐配合、轴肩圆角与安装要求', supports: '轴承配合、轴肩圆角与装配校核', owner: '设计 / 采购 / 供应商', ready: false },
    { item: '设计工况与性能要求', minInfo: '载荷、转速、温升、寿命、介质环境、润滑与允许变形/噪声', supports: '热变形间隙补偿与运行状态校核', owner: '产品设计 / 试验', ready: false },
    { item: '工艺路线与制造能力', minInfo: '实际加工工序、设备/刀具能力、材料交付状态、Cpk 数据', supports: '深孔径深比、薄壁、超严公差经济性', owner: '工艺 / 制造 / 供应商', ready: false },
    { item: '材料及表面处理规范', minInfo: ont?.identity?.materialMatch ? `本体已对齐受控材料节点 ${ont.identity.materialMatch.entity.label}；交付态与均质拆分报告待补` : '牌号执行标准、交付态、热处理/镀层工艺与处理前后尺寸约定', supports: '材料适用性与处理前后尺寸阶段消歧', owner: '材料 / 工艺 / 供应商', ready: !!ont?.identity?.materialMatch },
    { item: '质量风险与验证记录', minInfo: hasOntCases ? `V2 本体已关联 ${ont.directCases.length} 条直接失效案 + ${ont.familyCases.length} 条同系列风险雷达；实物 PPAP 记录待补` : 'DFMEA/PFMEA、特殊特性、控制计划、MSA、8D 及试验批准记录', supports: '历史失效防呆与特殊特性闭环验证', owner: '质量 / 试验 / 计量', ready: hasOntCases }
  ];

  // 8) Six Single-2D-Drawing Guardrail Boundaries (Page 11)
  const judgmentBoundaries = [
    '精密圆柱面 ≠ 自动推定为轴承安装面；邻近 Ra ≠ 必然作用于该表面（须工程师确认）。',
    '两张图纸中直径相近的特征 ≠ 自动互为配合件（须装配 BOM 或人工配对锁定版本）。',
    '公差数值偏小 ≠ 一定不可制造；公差较大 ≠ 必然满足功能（须结合工艺能力与工况）。',
    '图纸写明材料/热处理/防腐条款 ≠ 实物已达成合规（须检验与试验记录闭环）。',
    '图纸写明 RoHS/REACH 或气密要求 ≠ 已有第三方符合性证据。',
    '常温名义机械间隙为正 ≠ 运行温升/载荷变形下无干涉或电磁性能达标。'
  ];

  // 9) Rule Execution Maturity Funnel (Page 4 §1.1 & Page 12 §5.3)
  const executedCount = review?.results?.length || 0;
  const maturitySummary = {
    kb2DCandidates: 135,
    workbenchImplemented: 25,
    currentExecuted: executedCount,
    needsHumanConfirm: (review?.counts?.UNKNOWN || 0) + relationRecords.filter(r => r.status === 'candidate').length
  };

  return {
    overallExtractionPct,
    zones,
    viewsDetected,
    relations,
    relationRecords,
    sixRelations,
    structuredNotes,
    dimBreakdown,
    zoneChecks,
    coverageAssertions,
    eightDims,
    externalNeeds,
    judgmentBoundaries,
    maturitySummary,
    vecStats,
    datumLinksTotal,
    datumLinksResolved
  };
}

// 7. Export Human-Readable Markdown Audit Report for Current Drawing (with V2 Ontology Multi-Hop Intelligence)
export function exportReviewMarkdown(edm, review, completeness = null) {
  const m = edm.L2_Specifications.metadata;
  const c = review.counts;
  const ont = edm.L6_Ontology || null;
  const gateText = {
    REJECT_NEEDS_FIX: '🔴 存在阻断性问题（FAIL），建议整改后再签审',
    PENDING_ENGINEER_REVIEW: '🟠 存在风险提示或待确认项，需工程师复核确认',
    READY_FOR_SIGN_OFF: '🟢 常规自动化规则全部通过'
  }[review.overallGate] || review.overallGate;

  const lines = [
    `# CAD 工程图纸智能审核与本体增强解析报告`,
    ``,
    `- **图纸文件**：${m.docName || '未命名图纸'}`,
    `- **零件信息**：${m.partName || '未标'} ｜ 图号：${m.drawingNo || m.partCode || '未标'} ｜ 材料：${m.material || '未标'} ｜ 2D版本：${m.revision || '未标'}${m.rev3D ? ` ｜ 3D版本：${m.rev3D}` : ''} ｜ 页次：${m.sheetPage || '1/1'}`,
    `- **解析预检**：${edm.L1_Observation.primaryMode} ｜ 图幅：${m.sheetSize || '未知'} ｜ 提取条目：${edm.L1_Observation.totalItems} 项 ｜ 零件类型：${edm.L5_Context.partFamilyLabel}`,
    `- **尺寸解析率**：${review.dimensionCoveragePct == null ? '无可统计尺寸' : review.dimensionCoveragePct + '%'}`,
    `- **综合门禁结论**：${gateText}`,
    `- **本图动态适用标准体系**：${review.standardProfile?.draftingSystem || 'GB/T'} ｜ 零件域：${edm.L5_Context.partFamilyLabel} ｜ 动态挂载依据 ${(review.standardProfile?.applicableStandards || []).length} 项`,
    `- **审核统计**：阻断 **${review.blockingFailCount}** 项 ｜ 未发布规则提示 **${review.advisoryFailCount}** 项 ｜ 风险提示 (WARNING) **${c.WARNING}** 项 ｜ 待人工确认 (UNKNOWN) **${c.UNKNOWN}** 项 ｜ 通过 (PASS) **${c.PASS}** 项${review.manualDecisionCount ? `（含人工判定 ${review.manualDecisionCount} 项）` : ''} ｜ 规则执行覆盖率 **${review.autoCoveragePct}%**（执行 ${review.results.length} 条）`,
    ``
  ];

  if (review.standardProfile?.applicableStandards?.length) {
    lines.push(`## 本图动态匹配的标准依据档案`, ``);
    lines.push(`| 标准/规范编号 | 标准名称 | 适用审查域 | 图面触发依据 |`);
    lines.push(`| :--- | :--- | :--- | :--- |`);
    for (const s of review.standardProfile.applicableStandards) {
      lines.push(`| \`${s.code}\` | ${s.title} | ${s.scope} | ${s.triggerSource}（${s.reason}） |`);
    }
    lines.push(``);
  }

  if (ont) {
    const id = ont.identity || {};
    lines.push(`## 本体图谱多跳语义增强解析 (V2 Engineering Ontology)`, ``);
    lines.push(`- **本体类与实体对齐**：本体类 \`${id.ontologyClass?.label_zh || '零件'} (${id.ontologyClass?.id || 'Part'})\` ｜ 主零件节点：\`${id.masterPart ? `${id.masterPart.label} (${id.masterPart.id})` : '动态新建节点'}\` ｜ 对齐置信度：\`${id.matchConfidence}\``);
    if (id.familyEntity) {
      lines.push(`- **产品系列与总成装配链**：归属 \`${id.familyEntity.label}\`（状态：\`${id.familyStatus}\` · ${id.familyReason}）${ont.bomPlacements?.length ? ` ｜ 总成 BOM 槽位：${ont.bomPlacements.map(b => `\`${b.occurrence.id}\` ${b.occurrence.label}`).join('、')}` : ''}`);
    }
    if (id.materialMatch) {
      lines.push(`- **受控材料牌号映射**：图栏 \`${m.material}\` → 本体受控牌号 \`${id.materialMatch.entity.label} (${id.materialMatch.entity.id})\`（${id.materialMatch.matchMethod}）`);
    }
    lines.push(`- **动态实例化 V2 本体子图**：从当前图纸自动抽取 **${ont.subgraph.nodeCount}** 个本体实体、**${ont.subgraph.edgeCount}** 条类型化关系三元组`, ``);

    if (ont.variants?.length) {
      lines.push(`### 一图多料号变体与视图参数化公差展开 (\`hasVariant\`)`, ``);
      lines.push(`| 料号变体 (CODE) | 供应商代码 | 式样 / 规格 | 历史切换溯源 | 参数化尺寸与极限展开 |`);
      lines.push(`| :--- | :--- | :--- | :--- | :--- |`);
      for (const v of ont.variants) {
        const dimStr = v.resolvedDims.map(d => `${d.param}=${d.rawVal} (${d.tolDesc})`).join('；') || '继承主视图公共尺寸';
        lines.push(`| \`${v.code}\` | ${v.supplierCode || '—'} | ${v.style || '标准'} | ${v.legacyCode ? `Rev ${v.legacyRev}: \`${v.legacyCode}→${v.code}\`` : '现行料号'} | ${dimStr} |`);
      }
      lines.push(``);
    }

    if (ont.oRingAnalysis) {
      const oa = ont.oRingAnalysis;
      lines.push(`### O形圈预拉伸率与配合窗口参数化核算 (DRB §5.7.4)`, ``);
      lines.push(`- **截面线径**：\`${oa.wireRaw}\` ｜ **自由内径/跨距**：\`${oa.innerRaw}\`${!oa.innerHasDiaSymbol ? '（原图未印 ⌀ 符号，建议核实口径）' : ''}`);
      lines.push(`- **企标分档与允许预拉伸率**：${oa.tierLabel} → 允许预拉伸率 **0% ~ ${oa.allowedStretchPct?.[1] ?? '—'}%**`);
      if (oa.recommendedJournalWindowMm) {
        lines.push(`- **反推配合轴颈外径允许窗口**：**[${oa.recommendedJournalWindowMm[0]} ~ ${oa.recommendedJournalWindowMm[1]}] mm**`);
      }
      if (oa.matingEstimate) {
        lines.push(`- **跨图对偶件预拉伸验算**：${oa.matingEstimate.summary}`);
      }
      lines.push(``);
    }

    if (ont.matingInterfaces?.length) {
      lines.push(`### 跨图装配配合关系定位 (\`matesWith\` / \`playsRole\`)`, ``);
      for (const mi of ont.matingInterfaces) {
        lines.push(`- **本图特征 \`${mi.localFeature.label}\`**（功能角色：${mi.roles.join('、') || '配合特征'}） ↔ **对偶件 \`${mi.partnerOwnerPart} · ${mi.partnerEntity?.label || ''}\`** [${mi.validationStatus}]：${mi.note}`);
      }
      lines.push(``);
    }

    if (ont.directCases?.length || ont.materialTaboos?.length) {
      lines.push(`### 历史失效经验库关联预警与 ECN 闭环 (\`affectsPart\` / \`prohibitsMaterial\`)`, ``);
      for (const tb of ont.materialTaboos) {
        lines.push(`- **材料禁忌护栏 (\`${tb.ruleId}\`)**：\`${tb.partLabel}\` 严禁使用 \`${tb.prohibitedGrade.label}\` — ${tb.note}`);
      }
      for (const dc of ont.directCases) {
        const ecnTxt = dc.ecns.map(e => `${e.code}(${e.state})`).join('、') || '无';
        lines.push(`- **[${dc.id}] ${dc.label}**（${dc.relationReason}）：失效模式 \`${dc.failureModes.join(' / ')}\` ｜ 根因：${dc.causes.join('；')} ｜ 对策与教训：${dc.lesson} ｜ 关联 ECN：\`${ecnTxt}\``);
      }
      lines.push(``);
    }

    if (ont.matchedTerms?.length) {
      lines.push(`### 图面命中标准化领域术语 (\`Concept\` · 词表对齐)`, ``);
      for (const t of ont.matchedTerms.slice(0, 8)) {
        lines.push(`- **${t.label}**（映射本体类 \`${t.mappedClassId}\` · 来源：${t.sourceClause}）：${t.definition}`);
      }
      lines.push(``);
    }
  }

  if (completeness) {
    lines.push(`## 信息提取完整度与覆盖证据断言（单图完整度 ${completeness.overallExtractionPct}%）`, ``);
    lines.push(`| 区域 | 解析方法 | 覆盖断言 | 可验证证据 |`);
    lines.push(`| :--- | :--- | :--- | :--- |`);
    for (const ca of completeness.coverageAssertions || []) {
      lines.push(`| ${ca.zone} | ${ca.method} | ${ca.assertionLabel} | ${ca.evidence} |`);
    }
    lines.push(``);
    if (completeness.structuredNotes?.length) {
      lines.push(`### 《技术要求》8 要素结构化拆解`, ``);
      lines.push(`| 条款 | 要求类型 | 对象 | 参数与单位 | 条件与验收准则 | 引用标准 | 工序阶段 |`);
      lines.push(`| :--- | :--- | :--- | :--- | :--- | :--- | :--- |`);
      for (const n of completeness.structuredNotes) {
        lines.push(`| ${n.clauseNo != null ? '#' + n.clauseNo : '条款'} | ${n.reqType} | ${n.target} | ${n.parameters} (${n.unit}) | ${n.condition} / ${n.acceptance} | ${n.standardRef} | ${n.processStage} |`);
      }
      lines.push(``);
    }
  }

  const sections = [
    ['一、阻断问题', review.results.filter(r => r.status === 'FAIL' && !r.advisoryOnly)],
    ['未发布规则提示（供复核，不直接判退）', review.results.filter(r => r.status === 'FAIL' && r.advisoryOnly)],
    ['二、风险提示与工艺预警（WARNING）', review.results.filter(r => r.status === 'WARNING')],
    ['三、信息缺失与待人工确认项（UNKNOWN）', review.results.filter(r => r.status === 'UNKNOWN')],
    ['四、例外放行项（APPROVED_EXCEPTION）', review.results.filter(r => r.status === 'APPROVED_EXCEPTION')],
    ['五、已通过的规范审核项（PASS）', review.results.filter(r => r.status === 'PASS')]
  ];

  for (const [heading, list] of sections) {
    if (!list.length) continue;
    lines.push(`## ${heading}（${list.length} 项）`, ``);
    for (const [idx, r] of list.entries()) {
      lines.push(`### ${idx + 1}. [${r.ruleId}] ${r.title}`);
      if (r.advisoryOnly) lines.push(`- 待审依据 ${r.ruleSourceFile} v${r.ruleSourceVersion}（${r.ruleApprovalStatus}）`);
      lines.push(`- **审核维度**：${r.dimension} ｜ **依据规范**：${r.standard.code}（${r.standard.title}）`);
      lines.push(`- **实际设计值**：${r.actualValue}`);
      lines.push(`- **规范/规则要求**：${r.requiredValue}`);
      if (r.status !== 'PASS') {
        lines.push(`- **潜在工程风险**：${r.risk}`);
        lines.push(`- **整改建议**：${r.suggestion}`);
      }
      lines.push(``);
    }
  }
  return lines.join('\n');
}
