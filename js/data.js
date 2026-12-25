window.TAIPU_DATA = {
  realms: {
    stone: {
      name: "奇石馆"
    },
    jade: {
      name: "翡翠馆"
    }
  },

  series: [
    { id: "stone-peaks", realm: "stone", name: "万峰入砚", price: 326000, members: ["stone-lingbi-01", "stone-xuanpeak-04"], summary: "一峰直立，一峰横陈。两方灵璧石，将山势收进书房。" },
    { id: "stone-time", realm: "stone", name: "风蚀水痕", price: 244000, members: ["stone-taihu-02", "stone-gobi-03"], summary: "太湖水磨出孔洞，戈壁风刻下纹路。两件案石，记录两种地貌。" },
    { id: "jade-circle", realm: "jade", name: "一碧成环", price: 718800, members: ["jade-bangle-01", "jade-qingshui-04"], summary: "手镯与平安扣同取圆形。浓绿映着浅青，一件绕腕，一件贴身。" },
    { id: "jade-landscape", realm: "jade", name: "松间照翠", price: 456000, members: ["jade-plaque-03", "jade-cabochon-02"], summary: "山水牌上松影层叠，蛋面凝着一抹新绿。两件挂坠，可随衣襟交替佩戴。" }
  ],

  raw: [
    { id: "raw-stone-ink", realm: "stone", name: "墨岭", category: "灵璧原石", origin: "安徽灵璧", weight: "8.6 千克", dimensions: "36 × 18 × 27 厘米", summary: "白色石脉斜穿墨色山形，表面保留天然孔隙与风化纹理。" },
    { id: "raw-stone-amber", realm: "stone", name: "赤霞", category: "玛瑙原石", origin: "内蒙古阿拉善", weight: "2.3 千克", dimensions: "19 × 12 × 13 厘米", summary: "深褐外皮下露出琥珀色带，天然断口处可见层叠的细纹。" },
    { id: "raw-jade-moss", realm: "jade", name: "苔青", category: "黄沙皮翡翠原石", origin: "缅甸帕敢", weight: "3.8 千克", dimensions: "18 × 12 × 14 厘米", summary: "黄褐色皮壳间露出浓绿，保留原生石纹和天然裂隙，未经切磨。" },
    { id: "raw-jade-ice", realm: "jade", name: "雾凇", category: "晴水翡翠原石", origin: "缅甸莫西沙", weight: "1.9 千克", dimensions: "15 × 10 × 11 厘米", summary: "浅青色天然断面里有一道深色脉络，底部留有少量原皮，未经切磨。" }
  ],

  sales: {
    "stone-time": { nickname: "山间客", contact: "13000000026", date: "2026-10-07" },
    "stone-taihu-02": { nickname: "山间客", contact: "13000000026", date: "2026-10-07" },
    "jade-landscape": { nickname: "青禾", contact: "13000000039", date: "2026-10-18" },
    "jade-plaque-03": { nickname: "青禾", contact: "13000000039", date: "2026-10-18" }
  },

  products: [
    {
      id: "stone-lingbi-01",
      realm: "stone",
      category: "灵璧石",
      name: "太古磐韵 · 灵璧立峰",
      price: 268000,
      stock: 1,
      featured: true,
      origin: "安徽灵璧磬云山",
      grade: "磐石黑玉质 · 带天然雪花脉",
      dimensions: "42 × 21 × 17 厘米",
      weight: "11.4 千克",
      mounting: "小叶紫檀随形精雕素座",
      certNo: "TP-ST-202601",
      image: "assets/images/stone-lingbi.jpg",
      scene: "assets/images/stone-landscape.webp",
      summary: "峰腰横过一线白脉，轻叩石身，声如清磬。"
    },
    {
      id: "stone-taihu-02",
      realm: "stone",
      category: "太湖石",
      name: "烟岚漏月 · 古太湖石",
      price: 156000,
      stock: 1,
      featured: true,
      origin: "江苏太湖洞庭西山",
      grade: "老水沉石 · 青灰带黑漆皮壳",
      dimensions: "36 × 24 × 19 厘米",
      weight: "8.9 千克",
      mounting: "传统大漆黑檀高足几架",
      certNo: "TP-ST-202602",
      image: "assets/images/stone-taihu.jpg",
      scene: "assets/images/stone-taihu-scene.webp",
      summary: "水蚀成孔，透过石腹可见数重洞影。"
    },
    {
      id: "stone-gobi-03",
      realm: "stone",
      category: "戈壁玛瑙",
      name: "大漠玄流 · 戈壁风凌玛瑙",
      price: 88000,
      stock: 1,
      featured: false,
      origin: "内蒙古阿拉善左旗",
      grade: "老皮黑玛瑙 · 局部透蜜光",
      dimensions: "24 × 18 × 13 厘米",
      weight: "4.2 千克",
      mounting: "黑金石镶古铜底座",
      certNo: "TP-ST-202603",
      image: "assets/images/stone-gobi.jpg",
      scene: "assets/images/stone-agate-scene.webp",
      summary: "深褐石皮起伏如沙丘，迎光处透着琥珀色。"
    },
    {
      id: "stone-xuanpeak-04",
      realm: "stone",
      category: "灵璧石",
      name: "玄岳云岫 · 灵璧横峰案石",
      price: 58000,
      stock: 2,
      featured: false,
      origin: "安徽灵璧渔沟古矿脉",
      grade: "磐石玄黑质 · 天然多孔云岫",
      dimensions: "34 × 19 × 22 厘米",
      weight: "7.8 千克",
      mounting: "小叶紫檀云足束腰底座",
      certNo: "TP-ST-202604",
      image: "assets/images/stone-xuanpeak.jpg",
      scene: "assets/images/hero-stone.jpg",
      summary: "横峰舒展，天然石孔错落，很适合案头清赏。"
    },
    {
      id: "jade-bangle-01",
      realm: "jade",
      category: "手镯",
      name: "春山凝翠 · 高冰帝王绿正装手镯",
      price: 680000,
      stock: 1,
      featured: true,
      origin: "缅甸帕敢老坑场口",
      grade: "天然翡翠 · 高冰满绿起荧光",
      dimensions: "内径 56.5 毫米 · 条宽 13.2 毫米",
      weight: "58.6 克",
      mounting: "附高定小牛皮丝绒典藏匣",
      certNo: "NGTC-JD-8801",
      image: "assets/images/jade-bangle-white.webp",
      summary: "圆条饱满，翠色沿镯身流转，迎光可见莹润光泽。"
    },
    {
      id: "jade-cabochon-02",
      realm: "jade",
      category: "蛋面/吊坠",
      name: "点翠星辰 · 玻璃种阳绿大蛋面吊坠",
      price: 328000,
      stock: 1,
      featured: true,
      origin: "缅甸木那老场口",
      grade: "天然翡翠 · 玻璃种浓阳绿",
      dimensions: "裸石 18.4 × 14.2 × 8.1 毫米",
      weight: "9.8 克（含18开金及配钻）",
      mounting: "18开香槟金 · 南非足反钻豪镶（可拆卸）",
      certNo: "NGTC-JD-8802",
      image: "assets/images/jade-cabochon-white.webp",
      summary: "饱满的蛋面透出阳绿，细钻围镶，可作吊坠或胸针。"
    },
    {
      id: "jade-plaque-03",
      realm: "jade",
      category: "山水/无事牌",
      name: "松岚叠翠 · 冰种春带彩山水无事牌",
      price: 128000,
      stock: 1,
      featured: false,
      origin: "缅甸会卡老场口",
      grade: "天然翡翠 · 冰种紫罗兰飘翠",
      dimensions: "54 × 32 × 9.5 毫米",
      weight: "42.3 克",
      mounting: "苏州名家精雕 · 桑蚕丝绳配18开金珠",
      certNo: "NGTC-JD-8803",
      image: "assets/images/jade-plaque-white.webp",
      summary: "紫罗兰底色间透出一抹翠绿，浅浮雕顺着色带刻出远山。"
    },
    {
      id: "jade-qingshui-04",
      realm: "jade",
      category: "平安扣/吊坠",
      name: "晴空一碧 · 老坑冰种晴水平安扣",
      price: 38800,
      stock: 3,
      featured: false,
      origin: "缅甸莫西沙老坑",
      grade: "天然翡翠 · 高冰晴水底",
      dimensions: "直径 31.8 毫米 · 厚 7.6 毫米",
      weight: "16.4 克",
      mounting: "18开玫瑰香槟金扣头（配礼赠金链）",
      certNo: "NGTC-JD-8804",
      image: "assets/images/jade-qingshui-white.webp",
      summary: "淡蓝绿的晴水底，圆润素净，配玫瑰金扣头。"
    }
  ]
};
