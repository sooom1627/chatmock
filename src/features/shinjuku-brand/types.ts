export type ShinjukuBrandLocation = {
  brandId: string;
  brandName: string;
  brandNameEn: string;
  brandNameKana: string;
  category: string;
  floor: string;
  okaiba: string;
  ecGroupName: string;
  tel?: string;
  /** CSV `floor` に対応する公式フロアガイド URL（館・階ごと） */
  floorGuideUrl: string;
  /** フロア表示名（本館1階・メンズ館3階など） */
  floorGuideTitle: string;
};
