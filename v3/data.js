/* Shared by the browser and the deterministic balance simulation. */
(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.SalvageData = data;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const data = {
    SECTORS: [
  {
    "id": "freight",
    "name": "失联货运网络",
    "nodes": [
      "核对漂流货签",
      "寻找中转仓座标",
      "接通无人货运环"
    ],
    "events": [
      "freighter",
      "crate",
      "capsule",
      "stardust"
    ],
    "discovery": "旧货运网仍有可用的安全中转仓",
    "collection": "三港联运货签",
    "route": "失落货运航道已登记"
  },
  {
    "id": "science",
    "name": "旧时代科研遗迹",
    "nodes": [
      "回收探针原始数据",
      "复核旧实验站",
      "保存观测阵列档案"
    ],
    "events": [
      "probe",
      "research",
      "record",
      "component"
    ],
    "discovery": "完整观测资料交给两港共同复核",
    "collection": "原始观测底片",
    "route": "静潮观测深域已登记"
  },
  {
    "id": "quiet",
    "name": "静潮后的未登记航路",
    "nodes": [
      "对照偏移信标",
      "验证阴影交接点",
      "标记居民回程窗口"
    ],
    "events": [
      "beacon",
      "signal",
      "debris",
      "shelter"
    ],
    "discovery": "三处短线窗口有独立观察与接班位置",
    "collection": "手绘回程星图",
    "route": "遥远居民信标已登记"
  }
],
    SURVEY_METHODS: [
  {
    "id": "safe",
    "name": "安全接力",
    "time": 1.2,
    "diversion": 0.08,
    "dust": 0.65,
    "samples": 2,
    "cost": 0
  },
  {
    "id": "salvage",
    "name": "回收优先",
    "time": 1,
    "diversion": 0.22,
    "dust": 1.8,
    "samples": 1,
    "cost": 0
  },
  {
    "id": "analysis",
    "name": "深入调查",
    "time": 1.3,
    "diversion": 0.18,
    "dust": 0.4,
    "samples": 6,
    "cost": 2
  }
],
    VOYAGES: [
  {
    "id": "freight",
    "chain": "freight",
    "name": "失落货运航道",
    "stages": [
      "验装旧货柜",
      "残骸分区回收",
      "中转仓接力",
      "归航物流交接"
    ],
    "seconds": [
      600,
      900,
      1200,
      900
    ],
    "dust": 1.3,
    "samples": 0,
    "module": "scanner",
    "detail": "资源回收与物流。透镜支持精准调查，补给储备影响后续航行。"
  },
  {
    "id": "science",
    "chain": "science",
    "name": "静潮观测深域",
    "stages": [
      "布设观测探针",
      "交叉测量静潮",
      "校验深域座标",
      "回传原始资料"
    ],
    "seconds": [
      900,
      1200,
      1500,
      1200
    ],
    "dust": 0.75,
    "samples": 2,
    "module": "nav",
    "detail": "观测与装备。导航仪支持三角调查，调查积累让后续航段更高效。"
  },
  {
    "id": "beacon",
    "chain": "quiet",
    "name": "遥远居民信标",
    "stages": [
      "备齐双港补给",
      "确认远方回执",
      "交接居民档案",
      "带回下一班来信"
    ],
    "seconds": [
      720,
      1080,
      1320,
      960
    ],
    "dust": 0.9,
    "samples": 1,
    "module": "medbay",
    "detail": "补给与交接。医疗舱电源支持居民调查，来信接续三个既有结局。"
  }
],
    VOYAGE_METHODS: [
  {
    "id": "recover",
    "name": "优先回收资源",
    "time": 1,
    "diversion": 0.26,
    "dust": 1.8,
    "samples": 1,
    "cost": 1,
    "costSamples": 0,
    "supplies": -1,
    "insight": 0
  },
  {
    "id": "investigate",
    "name": "优先调查线索",
    "time": 1.25,
    "diversion": 0.2,
    "dust": 0.55,
    "samples": 5,
    "cost": 1.2,
    "costSamples": 2,
    "supplies": 0,
    "insight": 1
  },
  {
    "id": "secure",
    "name": "保障补给与安全",
    "time": 1.1,
    "diversion": 0.09,
    "dust": 0.8,
    "samples": 2,
    "cost": 0.8,
    "costSamples": 0,
    "supplies": 2,
    "insight": 0
  }
],
    VERSION: 32,
    GAME_VERSION: "3.49.1",
    // Shown in settings as this version's update notes. Plain player-facing lines, newest version only.
    RELEASE_NOTES: Object.freeze({
      version: "3.49.1",
      title: "中继环行装调价",
      items: Object.freeze([
        "跃迁行装里，深空中继环的价格改为随数量变化：40 艘以内仍是 12 星核，超过后每多 2 艘加 1 星核。",
        "中继环一次最多带 80 艘。其他三种船的价格不变，仍然整队带走。",
        "以前中继环很多时，带船跃迁反而净赚星核；现在它和设计的一样，是用星核换开局时间。",
        "确认跃迁时如果价格刚好变了，会先给你看新的价格，再由你决定。",
      ]),
    }),
    PRESTIGE_DUST: 30000000,
    // 跃迁行装：结局以后，跃迁时花星核把一种船整队带到下一航次。越贵的船越省时间，也越费星核。
    JUMP_KEEP_CORES: { drone: 3, sail: 5, forge: 8, relay: 12 },
    // 中继环越多，每次跃迁多赚的星核越多，所以价格跟着数量涨：超过 free 艘后每多 per 艘加 1 星核；
    // 最多带 max 艘，再多的收益会追上价格。
    JUMP_KEEP_SCALE: { relay: { free: 40, per: 2, max: 80 } },
    // 每份累计星核带来的全舰队产量：×(1 + √累计星核 × CORE_BOOST)。花掉星核不影响累计。
    CORE_BOOST: 0.4,
    OFFLINE_SECONDS: 8 * 3600,
    MAX_NUMBER: 1e100,
    BUILDINGS: [
      {
        id: "drone",
        name: "拾荒无人机",
        cost: 12,
        growth: 1.16,
        rate: 0.8,
        unlock: 0,
        detail: "把漂浮残骸带回航站。",
      },
      {
        id: "sail",
        name: "光帆采集器",
        cost: 100,
        growth: 1.17,
        rate: 4,
        unlock: 150,
        detail: "展开光帆，接住恒星散落的能量。",
      },
      {
        id: "forge",
        name: "轨道熔铸站",
        cost: 1500,
        growth: 1.19,
        rate: 30,
        unlock: 1500,
        detail: "让废弃金属重新成为舰体。",
      },
      {
        id: "relay",
        name: "深空中继环",
        cost: 20000,
        growth: 1.2,
        rate: 180,
        unlock: 15000,
        detail: "把整条航线连成一张回收网络。",
      },
    ],
    ENCOUNTERS: [
  {
    "id": "freighter",
    "name": "无人货船",
    "description": "封闭货仓仍沿旧航线漂流，回收臂能接近它。",
    "missions": [
      "belt",
      "supply-run"
    ],
    "minPort": 0,
    "module": null,
    "choices": [
      {
        "id": "cargo",
        "name": "回收封存货物",
        "dustSeconds": 12,
        "samples": 0,
        "seconds": 0,
        "costSamples": 0,
        "record": "无人货船 · 回收封存货物：已确认来源并写入航行记录。"
      },
      {
        "id": "manifest",
        "name": "校对货物清单",
        "dustSeconds": 0,
        "samples": 2,
        "seconds": 25,
        "costSamples": 0,
        "record": "无人货船 · 校对货物清单：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "capsule",
    "name": "损坏的运输舱",
    "description": "舱体没有生命信号；货架和缓冲衬里可以分别利用。",
    "missions": [
      "belt",
      "wreck"
    ],
    "minPort": 0,
    "module": null,
    "choices": [
      {
        "id": "shell",
        "name": "回收舱壳",
        "dustSeconds": 8,
        "samples": 0,
        "seconds": 0,
        "costSamples": 0,
        "record": "损坏的运输舱 · 回收舱壳：已确认来源并写入航行记录。"
      },
      {
        "id": "lining",
        "name": "拆检缓冲衬里",
        "dustSeconds": 0,
        "samples": 2,
        "seconds": 35,
        "costSamples": 0,
        "record": "损坏的运输舱 · 拆检缓冲衬里：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "beacon",
    "name": "古老导航信标",
    "description": "旧信标已经停播，可选择带回硬件或保留校准数据。",
    "missions": [
      "belt",
      "supply-run"
    ],
    "minPort": 1,
    "module": "nav",
    "choices": [
      {
        "id": "hardware",
        "name": "拆下闲置支架",
        "dustSeconds": 10,
        "samples": 0,
        "seconds": 0,
        "costSamples": 0,
        "record": "古老导航信标 · 拆下闲置支架：已确认来源并写入航行记录。"
      },
      {
        "id": "chart",
        "name": "测绘旧航标",
        "dustSeconds": 0,
        "samples": 3,
        "seconds": 45,
        "costSamples": 0,
        "record": "古老导航信标 · 测绘旧航标：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "probe",
    "name": "失联采矿探针",
    "description": "探针的电池耗尽，缓存里仍有一小段矿层读数。",
    "missions": [
      "belt",
      "echo"
    ],
    "minPort": 0,
    "module": null,
    "choices": [
      {
        "id": "ore",
        "name": "接收矿石",
        "dustSeconds": 15,
        "samples": 0,
        "seconds": 20,
        "costSamples": 0,
        "record": "失联采矿探针 · 接收矿石：已确认来源并写入航行记录。"
      },
      {
        "id": "data",
        "name": "读取矿层缓存",
        "dustSeconds": 0,
        "samples": 2,
        "seconds": 30,
        "costSamples": 0,
        "record": "失联采矿探针 · 读取矿层缓存：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "research",
    "name": "废弃科研设备",
    "description": "设备已无人使用，原始实验标签尚可辨认。",
    "missions": [
      "echo",
      "garden",
      "belt"
    ],
    "minPort": 1,
    "module": "scanner",
    "choices": [
      {
        "id": "instrument",
        "name": "回收测量仪",
        "dustSeconds": 18,
        "samples": 0,
        "seconds": 25,
        "costSamples": 0,
        "record": "废弃科研设备 · 回收测量仪：已确认来源并写入航行记录。"
      },
      {
        "id": "sample",
        "name": "提取对照样本",
        "dustSeconds": 0,
        "samples": 3,
        "seconds": 40,
        "costSamples": 1,
        "record": "废弃科研设备 · 提取对照样本：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "crate",
    "name": "漂流补给箱",
    "description": "密封指示灯完好，箱内的材料可立即回收。",
    "missions": [
      "belt",
      "supply-run"
    ],
    "minPort": 0,
    "module": null,
    "choices": [
      {
        "id": "open",
        "name": "拆封入库",
        "dustSeconds": 6,
        "samples": 1,
        "seconds": 0,
        "costSamples": 0,
        "record": "漂流补给箱 · 拆封入库：已确认来源并写入航行记录。"
      },
      {
        "id": "sort",
        "name": "分类清点",
        "dustSeconds": 16,
        "samples": 0,
        "seconds": 20,
        "costSamples": 0,
        "record": "漂流补给箱 · 分类清点：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "signal",
    "name": "未知求救信号",
    "description": "近期自动求助来自一艘空置救援浮标。先核验来源，再决定用途。",
    "missions": [
      "supply-run",
      "belt"
    ],
    "minPort": 1,
    "module": "scanner",
    "choices": [
      {
        "id": "verify",
        "name": "核验信号并留档",
        "dustSeconds": 0,
        "samples": 3,
        "seconds": 45,
        "costSamples": 0,
        "record": "未知求救信号 · 核验信号并留档：已确认来源并写入航行记录。"
      },
      {
        "id": "power",
        "name": "回收浮标电源",
        "dustSeconds": 12,
        "samples": 1,
        "seconds": 25,
        "costSamples": 0,
        "record": "未知求救信号 · 回收浮标电源：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "debris",
    "name": "不稳定残骸区",
    "description": "残骸正在缓慢散开。远距回收与固定采样都能安全完成。",
    "missions": [
      "belt",
      "echo"
    ],
    "minPort": 0,
    "module": null,
    "choices": [
      {
        "id": "remote",
        "name": "远距回收碎片",
        "dustSeconds": 10,
        "samples": 0,
        "seconds": 0,
        "costSamples": 0,
        "record": "不稳定残骸区 · 远距回收碎片：已确认来源并写入航行记录。"
      },
      {
        "id": "anchor",
        "name": "消耗样本固定采样器",
        "dustSeconds": 5,
        "samples": 3,
        "seconds": 40,
        "costSamples": 1,
        "record": "不稳定残骸区 · 消耗样本固定采样器：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "stardust",
    "name": "星尘富集带",
    "description": "尘带的密度比航图更高，可带回货物或留下一份密度记录。",
    "missions": [
      "belt",
      "echo"
    ],
    "minPort": 0,
    "module": null,
    "choices": [
      {
        "id": "collect",
        "name": "展开回收网",
        "dustSeconds": 22,
        "samples": 0,
        "seconds": 35,
        "costSamples": 0,
        "record": "星尘富集带 · 展开回收网：已确认来源并写入航行记录。"
      },
      {
        "id": "density",
        "name": "保存密度样本",
        "dustSeconds": 4,
        "samples": 2,
        "seconds": 20,
        "costSamples": 0,
        "record": "星尘富集带 · 保存密度样本：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "record",
    "name": "旧时代通信记录",
    "description": "无人转发器里有注明来源和年代的历史记录，不是新的求救。",
    "missions": [
      "supply-run",
      "wreck",
      "belt"
    ],
    "minPort": 1,
    "module": null,
    "choices": [
      {
        "id": "archive",
        "name": "校对并归档",
        "dustSeconds": 0,
        "samples": 2,
        "seconds": 25,
        "costSamples": 0,
        "record": "旧时代通信记录 · 校对并归档：已确认来源并写入航行记录。"
      },
      {
        "id": "recycle",
        "name": "保存副本后回收外壳",
        "dustSeconds": 10,
        "samples": 0,
        "seconds": 0,
        "costSamples": 0,
        "record": "旧时代通信记录 · 保存副本后回收外壳：已确认来源并写入航行记录。"
      },
      {
        "id": "relay",
        "name": "补足样本修复转发器",
        "dustSeconds": 6,
        "samples": 3,
        "seconds": 40,
        "costSamples": 1,
        "record": "旧时代通信记录 · 补足样本修复转发器：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "component",
    "name": "破损的航站组件",
    "description": "旧泊位组件的接口与归航星港相容。",
    "missions": [
      "supply-run",
      "belt"
    ],
    "minPort": 1,
    "module": "battery",
    "choices": [
      {
        "id": "metal",
        "name": "回收金属支架",
        "dustSeconds": 18,
        "samples": 0,
        "seconds": 15,
        "costSamples": 0,
        "record": "破损的航站组件 · 回收金属支架：已确认来源并写入航行记录。"
      },
      {
        "id": "interface",
        "name": "检修接驳接口",
        "dustSeconds": 0,
        "samples": 3,
        "seconds": 45,
        "costSamples": 0,
        "record": "破损的航站组件 · 检修接驳接口：已确认来源并写入航行记录。"
      }
    ]
  },
  {
    "id": "shelter",
    "name": "未登记的小型避难舱",
    "description": "避难舱已经空置，离舱登记确认乘员抵达了其他航站。",
    "missions": [
      "supply-run",
      "garden",
      "belt"
    ],
    "minPort": 1,
    "module": "medbay",
    "choices": [
      {
        "id": "supply",
        "name": "清点剩余补给",
        "dustSeconds": 8,
        "samples": 2,
        "seconds": 25,
        "costSamples": 0,
        "record": "未登记的小型避难舱 · 清点剩余补给：已确认来源并写入航行记录。"
      },
      {
        "id": "register",
        "name": "补录安全等待位置",
        "dustSeconds": 0,
        "samples": 3,
        "seconds": 40,
        "costSamples": 0,
        "record": "未登记的小型避难舱 · 补录安全等待位置：已确认来源并写入航行记录。"
      }
    ]
  }
],
    MILESTONES: [10, 25, 50],
    MODULE_MAX_LEVEL: 3,
    MODULE_UPGRADE_SAMPLES: [6, 12],
    ROUTES: [
      {
        id: "industry",
        name: "工业航线",
        subtitle: "让舰队彼此成就",
        detail:
          "无人机每达 10 艘，全舰队产量 +8%（最多 +40%）；设施达到 25 艘时额外产量 ×1.25。适合长时间离线。",
      },
      {
        id: "reclaim",
        name: "回收航线",
        subtitle: "抓住每一次短暂信号",
        detail:
          "扫描收益 ×3；金色信标奖励 ×2，并触发 20 秒双倍生产。扫描随舰队产量成长，适合短时主动游玩。",
      },
      {
        id: "explore",
        name: "探索航线",
        subtitle: "用今天的产量换明天的发现",
        detail:
          "探索时间缩短 35%，产量分流减半；每次探索多带回 1 份样本，风险探索成功率提升至 80%。",
      },
    ],
    RESEARCH: [
      {
        id: "laser",
        name: "聚焦扫描",
        cost: 40,
        unlock: 40,
        detail: "扫描基础收益 ×2。",
      },
      {
        id: "panels",
        name: "光电接续",
        cost: 120,
        unlock: 120,
        detail: "全舰队产量 ×1.2。",
      },
      {
        id: "compact",
        name: "模块化装配",
        cost: 600,
        unlock: 600,
        detail: "所有建筑费用降低 10%。",
      },
      {
        id: "navigation",
        name: "回声导航",
        cost: 900,
        unlock: 600,
        detail: "风险探索成功率 +5%，解锁失落温室航线。",
      },
      {
        id: "network",
        name: "协同网络",
        cost: 2400,
        unlock: 2400,
        detail: "全舰队产量 ×1.35。",
      },
    ],
    MISSION_TRAITS: [
      { module: "scanner", missions: ["echo", "message", "horizon", "white-noise", "old-observatory"], level: 2, samples: 1, label: "透镜校对：测绘任务 +1 样本" },
      { module: "battery", minSeconds: 180, diversionPerLevel: 0.015, label: "储能缓冲：长期作业每级少分流1.5个百分点" },
      { module: "medbay", missions: ["wreck", "supply-run", "convoy-relay", "convoy-berth", "convoy-light"], level: 2, samples: 1, label: "医疗整备：补给与接待 +1 样本" },
      { module: "solar", missions: ["garden", "seedbank", "supply-run"], level: 2, samples: 1, label: "生态保存：种苗与补给 +1 样本" },
    ],
    MODULE_SYNERGIES: [
      { id: "survey", pair: ["nav", "scanner"], missions: ["echo", "message", "horizon", "white-noise", "old-observatory"], seconds: 0.95, diversion: 0.02, label: "测绘协同：航程再短5%，多分流2个百分点" },
      { id: "endurance", pair: ["battery", "solar"], minSeconds: 180, seconds: 1.05, diversion: -0.025, label: "持续作业：少分流2.5个百分点，航程延长5%" },
      { id: "relief", pair: ["battery", "medbay"], missions: ["wreck", "supply-run", "convoy-relay", "convoy-berth", "convoy-light"], seconds: 1.05, samples: 1, label: "救护整备：多1样本，航程延长5%" },
      { id: "recovery", pair: ["scanner", "solar"], missions: ["belt", "wreck"], dust: 1.08, diversion: 0.02, label: "分拣协同：回收星尘多8%，多分流2个百分点" },
    ],
    MODULES: [
      {
        id: "battery",
        name: "储能矩阵",
        samples: 4,
        detail: "每级全舰队产量 +12%；180秒以上普通航程少分流1.5个百分点，长期远航少分流1.2个百分点。",
      },
      {
        id: "scanner",
        name: "残骸透镜",
        samples: 4,
        detail: "每级扫描与信标收益 +25%；2级起测绘多1样本。长期货运每级回收+8%，其他长航+4%；2级起科研取样多1样本。",
      },
      {
        id: "medbay",
        name: "医疗舱电源",
        samples: 4,
        story: "hospital",
        detail: "每级全舰队产量 +10%；2级起医疗与补给任务多1样本。来自废弃医院船。长期居民信标每级少分流0.6个百分点，2级起多1样本。",
      },
      {
        id: "nav",
        name: "惯性导航仪",
        samples: 6,
        detail: "每级普通探索时间缩短10%；长期远航时间缩短5%。",
      },
      {
        id: "solar",
        name: "温室集光阵",
        samples: 6,
        story: "garden",
        detail: "每级光帆采集器产量 +30%；2级起生态与补给任务多1样本。来自失落温室。长期远航每级减少3%星尘费用。",
      },
    ],
    MISSIONS: [
      {
        id: "wreck",
        name: "废弃医院船",
        seconds: 90,
        diversion: 0.2,
        yieldSeconds: 50,
        samples: 1,
        chance: 1,
        story: "hospital",
        unlockPort: 0,
        detail: "安全探索。船上仍有一个微弱的求救信号。",
      },
      {
        id: "belt",
        name: "寂静残骸带",
        seconds: 120,
        diversion: 0.2,
        yieldSeconds: 75,
        samples: 2,
        chance: 1,
        unlockPort: 0,
        detail: "安全探索。稳定回收星尘和修复航站所需的样本。",
      },
      {
        id: "echo",
        name: "裂隙回声",
        seconds: 150,
        diversion: 0.4,
        yieldSeconds: 150,
        samples: 3,
        chance: 0.65,
        unlockPort: 0,
        detail:
          "自愿风险探索。失败只损失分流时间，仍带回 1 份样本；成功可发现舰装。",
      },
      {
        id: "garden",
        name: "失落温室",
        seconds: 180,
        diversion: 0.25,
        yieldSeconds: 110,
        samples: 3,
        chance: 1,
        story: "garden",
        unlockPort: 1,
        research: "navigation",
        detail: "安全探索。没有人的温室里，仍有一株植物在等待日出。",
      },
      {
        id: "message",
        name: "漂泊通信带",
        seconds: 150,
        diversion: 0.2,
        yieldSeconds: 150,
        samples: 4,
        chance: 1,
        story: "relay",
        unlockPort: 3,
        chapter: true,
        requiresStory: "hospital",
        detail: "安全探索。沿着医院船留下的编号，寻找那份讯息的回执。",
      },
      {
        id: "seedbank",
        name: "失重种子库",
        seconds: 210,
        diversion: 0.25,
        yieldSeconds: 160,
        samples: 6,
        chance: 1,
        story: "nursery",
        unlockPort: 3,
        chapter: true,
        project: "relay",
        requiresStory: "garden",
        equipment: { id: "nav", level: 2 },
        detail: "安全探索。装备 2 级惯性导航仪，穿过缓慢旋转的育种舱。",
      },
      {
        id: "horizon",
        name: "黎明边界",
        seconds: 240,
        diversion: 0.3,
        yieldSeconds: 200,
        samples: 8,
        chance: 1,
        story: "horizon",
        unlockPort: 3,
        chapter: true,
        project: "nursery",
        research: "navigation",
        equipment: { id: "scanner", level: 2 },
        detail: "安全探索。装备 2 级残骸透镜，从恒星噪声里辨认另一座航站。",
      },
      {
        id: "white-noise",
        name: "白噪声海观测",
        seconds: 240,
        diversion: 0.3,
        yieldSeconds: 180,
        samples: 8,
        chance: 1,
        story: "observations",
        unlockPort: 3,
        campaign: true,
        project: "lighthouse",
        research: "navigation",
        equipment: { id: "scanner", level: 2 },
        detail: "让无人探针短程往返，核对导航仪与中继互相矛盾的坐标。",
      },
      {
        id: "false-beacon",
        name: "失准信标核验",
        seconds: 270,
        diversion: 0.3,
        yieldSeconds: 210,
        samples: 10,
        chance: 1,
        story: "beacon",
        unlockPort: 3,
        campaign: true,
        project: "lighthouse",
        requiresStory: "observations",
        equipment: { id: "nav", level: 2 },
        detail: "旧信标仍在广播错误坐标。核验它，同时寻找求助频道的声音。",
      },
      {
        id: "first-convoy",
        name: "第一支船队交接",
        seconds: 300,
        diversion: 0.35,
        yieldSeconds: 240,
        samples: 12,
        chance: 1,
        story: "arrival",
        unlockPort: 3,
        campaign: true,
        project: "lighthouse",
        requiresStory: "beacon",
        detail: "只走已经验证的短航段，为等待的船队逐段交接，带他们安全入港。",
      },
      {
        id: "supply-run",
        name: "两港补给线",
        seconds: 180,
        diversion: 0.2,
        yieldSeconds: 130,
        samples: 4,
        chance: 1,
        unlockPort: 3,
        requiresStory: "arrival",
        detail:
          "第一支船队留下了可复用的航路记录。往返两港，稳定回收物资与样本。",
      },
    ],
    RESIDENT_REQUESTS: [
      { id: "seeds", from: "阿遥", title: "下一季的种子", collection: "两港种子签", brief: "阿遥想把第一批种子送到对岸，再带回园艺员的记录。接下委托后，完成一次两港安全补给。", arrival: "对岸送回两份育苗记录。阿遥把空白的种子签放到你面前：下一季，我们怎样记住它们？", replies: [
        { id: "shared", label: "留下两地共同照料的名字", text: "种子签上写下两港园艺员的名字。阿遥说，下一次发芽时，两边都会知道是谁在照看。" },
        { id: "season", label: "记下季节与第一片新叶", text: "你们把气温和新叶的日期写在一起。阿遥留出下一行，准备把来年的变化继续记下去。" },
      ] },
      { id: "chart", from: "祁岳", title: "回程的标记", collection: "手写返航图", brief: "祁岳要核对一条已经开放的短航段。接下委托后，完成一次两港安全补给，带回现场记录。", arrival: "祁岳把返航时核验的灯位画到旧图上。这次路线没有变化，需要补上的，是谁会在下一班接手。", replies: [
        { id: "crew", label: "把下一班接手的人写上去", text: "图边多了一行轮班联络。祁岳把副本交给对岸，让现场有人接、有人答成为航图的一部分。" },
        { id: "landmark", label: "补上船员认得的灯位", text: "你们用船员的叫法标注灯位，再附上正式编号。祁岳说，看懂这张图的人不必先学会我们的术语。" },
      ] },
      { id: "window", from: "育种舱照料者", title: "窗边的新地址", collection: "窗台观测册", brief: "育种舱的新照料者沿着苇留下的培育档案，想给两港的孩子交换一册观察笔记。接下委托后，完成一次两港安全补给，把空白页带回来。", arrival: "对岸的孩子画了一扇窗，窗外是与你们不同的星光。照料者没有补成标准图，请你决定这一页的标题；苇的原始观察记录保留在册首。", replies: [
        { id: "different", label: "同一条航线，不同的窗", text: "观察册保留了两幅不同的天空。照料者把它们并排夹好，给下一位来写的人留下一整页。" },
        { id: "address", label: "这里有人等你回信", text: "你在页角写下可投递的地址。照料者把它贴在窗边，让第一次来的孩子也能找到愿意接信的人。" },
      ] },
    ],
    PORT_FOCUSES: [
      {
        id: "reception",
        name: "接待扩容",
        samples: 18,
        diversion: 0.85,
        seconds: 1,
        bonusSamples: 0,
        detail:
          "建成备用泊位与轮班宿舍。第四章及后续救援航程分流减少 15%，为在港居民保留更多生产能力。",
        text: "祁岳把铺位、供暖和接班人逐项登记。备用泊位亮起接待灯，承诺有了可以核查的容量。",
      },
      {
        id: "ecology",
        name: "生态补给",
        samples: 18,
        diversion: 1,
        seconds: 1,
        bonusSamples: 2,
        detail:
          "建成育种补给站。第四章及后续救援每次成功归航额外带回 2 份样本，支持持续供给。",
        text: "两港居民在育种舱划出补给区，保留植物休息的光照时段。新来船上的园艺工接过培育表。",
      },
      {
        id: "archive",
        name: "档案校准",
        samples: 18,
        diversion: 1,
        seconds: 0.85,
        bonusSamples: 0,
        detail:
          "建成独立观测档案台。第四章及后续救援航程缩短 15%，让核验过的数据能够重复使用。",
        text: "归航保存原始观测与两港的签名副本。每段航路都标明来源、等待位置和暂停条件。",
      },
    ],
    LOADOUTS: [
      { id: "production", name: "日常生产" },
      { id: "voyage", name: "远航准备" },
    ],
    COUNCIL_MISSIONS: [
      {
        id: "port-council",
        name: "双港会议与离港日志",
        seconds: 150,
        diversion: 0.2,
        yieldSeconds: 150,
        samples: 8,
        chance: 1,
        story: "council-log",
        unlockPort: 3,
        council: true,
        project: "lighthouse",
        requiresStory: "arrival",
        detail: "两港一起核对铺位、供暖与值班能力，重查医院船最后的离港日志。",
      },
      {
        id: "old-observatory",
        name: "旧观测站修复",
        seconds: 300,
        diversion: 0.3,
        yieldSeconds: 210,
        samples: 10,
        chance: 1,
        story: "tide-record",
        unlockPort: 3,
        council: true,
        project: "lighthouse",
        requiresStory: "council-log",
        requiresPortFocus: true,
        research: "navigation",
        equipment: { id: "scanner", level: 2 },
        detail:
          "用苇留下的多年光照记录修补观测空白，验证静潮中实际可通行的窗口。",
      },
      {
        id: "shared-watch",
        name: "分段接续演练",
        seconds: 330,
        diversion: 0.35,
        yieldSeconds: 250,
        samples: 12,
        chance: 1,
        story: "handoff-plan",
        unlockPort: 3,
        council: true,
        project: "lighthouse",
        requiresStory: "tide-record",
        requiresPortFocus: true,
        equipment: { id: "nav", level: 2 },
        detail:
          "无人探针验证双向中继、备用泊位与交班规则，为三支等待的船队制定救援方案。",
      },
    ],
    RESCUE_ENERGY: [
      {
        id: "rotation",
        name: "轮换照明与储能",
        samples: 0,
        seconds: 1.15,
        bonusSamples: 0,
        detail: "按已有值班表轮换灯光与充电。无需样本，救援航程增加 15%。",
        text: "两港错开照明与储能时段，守住供暖和育种所需的电力。慢一点的安排也有完整的救援航路。",
      },
      {
        id: "arrays",
        name: "转接空闲采集阵列",
        samples: 6,
        drones: 10,
        seconds: 0.85,
        bonusSamples: 0,
        detail:
          "需要 10 艘无人机和 6 份样本制作转接件。救援航程缩短 15%，设施与常态产量保留。",
        text: "拾荒队用转接件接入空闲充电阵列，让救援船逐段补能。现有无人机继续工作。",
      },
      {
        id: "observatory",
        name: "回收观测站备用设备",
        samples: 8,
        seconds: 1,
        bonusSamples: 2,
        detail:
          "使用 8 份样本改装备用设备，每队救援额外回收 2 份样本。原始观测与居民住所完整保留。",
        text: "苇把观测记录交给两港保存，维修队只回收已停用的备用设备。留下的灯光仍能让植物休息。",
      },
    ],
    RESCUE_CONFIRMATIONS: [
      {
        id: "observer",
        name: "观测员确认窗口",
        detail: "核对本段观测与暂停条件；窗口关闭时停在已验证的位置。",
      },
      {
        id: "captain",
        name: "船长确认出发",
        detail: "船队知晓等待位置并同意本段出发，中央不能代替船长确认。",
      },
      {
        id: "berth",
        name: "目的港确认接待",
        detail: "祁岳核对泊位、供暖与接班人。接待站准备好后才回应。",
      },
    ],
    KEEPER_PROTOCOL:
      "窗口由观测员确认，出发由船长确认，接待由目的港确认。中央保存原始记录、核验与警告；通信中断时，现场按共同认可的暂停条件等待。任何一方都可以暂停，不把失联当作同意。两港居民与抵达船长共同确认，轮班人员可以继续维护航路。",
    RESCUE_MISSIONS: [
      {
        id: "convoy-relay",
        name: "第一队 · 中继接引",
        seconds: 240,
        diversion: 0.3,
        yieldSeconds: 210,
        samples: 10,
        chance: 1,
        story: "relay-arrival",
        unlockPort: 3,
        rescue: true,
        project: "lighthouse",
        requiresStory: "handoff-plan",
        requiresPortFocus: true,
        research: "navigation",
        equipment: { id: "scanner", level: 2 },
        detail:
          "接引等待名单上的第一队。阿遥在中继重复观测窗口，船长与灯九分别确认出发和接待。",
      },
      {
        id: "convoy-berth",
        name: "第二队 · 备用泊位",
        seconds: 300,
        diversion: 0.35,
        yieldSeconds: 250,
        samples: 12,
        chance: 1,
        story: "berth-arrival",
        unlockPort: 3,
        rescue: true,
        project: "lighthouse",
        requiresStory: "relay-arrival",
        requiresPortFocus: true,
        requiresBackupBerth: true,
        equipment: { id: "nav", level: 2 },
        detail:
          "下一段窗口提前闭合。先安排核验过的备用泊位，待新窗口确认后逐段接回第二队。",
      },
      {
        id: "convoy-light",
        name: "第三队 · 三次灯光",
        seconds: 330,
        diversion: 0.35,
        yieldSeconds: 270,
        samples: 14,
        chance: 1,
        story: "light-arrival",
        unlockPort: 3,
        rescue: true,
        project: "lighthouse",
        requiresStory: "berth-arrival",
        requiresPortFocus: true,
        equipment: { id: "scanner", level: 2 },
        detail:
          "最后一队只能用灯光应答。保持距离，收到约定的三次回应，再传送新的窗口和泊位。",
      },
    ],
    EXPEDITION_PLANS: [
      {
        id: "calibrate",
        name: "校准优先",
        seconds: 0.8,
        diversion: 1.3,
        dust: 0.85,
        samples: 0,
        detail: "集中设备尽快核验坐标；航程短，分流较多，回收星尘较少。",
        report: "探针按校准方案集中往返，优先带回了可复核的坐标。",
      },
      {
        id: "supply",
        name: "补给优先",
        seconds: 1.15,
        diversion: 0.85,
        dust: 1.2,
        samples: 4,
        detail: "多跑一段补给航程；用更长等待换取更多星尘和样本。",
        report: "探针同时运送了补给，等待稍长，带回的物资也更充足。",
      },
      {
        id: "relay",
        name: "分段接续",
        seconds: 1,
        diversion: 0.65,
        dust: 1,
        samples: 2,
        detail: "分批使用现有中继；分流最少，保持生产，并带回额外样本。",
        report: "探针分段接续，两地逐站核对，航站保留了更多生产能力。",
      },
    ],
    STORIES: {
      hospital: {
        title: "最后一盏手术灯",
        text: "医院船里没有幸存者。但手术灯仍在亮着，备用电源护着一份没有发出的平安讯息。你准备带回什么？",
        choices: [
          {
            id: "scrap",
            name: "拆解船体",
            detail: "立即获得 60 秒产量的星尘。",
            dustSeconds: 60,
          },
          {
            id: "repair",
            name: "修复备用电源",
            detail: "获得永久舰装「医疗舱电源」，装备后产量 +10%。",
            module: "medbay",
          },
          {
            id: "preserve",
            name: "保留那份讯息",
            detail: "记录故事，并带回额外 3 份航站样本。",
            samples: 3,
          },
        ],
      },
      garden: {
        title: "等不到的日出",
        text: "温室的日历停在很久以前。最后一页写着：如果有人读到这里，请替我们给这株幼苗一次日出。",
        choices: [
          {
            id: "scrap",
            name: "回收光照设备",
            detail: "立即获得 90 秒产量的星尘。",
            dustSeconds: 90,
          },
          {
            id: "repair",
            name: "重新点亮温室",
            detail: "获得永久舰装「温室集光阵」，光帆产量 +30%。",
            module: "solar",
          },
          {
            id: "preserve",
            name: "带着幼苗启航",
            detail: "记录故事，并带回额外 5 份航站样本。",
            samples: 5,
          },
        ],
      },
      relay: {
        title: "终于收到的回信",
        continuity: {
          story: "hospital",
          choices: {
            scrap:
              "当年拆解医院船时登记的船体编号，替你在漂泊中继中找到了同一条航线。那些金属没有白白离开。",
            repair:
              "修复过的备用电源播出完整离港日志，你沿着其中的通信频段，找到了漂泊中继。那盏灯一直指着这里。",
            preserve:
              "你保存的平安讯息里藏着一个回执地址。如今，星港终于有能力把它送往该去的地方。",
          },
        },
        text: "迟到的回执从远方传来：『这里是灯塔九号。我母亲在那艘船上。谢谢你告诉我她最后做了什么。』回信者阿遥并不要求奇迹，只问这条航线能否再次通行。你准备怎样连接两地？",
        choices: [
          {
            id: "public",
            name: "共享中继频段",
            detail: "带回额外 6 份样本，供两地建设。",
            samples: 6,
          },
          {
            id: "power",
            name: "为通信阵列供电",
            detail: "获得储能矩阵或升 1 级；满 3 级时改为 6 份样本。",
            module: "battery",
            overflowSamples: 6,
          },
          {
            id: "salvage",
            name: "回收废弃中继外壳",
            detail: "获得 120 秒产量的星尘，保留通信核心。",
            dustSeconds: 120,
          },
        ],
      },
      nursery: {
        title: "不只是一株幼苗",
        continuity: {
          story: "garden",
          choices: {
            scrap:
              "回收光照设备时留下的序号，对应着种子库的培育清单。设备离开了旧温室，里面的记录却替更多种子找到了家。",
            repair:
              "重新点亮的温室送来一份发芽记录。失重种子库据此确认：这条航线还有人照顾生命。",
            preserve:
              "你带走的幼苗已经长出新叶。叶片的纹路与种子库的标本一致，它曾经属于一整座尚未醒来的花园。",
          },
        },
        text: "库门后不是燃料，而是数千个休眠的种子盒。园艺员苇的录音说：『别把我的名字刻在墙上。种下它们，等别人来坐一坐。』阿遥发来消息，她的航站能出人手，却缺少可种植的土地。你选择先带回什么？",
        choices: [
          {
            id: "seeds",
            name: "带回种子与培育记录",
            detail: "带回额外 8 份样本，准备永久育种舱。",
            samples: 8,
          },
          {
            id: "light",
            name: "接续旧库的光照阵列",
            detail: "获得温室集光阵或升 1 级；满 3 级时改为 8 份样本。",
            module: "solar",
            overflowSamples: 8,
          },
          {
            id: "tools",
            name: "回收闲置培育机械",
            detail: "获得 150 秒产量的星尘，种子留在恒温箱中。",
            dustSeconds: 150,
          },
        ],
      },
      horizon: {
        title: "有人点亮另一端",
        text: "黎明边界没有宝藏船，只有一座靠轮流停机维持的航站。阿遥站在观测窗前：『你不是来取走最后一点东西的，对吗？』你把星港、种子库和中继的坐标交给她。第一次，屏幕上的航线不再以残骸为终点。远航灯塔需要一份启用宣言。",
        choices: [
          {
            id: "welcome",
            name: "先向漂泊者发出邀请",
            detail: "带回额外 10 份样本，为接待来船做准备。",
            samples: 10,
          },
          {
            id: "archive",
            name: "先校验每一段安全航线",
            detail: "获得惯性导航仪或升 1 级；满 3 级时改为 6 份样本。",
            module: "nav",
            overflowSamples: 6,
          },
          {
            id: "supply",
            name: "先送出一批建设物资",
            detail: "获得 180 秒产量的星尘，完成两地共同回收。",
            dustSeconds: 180,
          },
        ],
      },
      observations: {
        title: "两份互相矛盾的坐标",
        text: "白噪声海里，导航仪和中继读出的位置相差一个航段。祁岳拿出一张补给队的合影：『十一年前，我们相信了一座失准的信标。我的搭档没能回来。』你让无人探针往返三次，留下原始记录。归航确认：这里可以短程通行，但旧坐标不能继续使用。祁岳把自己保存的观测交给你：『先证明每一段都能回来。』",
        continuity: {
          story: "horizon",
          choices: {
            welcome:
              "阿遥记得你向漂泊者发出的邀请。她说，邀请需要一条真正能走的航路。",
            archive: "你先校验安全航线的决定，让祁岳愿意公开旧观测。",
            supply: "你送来的建设物资已经装进探针；两地一起承担这次核验。",
          },
        },
        choices: [
          {
            id: "share",
            name: "公开两地的观测",
            detail: "额外 6 份样本；共同保留可复核的数据。",
            samples: 6,
          },
          {
            id: "verify",
            name: "制作独立校验仪",
            detail: "惯性导航仪升 1 级；满级转为 6 份样本。",
            module: "nav",
            overflowSamples: 6,
          },
          {
            id: "recover",
            name: "回收失准的旧设备",
            detail: "额外获得 150 秒产量的星尘，并保存拆检记录。",
            dustSeconds: 150,
          },
        ],
      },
      beacon: {
        title: "你们能听见吗？",
        text: "旧信标一直广播错误的入口坐标，求助频道却留下了最近的声音。『我们换了三次频率。你们能听见吗？』失联船队没有冲进错误入口，而是停在安全阴影区等待。阿遥握住话筒：『听见了。先留在那里，我们会给出能核验的路线。』你已经找到偏移来源，现在决定交接前先做什么。三种安排都保留安全等待位置。",
        continuity: {
          story: "observations",
          choices: {
            share: "两地公开的观测让船长可以自己核对入口。",
            verify: "独立校验仪辨认出了信标的固定偏移。",
            recover: "拆检旧设备留下的记录，指出了失准的频段。",
          },
        },
        choices: [
          {
            id: "calibrate",
            name: "先校准旧信标",
            detail: "残骸透镜升 1 级；满级转为 6 份样本。",
            module: "scanner",
            overflowSamples: 6,
          },
          {
            id: "aid",
            name: "先送应急供给",
            detail: "额外 8 份样本；船队可以安心等待下一段交接。",
            samples: 8,
          },
          {
            id: "depot",
            name: "先设无人补给点",
            detail: "额外获得 180 秒产量的星尘，留下可交接的补给记录。",
            dustSeconds: 180,
          },
        ],
      },
      arrival: {
        title: "第一支船队，已经进港",
        text: "船队沿着验证过的短航段依次靠港，最后一艘船也完成了人数核对。舱门里带来的有粮食、工具，还有写给园丁苇的信。阿遥把信带到育种舱：『我们替他种下。等下一批孩子来，在树荫下读。』祁岳检查交接记录：『下次谁来接班？』阿遥举起值班表：『先从我的班开始。』船长提醒你，远处的静电正出现十一年前静潮的纹路。归航开始核对旧守灯协议；这一支船队已经安全，你们可以慢慢准备下一步。",
        continuity: {
          story: "beacon",
          choices: {
            calibrate: "校准后的信标给出了第一段可靠的入口坐标。",
            aid: "收到应急供给的船员有了余力，亲自参与逐段核验。",
            depot: "无人补给点成为两地交班的第一个固定位置。",
          },
        },
        choices: [
          {
            id: "watch",
            name: "共同签下值班表",
            detail: "额外 10 份样本；记录两地交接，开放永久两港补给线。",
            samples: 10,
          },
          {
            id: "letters",
            name: "先把信带到育种舱",
            detail:
              "温室集光阵升 1 级；满级转为 8 份样本。开放永久两港补给线。",
            module: "solar",
            overflowSamples: 8,
          },
          {
            id: "unload",
            name: "一起卸下建设物资",
            detail: "额外获得 210 秒产量的星尘。开放永久两港补给线。",
            dustSeconds: 210,
          },
        ],
      },
    },
    RESCUE_STORIES: {
      "relay-arrival": {
        title: "每一段，都有人回应",
        continuity: {
          story: "handoff-plan",
          choices: {
            "joint-watch":
              "上一班留下的值守名单，把阿遥和两港的接班人连在一起。",
            "public-record": "公开的交接记录让每个船长都能检查自己的等待位置。",
            backup: "上次演练保留的备用电源已经送到中继，暂停条件贴在它旁边。",
          },
        },
        text: "静潮到来时，先前抵达的第一支船队留在港内参与接待。等待名单上还有三队，这次接回其中第一队。归航最初建议统一控制每条船的离港许可，可通信一断，现场就没有授权。你把决定拆成三份：观测员确认窗口，船长确认出发，目的港确认接待。阿遥在中继复述坐标，船长读回一遍，祁岳从灯九发出第三次确认。接引船按核验过的短线逐段停靠，没有一盏灯替所有人做决定。第一队安全入港，船长留下自己的应答记录。第二队下一段的窗口提前闭合，阿遥提出把船队安置在已经验证的备用泊位，等待下一次确认。",
        choices: [
          {
            id: "watch",
            name: "把应答交给下一班",
            detail: "额外 8 份样本，接班记录永久保存。",
            samples: 8,
          },
          {
            id: "captains",
            name: "让抵达船长参与核验",
            detail: "惯性导航仪升 1 级；满级转为 8 份样本。",
            module: "nav",
            overflowSamples: 8,
          },
          {
            id: "supply",
            name: "先安置伤员与补给",
            detail: "额外获得 180 秒产量的星尘。",
            dustSeconds: 180,
          },
        ],
      },
      "berth-arrival": {
        title: "等待也有一个地址",
        continuity: {
          story: "relay-arrival",
          choices: {
            watch: "接班人接过第一队的应答记录，知道什么时候应该停止。",
            captains: "刚抵达的船长坐在观测台旁，用自己的航段记录核对新窗口。",
            supply:
              "灯九为伤员腾出的接待位置，让第二队能明确知道到达后的安排。",
          },
        },
        text: "窗口关闭后，第二队在已核验的备用泊位停下。阿遥带着储能与值班组守在中继，祁岳先安排灯九接收需要照护的人。等待没有期限，也不因你离开而变成失败。新的短窗口出现后，观测员重新核对边界，船长自己确认出发，灯九检查泊位与接班人员后才回应。第二队依次越过短线，最后一条船读回接待地址。归航保存了关闭、等待和重新出发的三份记录：一次暂停，也是协议正确工作的结果。还有第三队，通信设备已经失效，只能亮起简单的灯。",
        choices: [
          {
            id: "address",
            name: "公开备用泊位地址",
            detail: "额外 10 份样本，等待记录永久保存。",
            samples: 10,
          },
          {
            id: "care",
            name: "先把下一班照护排好",
            detail: "医疗舱电源升 1 级；满级转为 8 份样本。",
            module: "medbay",
            overflowSamples: 8,
          },
          {
            id: "pause",
            name: "保留关闭窗口的原始记录",
            detail: "额外获得 210 秒产量的星尘。",
            dustSeconds: 210,
          },
        ],
      },
      "light-arrival": {
        title: "先来坐一会儿",
        continuity: {
          story: "berth-arrival",
          choices: {
            address: "备用泊位的公开地址给最后一队留下了能再次等待的位置。",
            care: "照护和接班安排已就绪，灯九在回应之前核查了它们。",
            pause: "上一段关闭窗口的记录提醒观测员，这次也不能凭愿望出发。",
          },
        },
        text: "导航仪找到了第三队的轨道，却不能替代他们的出发意愿。你保持距离，按约定发出三次短脉冲。片刻后，对面也闪了三次。阿遥想起医院船，但她知道这次灯后面有活着的人，正在等待回答。观测员核验新窗口，船长用灯光确认，祁岳读出能接住他们的泊位。最后一条船停稳时，一个孩子举着空水瓶问能不能装满。阿遥说：『能。先来坐一会儿。』归航把等待名单上的三队全部标为安全抵达，先前入港的船队也结束了这一班值守。旧守灯协议仍需明确新的适用范围；两港居民和抵达船长一起等待你的最后核对。",
        choices: [
          {
            id: "water",
            name: "先把水和座位准备好",
            detail: "额外 12 份样本，救援记录永久保存。",
            samples: 12,
          },
          {
            id: "signals",
            name: "把灯光约定留给船长",
            detail: "残骸透镜升 1 级；满级转为 8 份样本。",
            module: "scanner",
            overflowSamples: 8,
          },
          {
            id: "repair",
            name: "安排修船、补给与轮班",
            detail: "额外获得 240 秒产量的星尘。",
            dustSeconds: 240,
          },
        ],
      },
    },
    COUNCIL_STORIES: {
      "council-log": {
        title: "我们今天还能接住谁",
        continuity: {
          story: "arrival",
          choices: {
            watch: "阿遥把第一班值守的名单带到会议上，先问下一班谁来接替。",
            letters:
              "你读给新树的信留在育种舱。新来的居民也愿意为下一支船队留一个地址。",
            unload:
              "第一支船队带来的工具已经入库，祁岳据此重算了扩建和供暖能力。",
          },
        },
        text: "守灯协议把三支等待的船队列为『无法确认接待』。你问归航，这一栏的人应该把船开到哪里，屏幕没有地址。祁岳认真核对铺位、供暖与轮班人数；阿遥把两港的求助频道接进会议室。医院船日志记着十一年前最后一次广播：旧泊位关闭，等待下一次认证窗口。那个窗口没有再来。禾继续照顾伤员，把平安讯息留在备用电源里。阿遥在育种舱坐了一会儿，回来后说：『我希望那时有人接住她。但我不能要求你改写那一天。我想知道的是，我们今天还能接住谁。』两港同意先把建设重点做成实际安排。三支船队仍在安全泊位等待，下一步由你准备。",
        choices: [
          {
            id: "capacity",
            name: "公开接待与轮班清单",
            detail: "额外 6 份样本。开放三种永久建设方向。",
            samples: 6,
          },
          {
            id: "listen",
            name: "先记录每支船队的需要",
            detail: "额外 6 份样本。开放三种永久建设方向。",
            samples: 6,
          },
          {
            id: "source",
            name: "保存原始离港记录",
            detail: "额外 6 份样本。开放三种永久建设方向。",
            samples: 6,
          },
        ],
      },
      "tide-record": {
        title: "有些窗口会再打开",
        continuity: {
          story: "council-log",
          choices: {
            capacity: "两港公开的清单，给每次观测留出了可以接班的人手。",
            listen:
              "等待船队的需求记录提醒大家：确认窗口时，也要确认到达后的补给。",
            source: "保存原始记录的做法，让这次观测仍能追溯每个数据来源。",
          },
        },
        text: "旧观测站失去了数年的航路记录，苇的育种档案却每天记下光照变化。植物经历过的明暗补齐了观测空白。归航核对两份原始资料，发现静潮由多组周期叠加而成；旧网只保存灾难后的短期记录，把所有失联航段标成永久不可用。有些窗口会短暂重开，有些依然不能通过。你们让探针实际往返，只把已经验证的窗口交给船长，并为每段航路标出观察员、交接点和备用泊位。祁岳说：『记录能让别人复核，我才敢交给下一班。』苇留下的是旧录音与植物，新的核验由仍在这里的人完成。",
        choices: [
          {
            id: "crosscheck",
            name: "让两港独立复核",
            detail: "额外 8 份样本。开放分段接续演练。",
            samples: 8,
          },
          {
            id: "light-record",
            name: "保留植物与光照原始记录",
            detail: "温室集光阵升 1 级；满级转为 8 份样本。",
            module: "solar",
            overflowSamples: 8,
          },
          {
            id: "fallback",
            name: "先标出安全等待泊位",
            detail: "额外获得 180 秒产量的星尘。开放分段接续演练。",
            dustSeconds: 180,
          },
        ],
      },
      "handoff-plan": {
        title: "把承诺交给下一班",
        continuity: {
          story: "tide-record",
          choices: {
            crosscheck: "两港的独立复核都已经签名；任何一方都可以提出暂停。",
            "light-record":
              "光照与植物记录留在观测台旁，新来的园艺工也能读懂它们。",
            fallback: "备用泊位先写进交接表，探针每到一站都确认可以安全等待。",
          },
        },
        text: "探针按双向中继逐段往返，在每个交接点先确认观察结果、接班人和备用泊位。归航核验了整套方案：中央保存原始记录并发出警告，现场负责核对自己能看见的航段，任何一站都能暂停。祁岳要求出发前说明谁承担风险、谁来接班、什么情况停止，然后把自己的名字写进第一班名单。阿遥把名单读给等待的船长：『每一段我们都会重新确认。需要停下时，就在已经核验的泊位等。』旧守灯协议仍在运行，但两港已经备好一份可执行、可复核的替代方案。三支船队的正式救援将在第五章开始；现在的等待没有离线惩罚。",
        choices: [
          {
            id: "joint-watch",
            name: "共同签署第一班名单",
            detail: "额外 10 份样本。第四章完成，轮班安排永久归档。",
            samples: 10,
          },
          {
            id: "public-record",
            name: "把交接与暂停条件公开",
            detail: "惯性导航仪升 1 级；满级转为 8 份样本。第四章完成。",
            module: "nav",
            overflowSamples: 8,
          },
          {
            id: "backup",
            name: "再次核对备用泊位",
            detail: "额外获得 210 秒产量的星尘。第四章完成。",
            dustSeconds: 210,
          },
        ],
      },
    },
    CHARACTERS: [
      {
        id: "ayao",
        name: "阿遥",
        role: "灯塔九号通信员",
        story: "relay",
        text: "她收到了母亲禾留下的记录。医院船里没有幸存者；她把那份记忆带到仍然活着的人身边。",
      },
      {
        id: "wei",
        name: "苇",
        role: "已故园丁 · 录音与来信",
        story: "nursery",
        text: "他留下的种子重新发芽。档案中的话来自旧录音，新的来信由两地居民代为收藏。",
      },
      {
        id: "qiyue",
        name: "祁岳",
        role: "灯塔九号维护负责人",
        story: "observations",
        text: "曾因错误信标失去搭档。他需要可复核的航路，也愿意把经验教给能接班的人。",
      },
      {
        id: "home",
        name: "归航",
        role: "归航星港调度程序",
        story: "beacon",
        text: "旧认证曾让它关闭陌生入口。新的观测与交接记录，正成为它学习判断的依据。",
      },
    ],
    LETTERS: [
      {
        id: "relay-duty",
        from: "ayao",
        story: "relay-arrival",
        title: "中继里的下一班",
        text: "今天读回坐标的人，明天也能把记录交给别人。我把每段暂停的位置标在值班表上。灯不是只交给一个人，它也交给下一班。",
      },
      {
        id: "waiting-address",
        from: "qiyue",
        story: "berth-arrival",
        title: "暂停的船也有泊位",
        text: "我以前总想把每一段航程一次排完。今天我们确认窗口关闭，船队有了能安全等待的地址。等下一次打开时，我们重新问一遍：你准备好了么，我们接得住么。",
      },
      {
        id: "living-light",
        from: "ayao",
        story: "light-arrival",
        title: "灯后面的人",
        text: "最后一队回应的时候，我想起禾。过去那一天没有改变，但今天有人抵达，有人问水，有人开始下一班。我想给他们留一张能坐下来的椅子。",
      },
      {
        id: "shared-protocol",
        from: "qiyue",
        story: "light-arrival",
        requiresProtocol: true,
        title: "我们共同签名的规则",
        text: "新守灯协议已经由两港和抵达船长确认。中央继续核验，现场有权暂停，下一班知道如何接替。等待名单清空了，接下来慢慢修船、补给，讨论我们要把这里建成什么样的家。",
      },
      {
        id: "today",
        from: "ayao",
        story: "council-log",
        title: "今天还能接住的人",
        text: "母亲的最后一天已经记在原始日志里。我把那份讯息交给档案，今天的值班名单交给还活着的人。我会接下一班，也会确认有人接我的班。——阿遥",
      },
      {
        id: "light-years",
        from: "wei",
        story: "tide-record",
        title: "多年光照记录",
        text: "第 412 次光照校正：幼苗在长时间阴影后仍能发新叶。原始时段见附表。——苇，旧育种记录。附注：两港观测员已用实际往返验证对应航段，植物记录作为复核资料保存。",
      },
      {
        id: "next-watch",
        from: "qiyue",
        story: "handoff-plan",
        title: "谁来接我的班",
        text: "出发前写清观察员、接班人和暂停条件。我已经签了第一班；下一班也签过以后，我们再把路线交出去。备用泊位始终保留，等待不算失败。——祁岳",
      },
      {
        id: "receipt",
        from: "ayao",
        story: "relay",
        title: "回执已经收到",
        text: "给归航星港：母亲的记录已经收好。我们隔着很长的静电说过话，如今终于可以留下回信的地址。——阿遥",
        continuity: {
          story: "hospital",
          choices: {
            scrap: "你保留的拆解登记，让我们认出了船体编号。",
            repair: "备用电源留下了母亲最后工作的离港日志。",
            preserve: "那份没有发出的平安讯息，如今终于有了收件人。",
          },
        },
      },
      {
        id: "shade",
        from: "wei",
        story: "nursery",
        title: "留给树荫的录音",
        text: "别把我的名字刻在墙上。种下它们，等别人来坐一坐。——苇，旧育种记录",
        continuity: {
          story: "garden",
          choices: {
            scrap: "旧设备回收清单里，仍能查到这一批种子的来处。",
            repair: "你修复的集光阵，给幼苗留下了第一束稳定的光。",
            preserve: "你带回的幼苗，如今已经有了同伴。",
          },
        },
      },
      {
        id: "handoff",
        from: "qiyue",
        story: "observations",
        title: "我的那一份观测",
        text: "我一直留着那张合影。验证航线不会把失去的人带回来，但会让下一班人知道怎么回家。这份原始记录交给你，也请交给接你班的人。——祁岳",
      },
      {
        id: "proof",
        from: "home",
        story: "beacon",
        title: "新的判断依据",
        text: "归档：旧信标坐标失效。新入口包含独立观测、等待位置、求助频段。来船尚未登记，不等于来船没有求助。需要继续核对守灯协议。——归航",
      },
      {
        id: "first-watch",
        from: "ayao",
        story: "arrival",
        title: "第一班值守",
        text: "今天最后一艘船也靠港了。孩子们问，园丁会不会收到那些信。我说，我们把信读给新长的树。下一班我来守频道，你可以去休息。——阿遥",
      },
    ],
    NARRATIVE_SCENES: {
      awakening: {
        title: "本航次可以继续",
        location: "旧航站 · 最初的启动记录",
        lines: [
          {
            speaker: "航站记录",
            text: "接待大厅的屏幕裂着一道长缝，返航泊位栏里只有一个零。你扫描信标，攒够材料，把第一艘无人机缺失的机械臂装好。",
          },
          {
            speaker: "调度程序",
            text: "首批回收已入库。电源能够维持。本航次可以继续。",
          },
          { speaker: "你", text: "我叫你归航，可以吗？" },
          { speaker: "归航", text: "请确认：这是新的工作指令，还是接待目标？" },
          { speaker: "你", text: "暂时只是一个名字。先让这盏灯亮着。" },
        ],
      },
      hospital: {
        title: "留在手术灯下的名字",
        location: "医院船 · 留存记录，录制于十一年前",
        lines: [
          {
            speaker: "登船记录",
            text: "周期性的三声脉冲把你引进医院船。推床固定在地板上，通道没有脚步声。最后一盏手术灯还亮着，但船上没有幸存者。",
          },
          {
            speaker: "归航",
            text: "这不是实时求救。备用电源在重复广播旧记录，录制时间停在十一年前。",
          },
          {
            speaker: "禾 · 留存录音",
            text: "阿遥，别担心。今天还有人需要我。等这趟工作结束，我就回去。",
          },
          {
            speaker: "登船记录",
            text: "她对着镜头整理了一下头发。讯息没有发出，回执栏还是空的。你把发件人的名字从设备清单旁抄下来。",
          },
          {
            speaker: "你",
            text: "材料、电源、讯息，都有能带走的东西。船体编号和她最后工作的记录，也一起留下。",
          },
          {
            speaker: "归航",
            text: "编号与来源已登记。无论这次怎样回收，之后仍能沿这些线索寻找接收地址。",
          },
        ],
        responses: {
          scrap: [
            {
              speaker: "你",
              text: "拆解可用的船体，供给下一批设施。把编号、来源和那份未送达记录留在登记里。",
            },
            {
              speaker: "归航",
              text: "材料已经交接。拆解登记仍能追溯这条航线，回收清单里也保留了禾的名字。",
            },
          ],
          repair: [
            {
              speaker: "你",
              text: "修好备用电源，带回去继续供电。原始离港日志与来源一起保存。",
            },
            {
              speaker: "归航",
              text: "电源能够继续工作。日志里的通信频段仍然可查，那盏灯留下的方向没有被删掉。",
            },
          ],
          preserve: [
            {
              speaker: "你",
              text: "保存讯息和回执地址。不要把播放过，写成已经送达。",
            },
            {
              speaker: "归航",
              text: "状态仍为未送达，原始时间与来源保留。等我们有能力通信，再寻找真正的接收者。",
            },
          ],
        },
      },
      garden: {
        title: "日出计入哪一项",
        location: "失落温室 · 苇留下的培育记录",
        lines: [
          {
            speaker: "温室记录",
            text: "日历停在很久以前，旧主人已经离去。玻璃后仍有一株幼苗，培育箱保存着园艺员苇的最后一页记录。",
          },
          {
            speaker: "苇 · 留存录音",
            text: "如果有人读到这里，请替我们给这株幼苗一次日出。",
          },
          {
            speaker: "归航",
            text: "光照设备可回收，阵列也有修复可能。培育坐标、影像与照料记录能够另存。",
          },
          {
            speaker: "你",
            text: "你一直在算下个航次的产量。日出能够计入什么？",
          },
          { speaker: "归航", text: "目前没有对应项目。" },
          {
            speaker: "你",
            text: "那就在星港窗前留一个位置。幼苗、影像，或者下一位照料者的地址，总有一样能放在那里。",
          },
        ],
        responses: {
          scrap: [
            {
              speaker: "你",
              text: "回收光照设备，让材料支持新的设施。设备序号、培育记录和原地坐标单独归档。",
            },
            {
              speaker: "归航",
              text: "回收物已经交接。设备可以离开旧温室，里面的记录仍能替下一批种子找到来源。",
            },
          ],
          repair: [
            {
              speaker: "你",
              text: "重新点亮温室。把新的发芽记录沿星港频段送回来。",
            },
            {
              speaker: "归航",
              text: "光照恢复，培育地址保留。窗前会存下它的影像，灯按植物需要的时段亮起。",
            },
          ],
          preserve: [
            {
              speaker: "你",
              text: "带着幼苗启航。她的名字和照料记录一起走，不把一个生命写成无名的货物。",
            },
            {
              speaker: "归航",
              text: "幼苗已登记。窗前的位置留给它，苇的托付由下一位照料者继续。",
            },
          ],
        },
      },
      relay: {
        title: "真正的接收者",
        location: "漂泊通信带 · 与灯塔九号的首次交接",
        lines: [
          {
            speaker: "中继记录",
            text: "储存器里挤着多年无人领取的回执，状态栏反复闪过『目的地未认证』。你交出新的星港地址，让回信有一条能返回的路。",
          },
          {
            speaker: "阿遥",
            text: "这里是灯塔九号。我母亲在那艘船上。请你再念一次编号。",
          },
          {
            speaker: "你",
            text: "医院船上没有幸存者。手术灯仍在亮着，备用电源护着她没有发出的讯息。我会把当时带走或留下的东西，连同来源一起告诉你。",
          },
          {
            speaker: "阿遥",
            text: "谢谢你告诉我她最后做了什么。我现在知道，该给谁写下一封信了。离港资料可以核验；私人留言怎样展示，由我们家属确认。",
          },
          {
            speaker: "归航",
            text: "这次回应是实时的，来自仍有居民的灯塔九号。未登记的地址，不等于没有接收者。",
          },
          {
            speaker: "阿遥",
            text: "我没有让你把过去修好。我想知道，现在的航线还能不能通行。",
          },
        ],
        responses: {
          public: [
            {
              speaker: "你",
              text: "共享频段与核验过的离港资料。私人讯息保留来源，由家属决定展示方式。",
            },
            {
              speaker: "阿遥",
              text: "收到。现在写出的下一封信，有可以返回的地址了。",
            },
          ],
          power: [
            {
              speaker: "你",
              text: "先接续阵列的电源，让下一班人不必从断线开始。",
            },
            {
              speaker: "阿遥",
              text: "这次我听清了。等共鸣中继建成，我们就能把交接留给下一班。",
            },
          ],
          salvage: [
            { speaker: "你", text: "回收闲置的外壳，通信核心继续留在航线上。" },
            {
              speaker: "归航",
              text: "外壳可以成为材料，接收者的地址与通信核心仍然保留。",
            },
          ],
        },
      },
      nursery: {
        title: "等别人来坐一坐",
        location: "失重种子库 · 培育与照料记录",
        lines: [
          {
            speaker: "入库记录",
            text: "惯性导航仪把旋转的舱门稳在视野里。旧温室留下的来源记录完成核对，门后不是燃料，而是数千个休眠的种子盒。",
          },
          {
            speaker: "苇 · 留存录音",
            text: "别把我的名字刻在墙上。种下它们，等别人来坐一坐。",
          },
          {
            speaker: "阿遥",
            text: "我发来一张食堂的照片。桌上放的是纸剪的花。我们有人手，也有人会照顾植物，唯独缺少能够种植的地方。",
          },
          {
            speaker: "归航",
            text: "种子、光照阵列和闲置培育机械，都能支持后续育种。未带走的种子继续保存在恒温箱里。",
          },
          {
            speaker: "你",
            text: "先让培育记录和照料者接上。以后来这里的人，也应该有地方坐一会儿。",
          },
        ],
        responses: {
          seeds: [
            {
              speaker: "你",
              text: "把种子和培育记录一起带回星港。先知道怎样照顾它们，再安排下一批种植。",
            },
            {
              speaker: "阿遥",
              text: "灯塔九号会整理照料人员名单。我们能把这件事一起做下去。",
            },
          ],
          light: [
            {
              speaker: "你",
              text: "接续旧库的光照阵列，把培育需要的光带回去。种子的来源继续归档。",
            },
            {
              speaker: "归航",
              text: "光照记录随阵列交接。永久育种舱建成后，照料不会只依赖一趟船。",
            },
          ],
          tools: [
            {
              speaker: "你",
              text: "回收闲置培育机械，供给育种设施。种子留在恒温箱，来源与取用地址不变。",
            },
            {
              speaker: "阿遥",
              text: "有地址，我们就能安排下一批人去取。材料先把种植的地方建起来。",
            },
          ],
        },
      },
      horizon: {
        title: "另一端也有人",
        location: "黎明边界 · 灯塔九号观测窗",
        echoes: [
          {
            story: "relay",
            choices: {
              public:
                "共享的频段让这次抵达能够提前通知居民，核验记录与家属的私人留言分别保管。",
              power:
                "接续过电源的中继把你的抵达消息送到另一端，下一班通信员也能继续使用。",
              salvage:
                "旧中继外壳已经化作新的设施，留在航线上的通信核心仍在替两地传信。",
            },
          },
          {
            story: "nursery",
            choices: {
              seeds:
                "阿遥已经列出能读培育记录的照料者，种子不必只由你一个人看护。",
              light:
                "灯塔九号的园艺员核对了光照阵列的时段，等待育种舱接上照料。",
              tools:
                "培育机械有了新的用途，恒温箱里的种子仍有可以再次取用的地址。",
            },
          },
        ],
        lines: [
          {
            speaker: "观测记录",
            text: "升级后的残骸透镜从恒星噪声里辨认出灯塔九号。航站一半的舷窗是黑的，居民轮流停机，维持另一半区域的供暖。",
          },
          { speaker: "阿遥", text: "你不是来取走最后一点东西的，对吗？" },
          {
            speaker: "你",
            text: "这是星港、中继和种子库的坐标。那边有泊位，有正在生长的东西。我们先确认每一段怎样通行。",
          },
          {
            speaker: "归航",
            text: "地图已连接两座航站。一端有人居住，另一端能够接待；航线第一次不再以残骸为终点。",
          },
          {
            speaker: "阿遥",
            text: "先邀请，先校验，或者先筹集共同建设的物资，都可以从这条路开始。别把任何一件事留给一个人一直做。",
          },
        ],
        responses: {
          welcome: [
            {
              speaker: "你",
              text: "先向漂泊者发出邀请。邀请会写明联络频段，新的航路仍需逐段核验。",
            },
            {
              speaker: "阿遥",
              text: "我会回答他们。邀请需要一条真正能走的路，也需要下一班接待的人。",
            },
          ],
          archive: [
            {
              speaker: "你",
              text: "先校验安全航线。原始位置、时间与判断依据都留给下一班复核。",
            },
            {
              speaker: "归航",
              text: "未确认的路段不会标成安全。抵达与暂停，都有能够追查的依据。",
            },
          ],
          supply: [
            {
              speaker: "你",
              text: "先筹集共同建设的物资。两地一起承担这条航线的准备。",
            },
            {
              speaker: "阿遥",
              text: "我们会清点接待与供暖能力，让承诺有真正能交出去的东西。",
            },
          ],
        },
      },
      "port-lit": {
        title: "先留着",
        location: "第一章章末 · 归航星港",
        lines: [
          {
            speaker: "泊位记录",
            text: "最后一盏泊位灯从暗处亮起来。接待屏幕终于能够登记返航，名单上却仍然只有你的船。",
          },
          {
            speaker: "归航",
            text: "空泊位可以暂时关闭，以节约照明能源。是否执行？",
          },
          { speaker: "你", text: "先留着。" },
          {
            speaker: "归航",
            text: "泊位保留。星港已有通信地址，下一段回信可以沿这里返回。",
          },
        ],
      },
      "relay-built": {
        title: "收到，归航星港",
        location: "永久建设 · 共鸣中继",
        lines: [
          {
            speaker: "建设记录",
            text: "共鸣中继接上电源，两地同时核对呼叫与回执。静电退下去，声音第一次不需要靠猜。",
          },
          { speaker: "阿遥", text: "收到，归航星港。这里是灯塔九号。" },
          {
            speaker: "归航",
            text: "双向回应已核验。通信地址留在交接记录里，不只属于这次航行的人。",
          },
        ],
      },
      "nursery-built": {
        title: "下一个春天",
        location: "永久建设 · 育种舱",
        lines: [
          {
            speaker: "培育记录",
            text: "第一个芽顶开培养层。照料记录、取用地址与种子的名字放在同一份档案里。",
          },
          { speaker: "归航", text: "新的培育项目已经建立。请填写名称。" },
          { speaker: "你", text: "下一个春天。以后来这里的人，也可以继续写。" },
          {
            speaker: "阿遥",
            text: "我们的照料者会接下一班。窗前的椅子，也记在需要的东西里。",
          },
        ],
      },
      "lighthouse-built": {
        title: "归航地址已确认",
        location: "第二章章末 · 远航灯塔",
        echoes: [
          {
            story: "horizon",
            choices: {
              welcome:
                "启用记录保留了向漂泊者的邀请，下一项工作是证明每一段都能走。",
              archive:
                "启用记录保留了独立校验的安排，原始观测会交给两地共同复核。",
              supply:
                "启用记录保留了共同建设的物资安排，下一次探测由两地一起准备。",
            },
          },
        ],
        lines: [
          {
            speaker: "灯塔记录",
            text: "远航灯塔亮起，另一端的航站也传来回应。两地之间已有一条可核验的路，往返工作开始排进交接表。",
          },
          { speaker: "阿遥", text: "今天的日志，我想写：归航地址已确认。" },
          {
            speaker: "归航",
            text: "地址确认。每次新派遣仍要核对路线与条件，灯亮着不等于所有航路都已经安全。",
          },
          {
            speaker: "你",
            text: "那就从下一段实际观测开始。把能回来的人，写进这张地图。",
          },
        ],
      },
    },
    MIDDLE_SCENES: {
      observations: {
        title: "先证明每一段都能回来",
        location: "白噪声海 · 无人探针观测记录",
        lines: [
          {
            speaker: "观测记录",
            text: "同一次回传里，惯性导航仪和中继读出的位置相差一个航段。两份记录的时间没有错，入口却不能同时成立。",
          },
          {
            speaker: "祁岳",
            text: "十一年前，我们也收到过一个明确的归航信标。我把它当成了已经核验的路。",
          },
          {
            speaker: "观测记录",
            text: "祁岳把补给队的合影放在观测台旁，指向其中一艘船。那艘船上是他的搭档，后来没有回来。",
          },
          {
            speaker: "你",
            text: "这次先让无人探针短程往返。把出发、抵达和返回的原始记录分开保存，不让船员替一张旧地图试路。",
          },
          {
            speaker: "归航",
            text: "实际往返已经完成核对。这里有能够短程通行的部分，旧入口坐标仍不能继续使用。",
          },
          {
            speaker: "阿遥",
            text: "我们发出去的邀请，也要写清哪些段已经验证，哪些地方还在等待。",
          },
          {
            speaker: "祁岳",
            text: "我把旧观测交给你。先证明每一段都能回来，再把它交给下一班。",
          },
        ],
        responses: {
          share: [
            {
              speaker: "你",
              text: "把两地的原始观测一起公开，保留时间和来源。下一班不需要相信某个人的结论，也能自己复核。",
            },
            {
              speaker: "祁岳",
              text: "我会把不同意见也留下。两边能够指出同一份记录里的问题，这条路才可以继续核验。",
            },
          ],
          verify: [
            {
              speaker: "你",
              text: "制作独立校验仪。导航仪和中继之外，再留一份能追溯的判断。",
            },
            {
              speaker: "归航",
              text: "校验记录已保存。设备给出新的证据，出发前仍要核对本段实际条件。",
            },
          ],
          recover: [
            {
              speaker: "你",
              text: "拆检失准的旧设备，回收可用材料。偏移、编号和拆检结果另外存档。",
            },
            {
              speaker: "祁岳",
              text: "设备拆下来以后，错误也有了可以查明的来源。不要把旧入口的问题一起抹掉。",
            },
          ],
        },
      },
      beacon: {
        title: "听见了，先留在那里",
        location: "失准信标 · 安全等待区求助频道",
        lines: [
          {
            speaker: "核验记录",
            text: "旧信标仍在广播多年以前的入口。固定偏移已经找到，求助频道里却传来一段近期的声音。",
          },
          { speaker: "来船船长", text: "我们换过三次求助频段。你们能听见吗？" },
          {
            speaker: "阿遥",
            text: "听见了。先留在那里。请读回你们现在的位置，不要按旧入口出发。",
          },
          {
            speaker: "来船船长",
            text: "碎石阴影后面，轨道暂时稳定。我们还有人能够值班，但不能再拿船试那个入口。",
          },
          {
            speaker: "归航",
            text: "等待位置已登记。下一段交接需要新的核验，收到求助不会自动生成离港许可。",
          },
          {
            speaker: "你",
            text: "先把信标、应急供给和补给点里的工作安排好。无论先做哪一项，你们的等待地址都保留。",
          },
        ],
        responses: {
          calibrate: [
            {
              speaker: "你",
              text: "先校准旧信标，把偏移前后的读数一起交给船长。下一段仍按新的实际观测核对。",
            },
            {
              speaker: "来船船长",
              text: "新的入口读数收到。我们先复核，等交接点回应后再出发。",
            },
          ],
          aid: [
            {
              speaker: "你",
              text: "先送出应急供给。把补给送到已登记的等待位置，不要求你们提前越过未确认的路。",
            },
            {
              speaker: "阿遥",
              text: "船员有余力接下一班了。等待期间的需要也会留在交接记录里。",
            },
          ],
          depot: [
            {
              speaker: "你",
              text: "先设无人补给点。取用、维护和下一次核验的位置都写进记录。",
            },
            {
              speaker: "来船船长",
              text: "补给地址收到。下一支来船也能知道在哪里等待，不必重新寻找一遍。",
            },
          ],
        },
      },
      arrival: {
        title: "先从我这一班开始",
        location: "归航星港 · 第一支船队入港交接",
        lines: [
          {
            speaker: "入港记录",
            text: "第一支船队沿核验过的短航段依次靠港。最后一艘船停稳，人数和接待位置完成核对，舱门里带来食物、工具与写给园丁苇的信。",
          },
          {
            speaker: "阿遥",
            text: "信放在育种舱吧。苇留下的是记录和植物，新的照料由我们继续。等下一批孩子来，可以在树荫下读。",
          },
          {
            speaker: "祁岳",
            text: "这班的观测时间、出发和接待都对上了。下次谁来负责交接？",
          },
          {
            speaker: "阿遥",
            text: "先从我这一班开始。下一班的名字也要一起写。",
          },
          {
            speaker: "来船船长",
            text: "远处的静电纹路在扩大，像十一年前的静潮。外面还有三支船队，没有跟我们一起进港。",
          },
          {
            speaker: "归航",
            text: "本次船队已安全抵达。旧守灯协议正在重新核对，等待名单上的另外三队仍在安全位置。",
          },
          {
            speaker: "你",
            text: "先把这一班能交出去的东西留下。再准备接下一批人，不让一次抵达变成最后一次回答。",
          },
        ],
        responses: {
          watch: [
            {
              speaker: "你",
              text: "一起签下值班表。每段观测和接待都留给下一位负责人。",
            },
            {
              speaker: "阿遥",
              text: "名单已交接。两港补给线可以继续运行，我也会把下一班需要的记录带去会议。",
            },
          ],
          letters: [
            {
              speaker: "你",
              text: "先把信带到育种舱。给它们留下来源，也给下一位来读信的人留一个位置。",
            },
            {
              speaker: "阿遥",
              text: "信已经放好。苇不会回来，但新来的居民能够继续照料这些植物，也能沿两港补给线往返。",
            },
          ],
          unload: [
            {
              speaker: "你",
              text: "一起卸下建设物资。先知道真正能交出去多少，再安排下一批接待。",
            },
            {
              speaker: "祁岳",
              text: "工具与物资已入库。两港补给线继续开放，会议会据此重算供暖和扩建能力。",
            },
          ],
        },
      },
      "council-log": {
        title: "这一栏的人，该去哪里",
        location: "两港会议 · 医院船原始离港日志",
        echoes: [
          {
            story: "hospital",
            choices: {
              scrap:
                "拆解清单仍保留医院船的编号与来源，原始离港记录能够对应到禾工作的那艘船。",
              repair:
                "修复备用电源时保存的离港日志与通信频段，成为这次两港共同核验的来源。",
              preserve:
                "禾的讯息仍保留原始时间与未送达状态，私人留言的展示由阿遥与家属确认。",
            },
          },
        ],
        lines: [
          {
            speaker: "会议记录",
            text: "三支等待的船队被旧守灯协议归入『无法确认接待』。名单有船名和需要，却没有能够前往的接待地址。",
          },
          { speaker: "你", text: "这一栏的人，应该把船开到哪里？" },
          {
            speaker: "归航",
            text: "旧协议没有给出地址。现有铺位、供暖与轮班能力需要重新核对。",
          },
          {
            speaker: "祁岳",
            text: "我不会把他们写成负担。可我们得说明，有多少人能够值下一班，哪些地方真正能够住下。",
          },
          {
            speaker: "离港日志 · 历史广播",
            text: "旧泊位关闭。医疗船应等待下一次认证窗口。",
          },
          {
            speaker: "会议记录",
            text: "十一年前的下一次窗口没有再来。禾继续照顾伤员，把没有发出的平安讯息留在备用电源里。阿遥关掉日志，到育种舱坐了一会儿，然后回到会议桌旁。",
          },
          {
            speaker: "阿遥",
            text: "我希望那时有人接住她。但我不能要求你替她改写那一天。我想知道的是，我们今天还能接住谁。",
          },
          {
            speaker: "你",
            text: "把承诺拆成实际工作。接待、生态和档案都有人负责，再决定先把哪一项建设起来。",
          },
        ],
        responses: {
          capacity: [
            {
              speaker: "你",
              text: "先公开铺位、供暖与轮班清单。能接住多少人，由实际安排说明。",
            },
            {
              speaker: "祁岳",
              text: "清单已交给两港复核。接待、生态与档案三种建设方向都留在会议里，下一步由你安排。",
            },
          ],
          listen: [
            {
              speaker: "你",
              text: "先听每支船队现在需要什么。把等待位置、照护和补给分别记下来。",
            },
            {
              speaker: "阿遥",
              text: "三队的需要已记录。他们仍在安全泊位，接待、生态与档案都可以成为下一项实际建设。",
            },
          ],
          source: [
            {
              speaker: "你",
              text: "先保存原始离港记录。留下来源与时间，不让一次关闭只剩下一句没有依据的结论。",
            },
            {
              speaker: "归航",
              text: "原始记录已归档。三种建设方向保持开放，新的接待安排将依据可核验的资料制定。",
            },
          ],
        },
      },
      "tide-record": {
        title: "植物记住了那些明暗",
        location: "旧观测站 · 光照与航路资料交叉核验",
        echoes: [
          {
            story: "garden",
            choices: {
              scrap:
                "温室设备序号、培育记录与原地坐标仍在档案里，回收过的设备也能追溯当时的光照来源。",
              repair:
                "重新点亮温室后回传的发芽与光照记录，接续了苇留下的早期培育档案。",
              preserve:
                "随船幼苗的具名照料记录，与苇留下的种子库资料一起进入核验。",
            },
          },
        ],
        lines: [
          {
            speaker: "观测站记录",
            text: "航路档案缺失了数年，苇的培育表却保留着每天的光照变化。两地居民把植物经历过的明暗，与旧观测的原始时间逐项对照。",
          },
          {
            speaker: "阿遥",
            text: "苇当时只是想让植物长好。这些记录今天也能帮助另一批人找到路。",
          },
          {
            speaker: "归航",
            text: "资料核对完成。静潮由多组周期叠加，旧网只保存了灾难后的短期观测，不能据此认定每个失联航段永远不可用。",
          },
          {
            speaker: "你",
            text: "哪些窗口会再打开，就让探针实际往返。没有验证的部分继续保留原状，不把希望填进坐标。",
          },
          {
            speaker: "观测站记录",
            text: "部分短窗口完成往返核验，另一些航段仍然不能通过。每段可用路线旁都标出了观察员、交接点和安全等待的位置。",
          },
          {
            speaker: "祁岳",
            text: "别人能复核这些记录，我才敢交给下一班。需要停下时，也得知道停在哪里。",
          },
        ],
        responses: {
          crosscheck: [
            {
              speaker: "你",
              text: "让两港分别复核。把不同意见、签名与暂停条件一起留给下一班。",
            },
            {
              speaker: "祁岳",
              text: "双方记录已保存。任何一方发现条件不符，都能够提出暂停。",
            },
          ],
          "light-record": [
            {
              speaker: "你",
              text: "保留植物与光照的原始资料。让新的园艺工也能看懂这些判断怎样得来。",
            },
            {
              speaker: "阿遥",
              text: "培育与观测记录放在一起。苇留下的是历史资料，新的核验由现在的人继续。",
            },
          ],
          fallback: [
            {
              speaker: "你",
              text: "先标出安全等待泊位。出发前就知道下一段关闭时能到哪里停下。",
            },
            {
              speaker: "归航",
              text: "等待地址已写入交接表。窗口关闭会触发暂停，不会把等待改写成失败。",
            },
          ],
        },
      },
      "handoff-plan": {
        title: "谁承担，谁接班，何时暂停",
        location: "双向中继 · 无人探针分段接续演练",
        lines: [
          {
            speaker: "演练记录",
            text: "探针在每个交接点读回窗口、接班人和备用泊位。两地按同一份暂停条件逐站核对，出发与返回分别留下记录。",
          },
          {
            speaker: "归航",
            text: "新方案完成核验。中央保存原始资料并预警，现场核对自己能够看见的航段。任何一站都能提出暂停。",
          },
          {
            speaker: "祁岳",
            text: "出发前说明三件事：谁承担这段风险，谁能来接班，什么情况停止。我的名字可以放在第一班里。",
          },
          {
            speaker: "阿遥",
            text: "我会把名单读给每位船长。需要停下时，就在已核验的泊位等，下一段重新确认。",
          },
          {
            speaker: "你",
            text: "让承诺有能交出去的记录。你们也能把这班工作留给别人，而不必一直守在同一个位置。",
          },
          {
            speaker: "归航",
            text: "旧守灯协议仍在运行，替代方案已经备好。等待名单仍有三队；正式救援需要下一章逐队安排供电和出发确认。",
          },
        ],
        responses: {
          "joint-watch": [
            {
              speaker: "你",
              text: "共同签下第一班名单。每个人的工作和接班方式一起保存。",
            },
            {
              speaker: "阿遥",
              text: "名单已交接。三队还在安全等待位置，下一次工作从实际供电与逐队确认开始。",
            },
          ],
          "public-record": [
            {
              speaker: "你",
              text: "公开每个交接点与暂停条件。让船长也能核对自己的出发依据。",
            },
            {
              speaker: "归航",
              text: "交接记录已保存。中央的核验不替代船长与接待点的应答，正式救援仍等待新的确认。",
            },
          ],
          backup: [
            {
              speaker: "你",
              text: "再核对一遍备用泊位，把地址与备用电源的交接写清楚。",
            },
            {
              speaker: "祁岳",
              text: "备用安排已归档。出现暂停时能留在安全位置，供电与三队的实际出发将在下一步分别安排。",
            },
          ],
        },
      },
      "port-reception-built": {
        title: "一个床位，不只是一张床",
        location: "港务建设 · 接待扩容",
        lines: [
          {
            speaker: "建设记录",
            text: "备用泊位与轮班宿舍建成。祁岳把铺位、供暖、照护和接班人分别登记，空栏也保留给下一班检查。",
          },
          {
            speaker: "祁岳",
            text: "一张床不是完整的接待。灯谁开，坏了谁修，前一班睡下以后谁来回答，都得写出来。",
          },
          {
            speaker: "阿遥",
            text: "灯塔九号也会核对自己的名单。来船抵达前，两端都要确认真正能交接的容量。",
          },
          {
            speaker: "归航",
            text: "接待扩容已生效。建设支持后续航程，不能代替每队自己的出发与接待确认。",
          },
        ],
      },
      "port-ecology-built": {
        title: "植物也需要休息的那一班",
        location: "港务建设 · 生态补给",
        lines: [
          {
            speaker: "建设记录",
            text: "育种补给区建成，两地居民核对种子来源、取用与培育时段。新来船上的园艺工接过记录，保留植物休息的光照安排。",
          },
          {
            speaker: "阿遥",
            text: "补给能够继续，也要有人记得什么时段让灯暗下来。照料不是让每一盏灯一直亮着。",
          },
          {
            speaker: "你",
            text: "把取用与照料放在同一张表里。下一批人来到这里，也能知道怎样继续。",
          },
          {
            speaker: "归航",
            text: "生态补给已生效。培育与来源记录保留，三队的实际救援仍需要单独核验。",
          },
        ],
      },
      "port-archive-built": {
        title: "给下一班留下判断的依据",
        location: "港务建设 · 档案校准",
        lines: [
          {
            speaker: "建设记录",
            text: "独立观测档案台建成。归航保存原始数据与两港的签名副本，每段路线旁都标明来源、等待位置和暂停条件。",
          },
          {
            speaker: "祁岳",
            text: "留给下一班的要有判断依据。读完记录，他们能够指出哪里还不能走，而不只是重复我们的结论。",
          },
          {
            speaker: "你",
            text: "把关闭窗口的记录也留下。知道什么时候暂停，和知道什么时候出发，一样需要证据。",
          },
          {
            speaker: "归航",
            text: "档案校准已生效。旧记录可以复核，每队正式出发时仍需新的窗口和接待应答。",
          },
        ],
      },
    },
    ARCHIVE_CHAPTERS: [
      { number: 1, title: "最后一盏灯", stories: ["hospital", "garden"], milestones: ["awakening", "port-lit"] },
      { number: 2, title: "远航星图", stories: ["relay", "nursery", "horizon"], milestones: ["relay-built", "nursery-built", "lighthouse-built"] },
      { number: 3, title: "白噪声海", stories: ["observations", "beacon", "arrival"], milestones: [] },
      { number: 4, title: "谁的归航权", stories: ["council-log", "tide-record", "handoff-plan"], milestones: ["port-reception-built", "port-ecology-built", "port-archive-built"] },
      { number: 5, title: "没有唯一灯塔", stories: ["relay-arrival", "berth-arrival", "light-arrival"], milestones: ["rescue-power", "backup-berth", "keeper-signed"] },
      { number: 6, title: "给未来一个地址", stories: [], milestones: ["future-meeting", "epilogue-ayao", "epilogue-qiyue", "epilogue-wei", "ending-city", "ending-watch", "ending-voyage"] },
    ],
    LATE_SCENES: {
      "rescue-power": {
        title: "把灯交给下一班",
        location: "第五章 · 已确认的救援供电记录",
        lines: [
          { speaker: "维修员", text: "中继的用电表已经重算。旧设备各自需要多少电、什么时候停下来，都会交给下一班。" },
          { speaker: "祁岳", text: "把改动的设备和不动的设备都列清楚。接待区的供暖、居民的住处、原始观测记录，已经有人逐项核对。" },
          { speaker: "阿遥", text: "我把供电安排带到中继。换班的人看过同一份表，知道哪盏灯该在什么时候亮。" },
          { speaker: "归航", text: "供电方案已登记。每支船队仍需分别确认窗口、出发意愿与目的港接待。" },
        ],
      },
      "relay-arrival": {
        title: "每一段，都有人回应",
        location: "第五章 · 第一队归航通信",
        lines: [
          { speaker: "阿遥", text: "归航星港，这里是中继。观测员已经读回边界，我把窗口和暂停条件再发一遍。" },
          { speaker: "第一队船长", text: "本船收到。我们核对过等待地址，愿意在这个窗口出发。下一段若关闭，就停在标出的泊位。" },
          { speaker: "祁岳", text: "灯九接待端收到。铺位、供暖和接班人都在清单上，船到这里会有人接。" },
          { speaker: "归航", text: "三份应答分别留档。中央继续核验，现场可以按共同确认的条件暂停。" },
          { speaker: "第一队船长", text: "最后一艘已经停稳。我们带来的工具可以先卸到接待区，再留一位船员和下一班一起核对。" },
          { speaker: "阿遥", text: "收到。第二队那一段窗口关闭了，我们先把他们安置到备用泊位，再重新看下一段。" },
        ],
        responses: {
          watch: [
            { speaker: "你", text: "把这次应答和暂停条件一起交给下一班。" },
            { speaker: "阿遥", text: "已经交到接班人的手上。他们会重新询问下一队，不会把这队的同意抄过去。" },
          ],
          captains: [
            { speaker: "你", text: "请抵达船长和我们一起核对下一段记录。" },
            { speaker: "第一队船长", text: "我带着本船的原始航段来。设备有偏差的地方，也会写在旁边。" },
          ],
          supply: [
            { speaker: "你", text: "先让需要照护的人坐下来，把补给送到接待端。" },
            { speaker: "祁岳", text: "接待员已经分好工作。下一队收到的地址，会写清补水和照护在哪里。" },
          ],
        },
      },
      "backup-berth": {
        title: "暂停时，也有人接班",
        location: "第五章 · 已确认的备用泊位与轮班记录",
        lines: [
          { speaker: "第二队船长", text: "我们停在你们给出的泊位。现在的窗口已经关闭，船上愿意等下一次核验。" },
          { speaker: "阿遥", text: "收到。我和值班组在中继，补给位置和接班人的频道都已经发给你。" },
          { speaker: "祁岳", text: "灯九会保留接待安排。新的窗口出现后，我们重新确认，不沿用上一队的应答。" },
          { speaker: "归航", text: "等待地址与负责人已登记。名单上的船队持续保留，下一步由你手动接续。" },
        ],
      },
      "berth-arrival": {
        title: "等待也有一个地址",
        location: "第五章 · 第二队归航通信",
        lines: [
          { speaker: "阿遥", text: "第二队，中继读到了新的短窗口。先核对它的边界，上一段关闭的记录仍保留。" },
          { speaker: "第二队船长", text: "边界读回一致。本船准备完毕，确认沿这段短线出发。" },
          { speaker: "祁岳", text: "灯九核对完毕。泊位和照护班都能接替，请在最后一个交接点再读回一次地址。" },
          { speaker: "第二队船长", text: "最后一条船已经进港。等着的时候，我们知道补给在哪，也知道下一次应该联系谁。" },
          { speaker: "归航", text: "关闭、等待和重新出发分别归档。第二队安全抵达。" },
          { speaker: "阿遥", text: "第三队的通信器坏了。导航仪看得到它，下一步还要等他们自己的回应。" },
        ],
        responses: {
          address: [
            { speaker: "你", text: "把核验过的备用地址交给沿线航站。" },
            { speaker: "第二队船长", text: "请把联系频道也留下。后来的人在那里等待时，能知道有人会回答。" },
          ],
          care: [
            { speaker: "你", text: "先把下一班照护排好，再接最后一队。" },
            { speaker: "祁岳", text: "照护班已经完成交接。我们会在目的港应答前，再检查一遍接待能力。" },
          ],
          pause: [
            { speaker: "你", text: "把窗口关闭时的原始观测一并保留。" },
            { speaker: "归航", text: "记录附有来源与核验边界。下一班可以据此判断什么时候需要暂停。" },
          ],
        },
      },
      "light-arrival": {
        title: "先来坐一会儿",
        location: "第五章 · 第三队归航通信",
        echoes: [
          { story: "hospital", choices: {
            scrap: "禾留下的船体编号仍在拆解记录里。这一次，灯后的船员自己回应了交接请求。",
            repair: "中继的备用电源来自当年修复过的设备。阿遥等待眼前船队的确认，母亲的旧录音保留原来的时间。",
            preserve: "禾的平安讯息仍由家属确认保存。眼前的三声灯光，是活着的船员此时发来的回应。",
          } },
        ],
        lines: [
          { speaker: "归航", text: "导航仪确认第三队的轨道。通信器没有应答，需要继续等待现场确认。" },
          { speaker: "你", text: "保持距离，按约定发三声短脉冲。让他们准备好以后再回答。" },
          { speaker: "航路记录", text: "远处的信号灯亮了三下。观测员读回窗口，船长用灯光确认，灯九回应接待地址。" },
          { speaker: "祁岳", text: "最后一艘停稳了。接待区已经交班，修船和补水都有负责人。" },
          { speaker: "来船的孩子", text: "这里能把水壶装满吗？" },
          { speaker: "阿遥", text: "能。先来坐一会儿。" },
          { speaker: "归航", text: "等待名单上的三队安全抵达。共同协议仍需由两港居民和船长核对签署。" },
        ],
        responses: {
          water: [
            { speaker: "你", text: "把水和座位准备好，今天值班的人也轮流休息。" },
            { speaker: "阿遥", text: "第一杯水已经递过去了。来接班的人会知道这里还剩多少物资。" },
          ],
          signals: [
            { speaker: "你", text: "把三声灯光的约定留给船长和交接点。" },
            { speaker: "第三队船长", text: "我会带着这份记录。通信器坏了以后，我们仍然有办法明确回答。" },
          ],
          repair: [
            { speaker: "你", text: "安排修船、补给和轮班，让救援在这里交完。" },
            { speaker: "祁岳", text: "维护表已经有人接过去。下一次接引，能够从这些核对过的记录开始。" },
          ],
        },
      },
      "keeper-signed": {
        title: "每段航路都有负责人",
        location: "第五章 · 共同守灯协议会议",
        lines: [
          { speaker: "祁岳", text: "观测员确认窗口，船长确认出发，目的港确认接待。哪一方还没有准备好，都能提出暂停。" },
          { speaker: "第一队船长", text: "请留下每次暂停的理由和等待地址。后来接班的人也能核查。" },
          { speaker: "阿遥", text: "通信中断时，现场照共同约定等待。重新联络后，再把三份应答逐项问一遍。" },
          { speaker: "归航", text: "中央保存原始资料，继续核验与预警。失联不作为同意记录。" },
          { speaker: "你", text: "把两港、船长和轮班人员的名字写在各自的责任旁边，让下一班能接着维护。" },
          { speaker: "会议记录", text: "三队的完整交接已送达会议。签署仍由玩家手动确认，阅读会议通信不会签署协议。" },
        ],
      },
      "future-meeting": {
        title: "没有被警报打断的会议",
        location: "第六章 · 共同交接",
        lines: [
          { speaker: "阿遥", text: "今天的会议没有紧急呼叫。接待频道有下一班守着，我可以把自己的交接说完。" },
          { speaker: "祁岳", text: "维护表有人试着独立走过一遍。我的名字留在观测班里，其他工作也有接替的人。" },
          { speaker: "园丁", text: "种苗可以分株了。留下和带走的每一份，都能附上来源和照料地址。" },
          { speaker: "归航", text: "三份居民交接等待记录。之后由你阅读各项提案，明确确认星港的未来。" },
        ],
      },
      "epilogue-ayao": {
        title: "阿遥 · 从等待到回应",
        location: "第六章 · 通信员的交接",
        lines: [
          { speaker: "阿遥", text: "我把接收器从独立求助频段上拆下来了。母亲的留言有原始时间和来源，家属确认的副本留在档案里。" },
          { speaker: "你", text: "接收器以后放在哪里？" },
          { speaker: "阿遥", text: "放在家里。我会留着它，也会去上通信员的课。今天频道另一头的人，还在等我们回答。" },
          { speaker: "归航", text: "禾的声音属于历史录音。阿遥的通信训练和下一班接待，是现在的安排。" },
        ],
      },
      "epilogue-qiyue": {
        title: "祁岳 · 可以交出去的班表",
        location: "第六章 · 维护员的交接",
        lines: [
          { speaker: "祁岳", text: "这张表由别人按顺序核对过了。原始观测、暂停条件、备用联系点，都能找到。" },
          { speaker: "接班维护员", text: "供暖和接待端已经签完。我知道哪一项需要再问你，也知道哪些可以自己处理。" },
          { speaker: "祁岳", text: "我还会为新的航段做观测。我希望不值班的时候，也有人能把船安全接回来。" },
          { speaker: "你", text: "这一班交给他们。下一次需要核验时，我们再一起看新的记录。" },
        ],
      },
      "epilogue-wei": {
        title: "苇 · 两个地址的春天",
        location: "第六章 · 种苗与照料者的交接",
        lines: [
          { speaker: "园丁", text: "第一批分株已经登记。留在星港的和送出去的，都写上苇的名字、来源和照料地址。" },
          { speaker: "你", text: "窗前也能坐人了。" },
          { speaker: "园丁", text: "椅子昨天搬进来了。交班以后可以坐一会儿，灯会照着植物需要的时段亮。" },
          { speaker: "航路记录", text: "苇的旧留言仍保留原来的来源与时间。幼苗的后代由新的照料者接手。" },
        ],
      },
      "ending-city": {
        title: "归航之城 · 下一班先回答",
        location: "第六章 · 归航之城尾声",
        lines: [
          { speaker: "阿遥", text: "这是今天的最后一份交接。下一班已经读过容量、窗口和暂停条件。" },
          { speaker: "你", text: "那我先到窗前坐一会儿。" },
          { speaker: "归航", text: "下班指令已确认。三号泊位收到来船的交接请求。" },
          { speaker: "接班通信员", text: "这里是归航星港。请报告位置，我们会与你确认下一段航路。" },
          { speaker: "航路记录", text: "你还没有起身，另一个人已经接起频道。窗前的灯按植物需要的时段亮着。" },
        ],
      },
      "ending-watch": {
        title: "守望之港 · 为你保留交接时间",
        location: "第六章 · 守望之港尾声",
        lines: [
          { speaker: "接班维护员", text: "这一班的独立观测和检修已经核对。接待区确认了补水点与备用等待位置。" },
          { speaker: "祁岳", text: "收到，我把这次带回来的原始资料交给你们。" },
          { speaker: "接班通信员", text: "这里是归航星港。我们为你保留了交接时间。" },
          { speaker: "航路记录", text: "一年后的维护员能够独立接班。育种舱窗前换过椅子，桌上多了一封外地的培育报告。" },
        ],
      },
      "ending-voyage": {
        title: "携种远航 · 两个地址都有春天",
        location: "第六章 · 携种远航尾声",
        lines: [
          { speaker: "你", text: "这里是远航一号。地面复核完成，第一批实验苗已经发芽。" },
          { speaker: "阿遥 · 远程通信", text: "星港收到。接待区刚完成交班，新来的船正在补水，我把这段录音一起发给你。" },
          { speaker: "归航 · 船上副本", text: "种植站与星港分别保留照料记录。沿线的航路与补给状态持续核验。" },
          { speaker: "航路记录", text: "第二个生长季，土地上的树苗长出新叶。另一些后代仍在星港窗前，由留守的人照顾。" },
        ],
      },
    },
    EPILOGUE_INTRO: [
      "数周后，港务会议终于没有被紧急警报打断。人们知道异常潮汐仍可能回来，也知道什么时候暂停、在哪里等待，以及怎样重新核验航路。今天要决定的，不是谁独自守完下一班，而是谁能接过这座星港。",
      "一位新抵达的园丁带来了异地培育报告，勘察队也带回了探针核验的宜居轨道资料。接待、守望或远航，都有参与的人和可执行的安排。先听完三份交接，再共同选择星港的未来。没有隐藏善恶分数，过去的建设不会锁住任何结局。",
    ],
    EPILOGUE_HANDOFFS: [
      {
        id: "ayao",
        title: "阿遥 · 从等待到回应",
        paragraphs: [
          "阿遥把母亲禾的家用接收器从独立求助频段上拆下来。那段留言的来源与时间已经确认，经过家属同意，被放进居民能够查阅的档案里。禾没有回来；保存她的声音，不再意味着一直等一个不会抵达的回答。",
          "她报名参加下一季通信员训练，也开始教新来的孩子辨认交接信号。『我还会留着这台接收器。只是今天值班时，我想先回答正在找路的人。』",
        ],
        label: "记录阿遥的通信交接",
      },
      {
        id: "qiyue",
        title: "祁岳 · 可以交出去的班表",
        paragraphs: [
          "祁岳把维护计划铺在桌上：每一项检修都有下一位负责人，独立观测、原始资料和暂停条件放在同一张交接表上。另一个人按表核对了一遍，不需要叫醒他来解释。",
          "他仍然反对未经验证的远征，但愿意替新航路做观测。『我想要的不是所有船永远停在这里。我想要的是，我不在岗的时候，它们也能安全回来。』他把第一班交了出去。",
        ],
        label: "记录祁岳的维护交接",
      },
      {
        id: "wei",
        title: "苇 · 两个地址的春天",
        paragraphs: [
          "苇留下的幼苗已经能够分株。新抵达的园丁愿意带走一部分，也愿意留在这里教人培育；每一份都保留名字、来源和照料记录，不让赠送变成另一次失散。",
          "育种舱窗前真的摆上了椅子。苇没有回来，她写过的愿望却不再只是一行字：来接班的人可以坐一会儿，植物按自己的时段获得休息与光。种子后代可以留在星港，也可以去经过核验的新地方。",
        ],
        label: "记录种苗与照料者的交接",
      },
    ],
    ENDINGS: [
      {
        id: "city",
        title: "归航之城",
        proposal: "reception",
        summary:
          "开放的共同星港：公开容量、轮班与安全窗口，让每座航站参与航路规则。",
        paragraphs: [
          "你选择建立一座开放的共同星港。容量、轮班、安全窗口和暂停条件公开，由参与航站共同制定与维护。来船先与最近的交接点联系，再沿核验过的路段入港。",
          "资源仍然有限。没有空泊位时，接待员明确给出备用等待位置、补给办法和下一次联系时间。新的扩建与交易继续进行，归航地址不再依赖你一个人守着。",
          "第一次普通交班后，你坐到育种舱窗前。阿遥递来一杯水，问下一航次去哪里。你说，先把今天这一班交完。归航确认你已经下班，接待频道传来三号泊位的呼叫；你还没起身，另一个人已经回答。",
          "窗前的灯依照植物需要的时段亮起。医院船上的人没有回来，苇也没有回来，但有人坐在她希望有人坐下的地方。港务会议共同确认的文字留在屏幕上。",
        ],
        quote: "这里是归航星港。请报告位置，我们会与你确认下一段航路。",
      },
      {
        id: "watch",
        title: "守望之港",
        proposal: "archive",
        summary:
          "可靠的守望港：明确接待容量与审核，保护生态，为等待的船保留下一次交接。",
        paragraphs: [
          "你选择先建设一座可靠的守望港。祁岳完善独立审核，阿遥保证求助频道持续有人值班。未能立即入港的船，得到安全等待位置、补给安排和下一次交接时间。",
          "旧档案由居民与相关家属共同管理，重要航路资料另做公开副本。温室恢复的生态受到保护，增加接待量之前，先确认供暖、种植和人员交接能力。",
          "一年后，祁岳培养出的第二批维护员第一次独立值班。阿遥到另一座航站教通信课程，你带着新回收的设备入港。频道里有人准确报出泊位与补水点，程序顺畅地接过船上的工作记录。",
          "育种舱里的椅子已经重新摆过，桌上放着一封外地寄来的培育报告。这里在自己的能力范围内，稳定接住了越来越多的人。",
        ],
        quote: "这里是归航星港。我们为你保留了交接时间。",
      },
      {
        id: "voyage",
        title: "携种远航",
        proposal: "ecology",
        summary:
          "补给与培育基地：留守者继续接待，志愿远航队携带种子和档案前往探针核验的轨道。",
        paragraphs: [
          "你选择把星港建成长期补给与培育基地，再组织远航队前往探针已经验证、具备种植条件的行星轨道。沿线守望港继续运转，居民自由选择留守或出发，两地准备多份种子、技术资料与航路档案副本。",
          "阿遥留在中继调度新航线，祁岳带人继续检修星港。船队由受过培训的成员共同管理。你交接星港工作后，与愿意同行的人启航。归航的授权副本负责船上核验，主程序留在星港接待来船。",
          "抵达后，船队用地面测量再次确认探针资料，建立第一处安全站，先种实验苗，再逐步增加适合当地的品种。信标持续报告航路与补给状态。",
          "第二个生长季，树苗在土地里长出新叶。你站在自然光里把发芽记录传回星港，阿遥送来接待区的录音：有人为下一批来船补水、交班、安排休息。幼苗后代有的留在这里，有的仍在星港窗前。两个地址都有人照顾它们。",
        ],
        quote: "这里是远航一号。种植站已建立，归航坐标持续有效。",
      },
    ],
    EPILOGUE_LETTERS: [
      {
        id: "future-channel",
        from: "ayao",
        story: "light-arrival",
        requiresEnding: true,
        title: "下一季的通信课",
        text: "训练班的孩子今天第一次完整交班。母亲的接收器放在家里，留言和来源在档案里。我知道我失去了谁，也知道今天是谁在频道的另一头。——阿遥",
      },
      {
        id: "future-duty",
        from: "qiyue",
        story: "light-arrival",
        requiresEnding: true,
        title: "不需要叫醒我的维护表",
        text: "今天有人按班表接过检修。我仍会去做独立观测，但不必每夜把所有记录再检查一次。你出发或休息时，也不用担心这里突然没有人回答。——祁岳",
      },
      {
        id: "future-seed",
        from: "home",
        story: "light-arrival",
        requiresEnding: true,
        title: "具名的培育记录",
        text: "归档：苇的种苗后代已可分株，赠送批次附带来源与照料地址。窗前座椅已交付；值班人员能够休息。保存记录不替代离去的人，照料由活着的人继续。——归航",
      },
    ],
    PROJECTS: [
      {
        id: "relay",
        name: "共鸣中继",
        mission: "message",
        story: "relay",
        cores: 2,
        samples: 10,
        detail: "永久全舰队产量 ×1.05；开放失重种子库。",
        text: "共鸣中继接通。阿遥的声音第一次不再隔着长久的静电：『收到，归航星港。』",
      },
      {
        id: "nursery",
        name: "永久育种舱",
        mission: "seedbank",
        story: "nursery",
        cores: 3,
        samples: 14,
        detail: "每次成功探索永久多带回 1 份样本；开放黎明边界。",
        text: "第一批种子在育种舱里苏醒。这里开始生产的，除了星尘，还有下一个春天。",
      },
      {
        id: "lighthouse",
        name: "远航灯塔",
        mission: "horizon",
        story: "horizon",
        cores: 4,
        samples: 20,
        detail: "所有探索时间永久缩短 10%；第二章完成。",
        text: "远航灯塔亮起，另一端也传来回应。那些曾只属于一个人的归航坐标，成为了两座航站之间的路。第二章「远航星图」完成。",
      },
    ],
    HARBOR_NEEDS: [
  {
    "id": "food",
    "name": "食物与生态补给",
    "description": "用保有的试种样本和生产材料接续公共食堂的种植安排。",
    "mission": "garden",
    "dust": 6000,
    "samples": 3,
    "seconds": 120,
    "collection": "第一份食堂种植表",
    "letter": "新照料者把试种记录送进公共食堂。苇的原始档案保留来源，今天的餐桌由居民共同照料。",
    "from": "育种舱值班组"
  },
  {
    "id": "repair",
    "name": "维修设备",
    "description": "回收兼容接头，补齐公共工具柜；也可在港内生产替代件。",
    "mission": "belt",
    "dust": 8000,
    "samples": 2,
    "seconds": 150,
    "collection": "公共工具柜铭牌",
    "letter": "祁岳在工具柜贴上交班表：设备有编号，维护有人接班。",
    "from": "祁岳与维修员"
  },
  {
    "id": "energy",
    "name": "能源调配",
    "description": "把现有储能与生产材料交给轮班组，核对下一轮公共照明。",
    "mission": "belt",
    "dust": 10000,
    "samples": 2,
    "seconds": 180,
    "collection": "一盏公共走廊灯",
    "letter": "走廊的灯按共同排程亮起，夜班也能找到休息区。",
    "from": "能源轮班组"
  },
  {
    "id": "routes",
    "name": "航线维护",
    "description": "两港补给带回的观测，或港内生产的校准材料，都能支持航线检修。",
    "mission": "supply-run",
    "dust": 7000,
    "samples": 3,
    "seconds": 150,
    "collection": "手绘维护航图",
    "letter": "观察员在航图上标出新的交班点。停航条件仍由两端共同核验。",
    "from": "航路观察组"
  },
  {
    "id": "cargo",
    "name": "货运与回收",
    "description": "安排一次安全残骸回收，或生产所需构件后交付公共货架。",
    "mission": "belt",
    "dust": 9000,
    "samples": 2,
    "seconds": 150,
    "collection": "第一张公共货签",
    "letter": "回收物按来源和用途分开登记。公共货架留出了下一班的位置。",
    "from": "回收工班"
  },
  {
    "id": "reception",
    "name": "居民接待",
    "description": "准备安全等待位置、饮水设备与轮班用具；没有必须准时到达的约定。",
    "mission": "supply-run",
    "dust": 6000,
    "samples": 3,
    "seconds": 120,
    "collection": "一张窗前座椅卡",
    "letter": "一位新值班员把水放在窗前，另一位接起来船的频道。空位继续为后来的人保留。",
    "from": "接待值班组"
  },
  {
    "id": "comms",
    "name": "通信恢复",
    "description": "带回两港通信校对，或生产接口材料，更新公开交接频段。",
    "mission": "supply-run",
    "dust": 8000,
    "samples": 3,
    "seconds": 150,
    "collection": "共同频段回执",
    "letter": "阿遥收到学员写的第一份独立值班回执。禾的历史记录仍按家属确认的方式保存。",
    "from": "阿遥与通信班"
  }
],
    HARBOR_STAGE_DELIVERIES: [4, 14, 35],
    HARBOR_PROJECTS: [
  {
    "id": "public-berths",
    "name": "公共泊位",
    "pitch": "泊位多了，码头上一次能看到更多居民需求，接待也准备得更快。",
    "need": "reception",
    "dust": 15000,
    "samples": 5,
    "benefit": "1级起多显示1项需求。新接待计划的筹备时间每级缩短2.5%，最多7.5%。",
    "letter": "公共泊位完成三期扩建，居民把共同值班表留在接待台。"
  },
  {
    "id": "repair-dock",
    "name": "维修设施",
    "pitch": "维修需求花的星尘更少，造船、研究的花费也能多抵一些工作量。",
    "need": "repair",
    "dust": 18000,
    "samples": 5,
    "benefit": "维修需求的星尘费每级 -4%，最多 -12%。新生产计划里，建设支出最多能抵掉的工作量每级 +5 个百分点，最高到 50%。",
    "letter": "第三套维修台投入使用。祁岳的接班表已有不同笔迹。"
  },
  {
    "id": "habitat",
    "name": "居民生活区",
    "pitch": "食物和接待需求要的样本更少，值班组准备得也更快。",
    "need": "food",
    "dust": 20000,
    "samples": 6,
    "benefit": "食物和接待需求每级少要1份样本，至少要1份。新接待计划的值班筹备也会变短。",
    "letter": "生活区的公共食堂和窗前座椅完成交接，照料者为下一季留了地址。"
  },
  {
    "id": "supply-network",
    "name": "长期补给网络",
    "pitch": "食物、能源和货运需求要做的工作量更少，交付更快。",
    "need": "cargo",
    "dust": 22000,
    "samples": 6,
    "benefit": "食物、能源、货运需求的生产工作量每级 -10%，最多 -30%。",
    "letter": "补给点都保存了独立交接资料，远航与留守的两个地址继续互通。"
  },
  {
    "id": "route-station",
    "name": "航线维护站",
    "pitch": "航线和通信需求要跑的补给趟数更少。",
    "need": "routes",
    "dust": 24000,
    "samples": 6,
    "benefit": "2级起，航线和通信需求少要1次指定补给，至少1次。",
    "letter": "维护站完成三期改进，每个窗口都有能够接班的观察员。"
  }
],
    HARBOR_FOCUSES: [
  {
    "id": "production",
    "name": "生产优先",
    "dust": 0.8,
    "samples": 1,
    "work": 0.8,
    "trips": 0,
    "offset": 0,
    "detail": "建设与研究支出可抵有限工作量；星尘少20%、工作量少20%，多用1份样本。"
  },
  {
    "id": "reception",
    "name": "接待优先",
    "dust": 1,
    "samples": -1,
    "work": 1.1,
    "trips": 0,
    "offset": 2,
    "detail": "可以分批预装资源，由居民值班筹备；少1份样本，生产工作量增加10%。"
  },
  {
    "id": "exploration",
    "name": "探索优先",
    "dust": 1.1,
    "samples": 0,
    "work": 1.3,
    "trips": -1,
    "offset": 4,
    "detail": "安全回收与两港补给也可准备；指定补给少一次，星尘多10%、工作量多30%。"
  }
],
    SHIP_FIRST_DELAY: 120,
    SHIP_INTERVAL: 900,
    SHIP_HOST_DUST: [8000, 12000, 16000, 20000, 24000, 28000],
    SHIP_HOST_SAMPLES: [1, 1, 1, 2, 2, 2],
    HARBOR_SHIPS: [
  {
    "id": "dawn-freighter",
    "name": "晨汐号",
    "kind": "补给货船",
    "origin": "南环补给点",
    "text": "一艘旧货船按星港公布的泊位表靠港。船长递上一份手写舱单：种子、零件，还有一叠写给陌生人的信。",
    "endings": {
      "city": "船员说，远远看见港口的灯一直亮着，才决定改道过来。",
      "watch": "船员说，守望频道整夜都有人回答，他们才敢在夜里进港。",
      "voyage": "船员听说携种船队已经出发，想把一部分种子托给下一次补给。"
    },
    "keepsake": "晨汐号的舱单",
    "hostLetter": "船长把舱单副本留在接待台：下一次来，会多带一箱给公共食堂。"
  },
  {
    "id": "relay-skiff",
    "name": "回声号",
    "kind": "通信小艇",
    "origin": "双塔航线",
    "text": "小艇只坐得下三个人，船舱里塞满了双塔档案的拷贝。领航员说，这些留言终于有了能交到的地址。",
    "endings": {
      "city": "阿遥带着训练班的孩子来帮忙登记，每一份留言都写上了收件人。",
      "watch": "阿遥把守望频道的值班表借给他们，说以后走这条线，可以先呼叫这里。",
      "voyage": "阿遥把几份留言转进远航船队的通信计划，说船队会在下一个港口替他们送达。"
    },
    "keepsake": "双塔留言登记册",
    "hostLetter": "领航员留下一句话：原来那些没人接的呼叫，一直有人在等。"
  },
  {
    "id": "survey-barge",
    "name": "白沙号",
    "kind": "测绘驳船",
    "origin": "白噪声海边缘",
    "text": "驳船外壳上全是噪声留下的划痕。测绘员带来一张新海图，标出了几条以前没人敢走的安静水道。",
    "endings": {
      "city": "祁岳把海图钉在维修台旁边，说新来的维修员可以照着它排巡检。",
      "watch": "祁岳对着海图核了一整夜，在每条水道旁写上了下一个观测窗口。",
      "voyage": "祁岳把海图复制了一份，寄给远航船队，附了一句：别逞强，按图走。"
    },
    "keepsake": "白噪声海的安静水道图",
    "hostLetter": "测绘员在海图背面写：这片海不再只是要躲开的地方。"
  },
  {
    "id": "family-ark",
    "name": "苇舟号",
    "kind": "移居船",
    "origin": "北侧废弃居住环",
    "text": "船上是十几户人家，带着能带走的全部东西。有个孩子抱着一盆快要枯掉的植物，问港里有没有地方能让它晒到光。",
    "endings": {
      "city": "育种舱的照料者把窗前那排座椅让出来，给那盆植物留了位置。",
      "watch": "照料者给植物登了记，说值班的人会替它记下每天的光照。",
      "voyage": "照料者从携种船队留下的种苗里分出一株，和那盆植物放在了一起。"
    },
    "keepsake": "苇舟号的种子袋",
    "hostLetter": "那户人家留下一张纸条：植物活过来了，我们也打算住下。"
  },
  {
    "id": "lantern-ship",
    "name": "长明号",
    "kind": "医疗船",
    "origin": "旧医院船航线",
    "text": "这艘医疗船沿着当年废弃医院船的航线一路走来，船上的值班表和那份旧记录用的是同一种格式。",
    "endings": {
      "city": "港里的诊室第一次有人来交接班，两套值班表并排挂在了墙上。",
      "watch": "守望频道替他们约好了下一次巡诊，时间写进了港务日历。",
      "voyage": "船医说，远航船队要是需要人手，他们愿意跟一段航程。"
    },
    "keepsake": "长明号的值班表",
    "hostLetter": "船医在值班表最后加了一行：这次，没有人是一个人值夜。"
  },
  {
    "id": "first-fleet",
    "name": "第一船队",
    "kind": "回程船队",
    "origin": "最早出发的那条航线",
    "text": "最早一批离港的船回来了。舷窗上贴着一路上收到的回信，船员说，想看看出发的地方现在是什么样子。",
    "endings": {
      "city": "他们在港口走了一整天，说这里已经是一座城了。",
      "watch": "他们在守望频道里留了一段很长的录音，说每次回头，这里都还亮着。",
      "voyage": "他们带回了携种船队寄来的第一封信，说种子已经在新的地方发芽。"
    },
    "keepsake": "第一船队的回程日志",
    "hostLetter": "日志最后一页写着：出发的地方还在，回来的路也就还在。"
  }
],
    TIDE_FIRST_DELAY: 300,
    TIDE_INTERVAL: 1200,
    TIDE_HOLD_SECONDS: [600, 900, 1200, 1500, 1800],
    TIDE_GUIDE_SECONDS: [180, 240, 300, 360, 420],
    TIDE_GUIDE_DUST: [20000, 25000, 30000, 35000, 40000],
    TIDE_GUIDE_SAMPLES: [1, 2, 2, 2, 3],
    TIDES: [
  {
    "id": "tide-signal",
    "name": "潮信",
    "text": "白沙号的测绘员发来一份旧记录：白噪声海的潮，每隔很多年会沿着老航线回来一次。上一次，它把这里冲成了一片残骸带。这几天，读数又开始往上走了。",
    "endings": {
      "city": "港务会议把潮汐预报贴上公告栏，每个泊位都有人来认领值守的时段。",
      "watch": "守望频道把监听范围拉到最大，第一次听见了潮头那种低低的嗡声。",
      "voyage": "远航船队从外面发回一句：潮头从我们这边经过时，比旧记录弱一些。"
    },
    "keepsake": "白沙号的潮汐旧表",
    "after": "第一道潮过去了。泊位上的灯一盏都没灭。"
  },
  {
    "id": "drift-field",
    "name": "漂流带",
    "text": "潮水推来一整片漂流残骸：旧航站的舱板、拆散的货架，还有一个没人认领的救生舱。回收槽满了一半，外面还在往里涌。",
    "endings": {
      "city": "阿遥带着训练班的孩子给每块舱板编号，说说不定哪一块是谁家的门。",
      "watch": "值班的人把舱板上的旧编号一块块核对，能对上的都记进了失物簿。",
      "voyage": "照料者从残骸里挑出几个还封着的种子盒，打算寄给远航船队看看。"
    },
    "keepsake": "刻着旧编号的舱板",
    "after": "漂流带散开了。失物簿上多了十几个能对上的名字，救生舱是空的。"
  },
  {
    "id": "quiet-hours",
    "name": "静默时段",
    "text": "潮最高的那几个小时，所有频道里都只剩噪声。港里的人第一次在没有呼叫的夜里值守，只能靠窗口的灯确认彼此还在。",
    "endings": {
      "city": "居民把各家窗口的灯调成同一个节奏，一亮一灭，整座港像在慢慢呼吸。",
      "watch": "值守的人按旧值班表轮换，每过一刻钟敲一下舱壁，隔壁再敲回来。",
      "voyage": "远航船队那边也关了频道，在同一个时刻点亮了所有舷窗。"
    },
    "keepsake": "静默时段的灯光记录",
    "after": "频道恢复时，第一句话是「都在吗」。每个泊位都回答了。"
  },
  {
    "id": "old-ring",
    "name": "旧环",
    "text": "潮水开始回落前，推来一段很老的结构：这座港最早的那一圈环，上一次潮来时断掉的部分。上面还挂着当年的泊位牌。",
    "endings": {
      "city": "祁岳说可以把它接回去，当新环的一段用，不用藏起来。",
      "watch": "守望频道把它的坐标存进档案，标注：不打捞，留在原处当航标。",
      "voyage": "第一船队的船员认出了那块泊位牌，说他们当年就是从那里出发的。"
    },
    "keepsake": "旧港的泊位牌",
    "after": "旧环找到了，比所有人记得的都小。"
  },
  {
    "id": "low-water",
    "name": "退潮",
    "text": "潮终于退了。读数回到平常的样子，港外的海面安静得有点陌生。测绘员说，下一次潮要很多很多年以后才来。",
    "endings": {
      "city": "港务会议把这次的值守表原样存档，留给下一次潮来时的人。",
      "watch": "守望频道把这次的录音整理成一份潮汐志，放在值班台最上面。",
      "voyage": "远航船队回信说，潮退之后，他们那边的航线也通了。"
    },
    "keepsake": "退潮后的第一张海图",
    "after": "潮汐志写完了。下一次潮来的时候，会有人翻开它。"
  }
],
    TIDE_CLOSING: {
  "city": "潮退以后，港口照常开门。公告栏上多了一张表：下一次潮来时，谁值哪一班。",
  "watch": "潮退以后，守望频道照常值夜。潮汐志放在值班台上，翻开就是这一次的记录。",
  "voyage": "潮退以后，远航船队寄回第一封平常的信，只写了一句：这边一切照旧。"
},
    REGULAR_FIRST_DELAY: 600,
    REGULAR_INTERVAL: 2400,
    REGULAR_HOST_DUST: 20000,
    REGULAR_HOST_DUST_STEP: 2000,
    REGULARS: [
  {
    "id": "echo-skiff",
    "name": "拾音号",
    "kind": "测绘小艇",
    "origin": "北环中继",
    "text": "一艘只坐得下两个人的测绘小艇，船头挂着一串旧天线。船员每次来，都带着一卷新录的航道回声。",
    "lines": [
      "这次录到的回声很干净，说明南边的航道又通了一段。",
      "船员把耳机递过来：你听，远处有一座新灯塔在报时。",
      "船员说，下一卷回声想录港口本身，录一整夜的声音。"
    ],
    "keepsakes": [
      {
        "name": "一卷航道回声",
        "text": "磁带上是三小时的空白噪声，中间有七秒钟，能听出一座灯塔在报时。"
      },
      {
        "name": "拾音号的天线零件",
        "text": "一节换下来的天线。船员说，留在港口比留在船上有用。"
      },
      {
        "name": "整夜的港口录音",
        "text": "从熄灯录到开灯。听得见泊位的缆绳响，也听得见有人在食堂哼歌。"
      }
    ]
  },
  {
    "id": "green-plum",
    "name": "青梅号",
    "kind": "果园船",
    "origin": "西岸温室带",
    "text": "船舱改成了温室，舷窗里挤满了叶子。船员靠港第一件事，总是问港口的水够不够。",
    "lines": [
      "今年的果树结得早，船员挑了最好的一箱留给港口。",
      "温室里有一株苗死了，船员想听听港口的人有什么办法。",
      "船员说，等港口自己的温室建好，青梅号就可以少跑一趟了。"
    ],
    "keepsakes": [
      {
        "name": "一箱早熟的青梅",
        "text": "酸得让人皱眉。食堂把它们腌进了罐子，说冬天再开。"
      },
      {
        "name": "温室的嫁接刀",
        "text": "刀柄缠着旧布条。船员说，这把刀接活过四十多棵树。"
      },
      {
        "name": "青梅号的种子目录",
        "text": "手写的目录，每一页都标着哪颗种子是在哪个港口换来的。归航星港也有一页了。"
      }
    ]
  },
  {
    "id": "ferry-lamp",
    "name": "渡灯",
    "kind": "引航船",
    "origin": "东侧灯标线",
    "text": "一艘专门给新船引路的小引航船，船身漆成港灯一样的颜色。它来的时候，总是先闪三下灯打招呼。",
    "lines": [
      "引航员说，最近来问路的船变多了，很多都是听说了这个港口。",
      "这次引了一艘迷路的货船进来，引航员累得在接待台上睡着了。",
      "引航员想把港口的灯号写进引航手册。"
    ],
    "keepsakes": [
      {
        "name": "引航手册的一页",
        "text": "上面画着归航星港的灯号：三短一长。旁边写着，见此灯可以放心靠港。"
      },
      {
        "name": "渡灯的备用灯罩",
        "text": "一只有裂纹的灯罩，透出来的光有点偏暖。"
      },
      {
        "name": "新船的道谢信",
        "text": "被引进来的那艘货船写的，字很大，只有一句：谢谢你们一直亮着。"
      }
    ]
  },
  {
    "id": "slow-post",
    "name": "慢邮",
    "kind": "邮船",
    "origin": "外环各站",
    "text": "一艘慢悠悠的邮船，绕外环一圈要大半年。船上的信都不急，但每一封都会送到。",
    "lines": [
      "这一袋里有一封信，寄出的时候，港口还没修好。",
      "邮船带来一叠回信，都是寄给已经离开的旧居民的，问港口还收不收。",
      "船员说，慢邮从来不丢信，只是有时候比写信的人走得还慢。"
    ],
    "keepsakes": [
      {
        "name": "一封迟到的信",
        "text": "信封上的邮戳是好几年前的。收信人写的是「星港的值班员」，谁值班谁拆。"
      },
      {
        "name": "慢邮的邮袋",
        "text": "一只磨得发白的帆布邮袋，补丁比原来的布还多。"
      },
      {
        "name": "外环各站的邮戳",
        "text": "一张卡纸，盖满了沿途每一站的邮戳。最后一个空格，留给了归航星港。"
      }
    ]
  },
  {
    "id": "stone-voice",
    "name": "石语号",
    "kind": "采矿船",
    "origin": "碎石带",
    "text": "一艘笨重的采矿船，船壳上全是划痕。船员话不多，卸货很快。",
    "lines": [
      "碎石带里挖出一块很亮的晶体，船员觉得港口的人会喜欢。",
      "这次的矿不多，船员帮港口修了一段漏气的管道再走。",
      "船员说，碎石带的老矿道快挖空了，以后可能要往更远的地方去。"
    ],
    "keepsakes": [
      {
        "name": "碎石带的晶体",
        "text": "拇指大小，对着港灯能照出一圈淡淡的彩光。"
      },
      {
        "name": "一把旧矿镐",
        "text": "镐头磨得很短。船员说，用了十几年，该歇歇了。"
      },
      {
        "name": "老矿道的地图",
        "text": "一张画满了叉的地图，每个叉都是一条挖空的矿道。最后一条还没画叉。"
      }
    ]
  },
  {
    "id": "cloud-scroll",
    "name": "云笺",
    "kind": "档案船",
    "origin": "南冕档案站",
    "text": "一艘载着档案员的小船，舱里堆满了箱子和纸卷。档案员每次来，都要抄一份港口的日志。",
    "lines": [
      "档案员说，港口的日志写得比很多大站还认真。",
      "这次档案员带来一份旧图纸，上面画的正是归航星港最早的样子。",
      "档案员想在档案站里给归航星港单独开一个柜子。"
    ],
    "keepsakes": [
      {
        "name": "港口日志的抄本",
        "text": "档案员抄得很工整，连涂改的地方也照样画了出来。"
      },
      {
        "name": "最早的港口图纸",
        "text": "图纸上的港口只有现在的一半大，角落里写着：第一期，先让灯亮起来。"
      },
      {
        "name": "档案站的柜子钥匙",
        "text": "一把小铜钥匙，挂牌上写着归航星港。档案员说，柜子永远给你们留着。"
      }
    ]
  },
  {
    "id": "bell-boat",
    "name": "铃舟",
    "kind": "小客船",
    "origin": "旧航线的小站",
    "text": "一艘小客船，舱门口挂着一串铃铛。乘客大多是回来探亲的，也有人只是想看看港口现在的样子。",
    "lines": [
      "有位乘客在港口出生，离开很多年了，站在泊位上看了很久都没说话。",
      "这一船的乘客带了很多孩子，食堂一下子热闹起来。",
      "船长说，铃舟以后会把归航星港排进固定航线。"
    ],
    "keepsakes": [
      {
        "name": "铃舟的一只铃铛",
        "text": "船长摘下来的。挂在接待台上，有人进门就会响。"
      },
      {
        "name": "乘客留下的照片",
        "text": "一张很旧的照片，背景是还没修好的港口。背面写着：终于回来了。"
      },
      {
        "name": "固定航线的船期表",
        "text": "船期表上，归航星港印成了加粗的字。"
      }
    ]
  },
  {
    "id": "kite-signal",
    "name": "风筝号",
    "kind": "信号试验船",
    "origin": "守望频道外站",
    "text": "一艘拖着长长信号帆的试验船，远看像一只风筝。船员在试一种新的远距离通讯。",
    "lines": [
      "船员在港口上空放了一次信号帆，整个频道都听到了。",
      "这次试验没成功，信号帆缠在了天线上，港口的人帮着解开。",
      "船员说，等新的通讯试成了，外环最远的站也能和港口直接说话。"
    ],
    "keepsakes": [
      {
        "name": "一截信号帆",
        "text": "薄得透光的帆布，上面印着一行很小的频率。"
      },
      {
        "name": "试验记录的副本",
        "text": "满纸的数字。最后一行是手写的：在归航星港，第一次听清了。"
      },
      {
        "name": "风筝号的线轴",
        "text": "绕信号帆用的线轴。船员说下次来换新的，这个送给港口。"
      }
    ]
  }
],
    PORT_REGIONS: [
  {
    "id": "hub",
    "name": "归航中枢",
    "x": 300,
    "y": 160,
    "target": "port-panel",
    "shape": "M-40-20h80v40h-80zM-15-40h30v80h-30z"
  },
  {
    "id": "relay",
    "name": "共鸣中继",
    "x": 110,
    "y": 68,
    "target": "project-relay",
    "shape": "M0-22v44M-20-14a25 25 0 0 0 0 28M20-14a25 25 0 0 1 0 28M-10 22h20"
  },
  {
    "id": "nursery",
    "name": "育种舱",
    "x": 110,
    "y": 250,
    "target": "project-nursery",
    "shape": "M-28 18v-28l28-18 28 18v28zM0 17v-25M0 4q-22-24-15-20M0 0q22-24 15-20"
  },
  {
    "id": "lighthouse",
    "name": "远航灯塔",
    "x": 490,
    "y": 68,
    "target": "project-lighthouse",
    "shape": "M-18 22h36L10-18h-20zM-26-24h52M0-34v10"
  },
  {
    "id": "berth",
    "name": "备用泊位",
    "x": 490,
    "y": 250,
    "target": "rescue-berth",
    "shape": "M-30-6h60M-30 8h60M-30-14v36M30-14v36M-9-22h18v18H-9z"
  },
  {
    "id": "docking",
    "name": "停泊区",
    "x": 300,
    "y": 45,
    "target": "port-panel",
    "shape": "M-16-9h32v18h-32zM-9 0h18"
  },
  {
    "id": "focus",
    "name": "港务建设",
    "x": 300,
    "y": 285,
    "target": "port-focus",
    "shape": "M-18 0l18-15L18 0 0 15z"
  }
],
    PORT: [
      {
        name: "重新点亮通信塔",
        cores: 2,
        samples: 3,
        text: "第一束光离开了寂静航站。远处传来温室的坐标：航线还没有结束。",
      },
      {
        name: "修复跃迁泊位",
        cores: 4,
        samples: 6,
        text: "旧泊位接上了新的电源。船不再只是路过，这里终于可以成为归航的地方。",
      },
      {
        name: "建成归航星港",
        cores: 6,
        samples: 9,
        text: "最后一盏灯亮起。医院船的讯息、温室的幼苗和拾荒者们，都有了回来的地址。",
      },
    ],
    // 星核装扮：只换外观，不影响任何数值。每格第一件不花星核，是原来的样子。
    // 星港年表：结局以后的一条主线，六卷按顺序写。每卷两三个条件都来自已有玩法的累计进度，
    // 写下一卷拿星核（只加可花的 cores，不加 totalCores，所以不改产量）。
    ANNALS: [
      { id: "lamp", title: "灯还亮着", cores: 2, goals: [["deliveries", 5], ["projects", 3]],
        text: "第一卷只记了几件小事：需求有人接，泊位有人修，夜里那盏灯一直没灭。" },
      { id: "stay", title: "居民留下来", cores: 3, goals: [["letters", 6], ["projects", 6]],
        text: "值班表上的名字不再是临时的。有人在食堂墙上钉了第一张排班。" },
      { id: "ships", title: "来港的船", cores: 4, goals: [["ships", 6], ["deliveries", 20]],
        text: "港口簿写满了一本。别处的船开始知道，这里可以靠。" },
      { id: "tides", title: "潮水记得", cores: 5, goals: [["tides", 5], ["projects", 10]],
        text: "五道潮都过去了。潮汐志的最后一页，有人画了一道浪。" },
      { id: "echo", title: "回响", cores: 6, goals: [["links", 6], ["honors", 4]],
        text: "旧的发现和新的居民接上了线。纪念陈列柜开始不够放。" },
      { id: "regulars", title: "常客的港口", cores: 8, goals: [["visits", 8], ["projects", 15], ["keepsakes", 8]],
        text: "常客们不再问能不能靠港，只问泊位还在不在。年表写满了，港还在。" },
    ],
    ANNAL_GOALS: {
      deliveries: { label: "交付居民需求", unit: "份", focus: "harbor-management" },
      projects: { label: "建成星港工程", unit: "期", focus: "harbor-management" },
      letters: { label: "收到居民协作回信", unit: "封", focus: "community-life" },
      ships: { label: "接待来港的船", unit: "艘", focus: "harbor-ships" },
      tides: { label: "等潮过去", unit: "道", focus: "harbor-tides" },
      links: { label: "寄出回响回信", unit: "封", focus: "resident-links" },
      honors: { label: "陈列长期纪念", unit: "件", focus: "long-term-honors" },
      visits: { label: "常客来港", unit: "次", focus: "harbor-regulars" },
      keepsakes: { label: "收下常客纪念物", unit: "件", focus: "harbor-regulars" },
    },
    // 漂流委托：结局以后港口公告板一次挂一份，条件从已有玩法里抽两种，从挂出那一刻起算进度。
    // 不过期，做完领星核，下一份马上挂上来。
    DRIFT_KINDS: {
      deliveries: { label: "交付居民需求", unit: "份", focus: "harbor-management", min: 1, max: 3, cores: 1 },
      projects: { label: "建成星港工程", unit: "期", focus: "harbor-management", min: 1, max: 1, cores: 1 },
      visits: { label: "接待常客", unit: "次", focus: "harbor-regulars", min: 1, max: 2, cores: 1 },
      voyages: { label: "完成长期远航", unit: "趟", focus: "long-voyages", min: 1, max: 1, cores: 2 },
      dust: { label: "攒下星尘", unit: "星尘", focus: "scan-control", min: 30, max: 60, cores: 1 },
    },
    DRIFT_NOTES: [
      "一张被潮水泡软的告示，字还看得清。",
      "公告板背面压着一张没署名的纸条。",
      "过路的船留下的委托，钉得有点歪。",
      "值班组手抄了一份，贴在最显眼的地方。",
      "旧信标里录下的一段请求，有人誊在了板上。",
    ],
    // 归航简报开头的几句话：先说这段时间发生了什么，再给账目。{time} 由页面换成离开的时长。
    RETURN_STORY: {
      open: {
        short: ["你走开了 {time}。无人机没停，扫描信标的嗡嗡声一直没断。", "只走开了 {time}，船坞里刚换完一班。"],
        mid: ["你离开了 {time}。航站照常运转，值班记录写满了一页。", "这 {time} 里，港灯换了一次灯芯，舰队一直在外面拾荒。"],
        long: ["你离开了 {time}。没人看着的时候，航站也一直亮着。", "过去了 {time}。夜班的人说，这段时间星尘落得很密。"],
        capped: ["你离开了很久。航站只记得住最近八小时，这八小时的收获都已经入库。"],
      },
      research: "研究台那边，「{name}」在你不在的时候完成了。",
      researchMany: "研究台那边完成了「{name}」等 {count} 项研究。",
      building: "船坞里多了 {count} 艘{name}。",
      missions: "探索船在外面跑了 {count} 趟，报告都带回来了。",
      delivery: "居民需求交付了 {count} 次，码头上的人都认得你的船了。",
      project: "{name}又往前建了一期。",
      letters: "居民寄来 {count} 封回信，放在档案里。",
      ship: "{name}停在泊位上，等你去接待。",
      tide: "{name}涨上来了，等你决定怎么守。",
      regular: "常客{name}靠港了，在泊位上等你。",
      quiet: ["航站一切照常，灯还亮着。", "没有什么急事，账都在下面。"],
    },
    WARDROBE: [
      {
        slot: "palette",
        name: "航站配色",
        items: [
          { id: "palette-blueprint", name: "蓝图", cores: 0, detail: "航站原来的蓝图底色。" },
          { id: "palette-ember", name: "余烬", cores: 8, detail: "旧锅炉熄火以后留下的暖棕色和炉火色。" },
          { id: "palette-moss", name: "苔原", cores: 12, detail: "育种舱里第一批幼苗的青绿色。" },
          { id: "palette-dusk", name: "暮紫", cores: 16, detail: "跃迁门合上前那一刻的紫色天光。" },
        ],
      },
      {
        slot: "look",
        name: "小拾外观",
        items: [
          { id: "look-patched", name: "旧补丁", cores: 0, detail: "小拾自己缝的那块补丁，一直都在。" },
          { id: "look-orange", name: "橘色涂装", cores: 6, detail: "拾荒队的老涂装。小拾说这样在废船堆里更好找。" },
          { id: "look-scarf", name: "星尘围巾", cores: 10, detail: "一条短围巾，系在小拾的挂钩上面。" },
          { id: "look-beacon", name: "信标灯", cores: 14, detail: "头顶换成旧信标的灯，镜头也跟着变成青色。" },
        ],
      },
      {
        slot: "emblem",
        name: "航站徽记",
        items: [
          { id: "emblem-ring", name: "归航环", cores: 0, detail: "左上角原来的徽记。" },
          { id: "emblem-lighthouse", name: "灯塔", cores: 4, detail: "远航灯塔的剪影。" },
          { id: "emblem-seed", name: "种子", cores: 6, detail: "失重种子库里的第一颗种子。" },
          { id: "emblem-sail", name: "纸帆", cores: 8, detail: "一张折好的帆，像慢邮船挂的旗。" },
        ],
      },
    ],
    CAPABILITIES: [
      {
        run: 1,
        id: "autoBuy",
        name: "自动购买",
        detail: "每秒按产量回本时间购买，首艘无人机随新航次启航。",
      },
      {
        run: 2,
        id: "planning",
        name: "预算与优先级",
        detail: "可设置保留星尘，并选择均衡、里程碑或高级设施优先。",
      },
      {
        run: 3,
        id: "autoResearch",
        name: "自动研究",
        detail: "每 5 秒研究一项可负担科技，同样遵守预算。",
      },
      {
        run: 4,
        id: "autoDispatch",
        name: "重复派遣",
        detail: "自动收取普通报告并继续安全探索，故事选择由你处理。",
      },
    ],
  };
  data.MISSIONS.push(...data.COUNCIL_MISSIONS, ...data.RESCUE_MISSIONS);
  data.LETTERS.push(...data.EPILOGUE_LETTERS);
  Object.assign(data.NARRATIVE_SCENES, data.MIDDLE_SCENES);
  Object.assign(data.NARRATIVE_SCENES, data.LATE_SCENES);
  Object.assign(data.STORIES, data.COUNCIL_STORIES, data.RESCUE_STORIES);
  data.VOYAGE_COLLECTIONS=data.VOYAGES.flatMap(v=>[
    {id:`voyage-${v.id}`,name:`${v.name} · 首航回执`,text:`${v.name}的原始资料与回收物已交给居民值班组。旧结局不变，两个地址继续通信。`},
    {id:`cargo-${v.id}`,name:`${v.name} · 物流清单`,text:'同次远航完成至少两次资源回收，货柜编号和接力位置已经归档。'},
    {id:`survey-${v.id}`,name:`${v.name} · 交叉观测册`,text:'航前资料和本次调查共同留下两份以上证据，下一班可以据此核验。'},
    {id:`care-${v.id}`,name:`${v.name} · 共同值班来信`,text:'归航仍保有四份以上补给。通信班收到远方的下一班安排，照料者有了明确交接。'}
  ]).concat({id:'three-addresses',name:'三条远航 · 连通星图',text:'货运、观测和居民信标均已完成远航。记录由两港与沿线共同保存，可继续用不同编成重访。'});
  data.REVIEWS = [
  {
    "id": "freight-tags",
    "chain": "freight",
    "index": 0,
    "name": "货签上的第二次核对",
    "events": [
      "freighter",
      "crate"
    ],
    "kind": "time",
    "detail": "对照无人货船和漂流箱的编号，分清货签与真正的交接位置。",
    "letter": "三处货签对上了同一条接力线，值班组把可复核的停靠位置标在旁边。"
  },
  {
    "id": "freight-cabins",
    "chain": "freight",
    "index": 1,
    "name": "运输舱的装卸顺序",
    "events": [
      "capsule"
    ],
    "kind": "cost",
    "detail": "复核损坏运输舱的固定点，记录一次拆检后能够复用的接头。",
    "letter": "回收员保留了损坏处和替换处的两个编号，下一班不必把整座舱重新拆开。"
  },
  {
    "id": "freight-dust",
    "chain": "freight",
    "index": 2,
    "name": "星尘损耗的来路",
    "events": [
      "stardust"
    ],
    "kind": "samples",
    "detail": "沿已登记的富集带交叉取样，确认货柜外侧的沉积来源。",
    "letter": "回收量与沉积样本分开记账，旧时代的运输习惯终于有了可以检查的注脚。"
  },
  {
    "id": "science-probe",
    "chain": "science",
    "index": 0,
    "name": "探针读数的盲区",
    "events": [
      "probe"
    ],
    "kind": "time",
    "detail": "用失联采矿探针的旧读数与本次直接观测互证，不等待随机事件再次出现。",
    "letter": "空白不再被当成零。没有旧读数的位置，观测员留下了本次实测的来源。"
  },
  {
    "id": "science-tools",
    "chain": "science",
    "index": 1,
    "name": "科研设备的备用接口",
    "events": [
      "research",
      "component"
    ],
    "kind": "cost",
    "detail": "对照科研设备与航站组件的接头，留下可重复使用的校准顺序。",
    "letter": "设备并没有恢复成旧时代的样子，但下一位维护者知道哪些接口仍能安全使用。"
  },
  {
    "id": "science-record",
    "chain": "science",
    "index": 2,
    "name": "通信记录里的时间差",
    "events": [
      "record"
    ],
    "kind": "samples",
    "detail": "把旧通信记录与两港当前时标对照，补上一份能说明来源的观测档案。",
    "letter": "记录注明了旧讯息与新回执的不同日期。历史没有被改写，今天也没有被误记为昨天。"
  },
  {
    "id": "quiet-beacon",
    "chain": "quiet",
    "index": 0,
    "name": "偏移信标与残骸阴影",
    "events": [
      "beacon",
      "debris"
    ],
    "kind": "time",
    "detail": "复核旧信标在残骸边缘的遮蔽范围，标出安全航路的实际边界。",
    "letter": "航图没有把阴影擦掉，而是在旁边留下了可等待、可返回的位置。"
  },
  {
    "id": "quiet-signal",
    "chain": "quiet",
    "index": 1,
    "name": "未知信号的登记口",
    "events": [
      "signal"
    ],
    "kind": "cost",
    "detail": "检查旧求助信号的登记路径，确保核验的是记录，不凭空推定新的幸存者。",
    "letter": "通信班记下了哪些结论已经确认，哪些仍只是历史中的讯号。未确认的部分保持留白。"
  },
  {
    "id": "quiet-shelter",
    "chain": "quiet",
    "index": 2,
    "name": "小型避难舱的交接地址",
    "events": [
      "shelter"
    ],
    "kind": "samples",
    "detail": "沿已登记短线验证避难舱记录的交接位置，由当前居民值班组接收档案。",
    "letter": "地址写在现在的值班表上。来信送往仍生活在两港的人，历史记录继续按原意保存。"
  }
];
  data.REVIEW_METHODS = [
  {
    "id": "safe",
    "name": "安全复核",
    "time": 1.2,
    "diversion": 0.08,
    "refund": 0.5,
    "samples": 2,
    "costSamples": 0
  },
  {
    "id": "salvage",
    "name": "拆检回收",
    "time": 1,
    "diversion": 0.22,
    "refund": 0.9,
    "samples": 1,
    "costSamples": 0
  },
  {
    "id": "analysis",
    "name": "交叉取样",
    "time": 1.3,
    "diversion": 0.18,
    "refund": 0.3,
    "samples": 6,
    "costSamples": 2
  }
];
  data.COMMUNITY_GROUPS = [
  {
    "id": "meals",
    "name": "公共食堂值班组",
    "project": "habitat",
    "mission": "garden",
    "voyage": "beacon"
  },
  {
    "id": "workshop",
    "name": "祁岳与维修班",
    "project": "repair-dock",
    "mission": "belt",
    "voyage": "freight"
  },
  {
    "id": "signals",
    "name": "阿遥与通信班",
    "project": "route-station",
    "mission": "supply-run",
    "voyage": "science"
  }
];
  data.COMMUNITY_STORIES = [
  {
    "id": "meals-1",
    "group": "meals",
    "stage": 0,
    "name": "第一顿轮班饭",
    "detail": "值班组想把安全种植舱的第一批收成分给夜班。先备齐餐具与培养样本，再用生产筹备或一趟实际补给完成交接。",
    "letter": "我们把第一份夜班饭留给了仍在岗位上的人。禾的旧记录放在餐桌旁的档案架上，只作纪念。"
  },
  {
    "id": "meals-2",
    "group": "meals",
    "stage": 1,
    "name": "两港种植表",
    "detail": "居民生活区有了固定轮班后，两港需要一张能接续的种植表。这次要核对生态样本，安排下一批食物的去向。",
    "letter": "新种植表已经由现在的值班组签字。苇留下的种子与录音仍在历史档案里，新的照料由居民接班。"
  },
  {
    "id": "meals-3",
    "group": "meals",
    "stage": 2,
    "name": "能带走的晚餐",
    "detail": "第二期生活区需要让出航者也能带走一份补给。请备齐打包设备与样本，把餐食装进真正能交接的箱子。",
    "letter": "这次晚餐有了箱号，也有回收容器。等下一班归来，我们还会问他们路上吃得怎么样。"
  },
  {
    "id": "workshop-1",
    "group": "workshop",
    "stage": 0,
    "name": "工具柜与学徒",
    "detail": "祁岳通过维修频道发来工具清单。维修班希望整理公共工具柜，让新值班的人也能找到合用的零件。",
    "letter": "工具柜贴上了借用说明。祁岳在维修频道确认了尺寸，实际交接由当班的人完成。"
  },
  {
    "id": "workshop-2",
    "group": "workshop",
    "stage": 1,
    "name": "备用件接班",
    "detail": "第一期维修设施运转后，备用件不能只由一个人记住。请准备一批样件，交给下一组维修值班员核对。",
    "letter": "第二组维修员已经能独立核对备用件。现在有人休息时，其他人也知道该接哪一道工序。"
  },
  {
    "id": "workshop-3",
    "group": "workshop",
    "stage": 2,
    "name": "维护轮班表",
    "detail": "第二期维修设施需要一份能持续交接的轮班表。整理维修设备并完成补给或工位准备，让维修班按表接续。",
    "letter": "维护轮班表写上了休息时间。祁岳说，能按时把工具交给下一班，也是修复的一部分。"
  },
  {
    "id": "signals-1",
    "group": "signals",
    "stage": 0,
    "name": "第一份独立回执",
    "detail": "阿遥仍通过既有灯塔频道联络。通信班想独立发出一份送达回执，不再让每一条通信都依赖同一个人。",
    "letter": "第一份回执已经从当班频道发出。阿遥在灯塔频道回了确认，地址和来源都保留在记录中。"
  },
  {
    "id": "signals-2",
    "group": "signals",
    "stage": 1,
    "name": "复核旧档来源",
    "detail": "第一期航线维护站接续了更多通信。居民想把现在的来信与旧时代记录分开核对，避免把纪念误作仍在线的消息。",
    "letter": "现在的回执注明了值班日期，旧记录注明了来源。我们会记得过去，也会准确回答今天谁在当班。"
  },
  {
    "id": "signals-3",
    "group": "signals",
    "stage": 2,
    "name": "两个地址的下一班",
    "detail": "第二期航线维护站需要确认两处地址的下一次接班。安排通信样本与设备，再用实际运输或港内筹备完成登记。",
    "letter": "两个地址都收到了下一班的名单。通信仍有等待，但现在每个等待都有可以接续的人。"
  }
];
  data.HONORS = [
  {
    "id": "thrift-first",
    "name": "第一次完整交接",
    "group": "budget",
    "kind": "voyage",
    "target": 1,
    "focus": "long-voyages",
    "detail": "完成任一四段远航并归航入库。"
  },
  {
    "id": "thrift-cargo",
    "name": "货箱里的余量",
    "group": "budget",
    "kind": "cargo",
    "target": 1,
    "focus": "long-voyages",
    "detail": "任一路线至少两段选择回收，取得货运纪念。"
  },
  {
    "id": "thrift-network",
    "name": "三条货运账本",
    "group": "budget",
    "kind": "cargo",
    "target": 3,
    "focus": "long-voyages",
    "detail": "三条路线均取得货运纪念；各路线保留真实安排。"
  },
  {
    "id": "care-first",
    "name": "带着余粮归来",
    "group": "care",
    "kind": "care",
    "target": 1,
    "focus": "long-voyages",
    "detail": "任一路线带足补给归航，取得保障纪念。"
  },
  {
    "id": "care-network",
    "name": "三条安全接班线",
    "group": "care",
    "kind": "care",
    "target": 3,
    "focus": "long-voyages",
    "detail": "三条路线均取得补给保障纪念。"
  },
  {
    "id": "care-town",
    "name": "生活有了固定地址",
    "group": "care",
    "kind": "town",
    "target": 6,
    "focus": "harbor-project-habitat",
    "detail": "公共泊位与居民生活区均完成三期。"
  },
  {
    "id": "proof-map",
    "name": "九处原始座标",
    "group": "proof",
    "kind": "atlas",
    "target": 9,
    "focus": "sector-atlas",
    "detail": "完成原星区图谱的九处调查。"
  },
  {
    "id": "proof-review",
    "name": "证据开始接续",
    "group": "proof",
    "kind": "reviews",
    "target": 3,
    "focus": "sector-reviews",
    "detail": "首次归档三项证据复查。"
  },
  {
    "id": "proof-all",
    "name": "每一页都有来源",
    "group": "proof",
    "kind": "reviews",
    "target": 9,
    "focus": "sector-reviews",
    "detail": "首次归档全部九项证据复查。"
  },
  {
    "id": "life-first",
    "name": "有人接下一班",
    "group": "life",
    "kind": "group",
    "target": 3,
    "focus": "community-life",
    "detail": "任一居民值班组完成三封连续回信。"
  },
  {
    "id": "life-teams",
    "name": "三个频道都有人",
    "group": "life",
    "kind": "teams",
    "target": 3,
    "focus": "community-life",
    "detail": "三个居民组均至少完成一次协作。"
  },
  {
    "id": "life-all",
    "name": "下一班的日常",
    "group": "life",
    "kind": "community",
    "target": 9,
    "focus": "community-life",
    "detail": "收藏全部九封居民生活回信。"
  }
];
  data.LONG_VOYAGE_FITS = { batteryDiversion:.012, solarCost:.03, medbayDiversion:.006, medbaySamplesLevel:2, scannerFreight:.08, scannerOther:.04, scannerScienceLevel:2 };
  data.RESIDENT_LINKS = [
    {id:'cargo-table',group:'meals',name:'食堂里的旧货签',letter:'meals-1',chain:'freight',text:'公共食堂值班组把失联货运证据与实际首航清单放在一起：旧航线没有被遗忘，但货柜里的姓名也不该任意公开。',share:'公开去名货签，让下一班值守核对路线',care:'保留具名清单，只交给获授权的接班人',shared:'食堂墙上的去名货签帮助新来船找到了补给台。',cared:'值班员把具名清单收进授权柜，接班时逐份核对。'},
    {id:'lab-consent',group:'workshop',name:'遗迹不替人作答',letter:'workshop-1',chain:'science',text:'祁岳与维修班对照科研遗迹的原始观测。归航能验证数据，却不能替原作者同意新的用途。下一班还需要一次实际交接来检验流程。',share:'公开观测方法，隐去私人实验附注',care:'先保留原始资料，由维修班现场说明',shared:'维修台旁多了一张可复算的观测方法卡。',cared:'维修班在交接表中加入了现场解释与授权栏。'},
    {id:'signal-class',group:'signals',name:'给下一班通信员的练习',letter:'signals-1',chain:'quiet',text:'阿遥与通信班把居民信标首航回执带进培训室。真实接待进度已经能证明联络有效，课程仍要决定怎样让新学员参与。',share:'让学员用去名回执共同演练',care:'由值班员带学员逐份核验',shared:'通信室的共同练习板开始记录学员自己的核验步骤。',cared:'每张值班桌多了一份由带班员签名的交接练习。'},
    {id:'dock-handoff',group:'workshop',name:'不用祁岳一直守着',letter:'workshop-2',chain:'freight',project:'repair-dock',text:'维修设施已经能承担第二班工作。祁岳想把旧货运事故的复查与新的维修交接连起来，确认他不值班时流程仍能运转。',share:'把去名故障复盘贴到公共检修板',care:'将完整复盘留给维护员逐班交接',shared:'公共检修板标出了每一处允许暂停的工序。',cared:'维护员的交班箱里保存了带来源的完整复盘。'},
    {id:'garden-heirs',group:'meals',name:'窗前有了下一位照料者',letter:'meals-2',chain:'science',project:'habitat',text:'育种舱的新照料者按苇留下的历史培育档案核对遗迹光照记录。生活区建成后，休息的椅子旁终于有了稳定的值班表。苇只在旧记录里说话。',share:'公开后代植物的去名观测表',care:'由照料者保存原始记录，向来访者说明',shared:'窗前出现了人人能填写的新叶观测表，原作者仍署苇的名字。',cared:'照料者的柜中保存着原始记录，椅边留下了可预约的讲解时间。'},
    {id:'two-addresses',group:'signals',name:'档案之外的下一封回信',letter:'signals-2',chain:'quiet',after:'signal-class',allVoyages:true,text:'三条永久首航档案都已入库。阿遥请下一班通信员把今天的实际交接写进回信，港口未来的用途沿用你已经确认的正式结局。',share:'寄送可公开的去名交接副本',care:'只把完整交接寄给对应的下一班',shared:'两处地址开始交换去名的共同值班摘要。',cared:'下一班收到具名交接回执，两处地址各自保留原件。'}
  ];

  data.VOYAGE_CONDITIONS = [
    {id:'debris',name:'残骸密集',detail:'航时+8%；导航每级抵消3%，透镜每级多10%随船星尘。'},
    {id:'interference',name:'通信干扰',detail:'分流+3个百分点；导航每级抵消1.2个百分点，2级透镜多1样本。'},
    {id:'energy',name:'能源紧张',detail:'分流+3.5个百分点、随船星尘-5%；储能每级缩时2%，集光每级再减费用2%。'},
    {id:'traffic',name:'运输繁忙',detail:'费用+8%；医疗舱每级缩时2.5%，储能每级额外减分流0.6个百分点。'},
    {id:'mapping',name:'高价值测绘',detail:'航时+10%、随船星尘-10%，多1样本；2级透镜再多1样本。'},
    {id:'supply',name:'稳定补给窗口',detail:'航时-8%、分流-1个百分点、随船星尘-5%；2级集光多1样本，医疗舱每级再减费用2%。'}
  ];
  data.VOYAGE_SCHEDULES = [
    {id:'production',name:'生产调度',detail:'远航费用-5%，航时+5%。已接居民需求不变。'},
    {id:'reception',name:'接待调度',detail:'远航费用+5%，分流-1.5个百分点，多1样本。已接居民需求不变。'},
    {id:'exploration',name:'探索调度',detail:'远航航时-6%，随船星尘-5%。已接居民需求不变。'}
  ];

  // 星港闲谈：人物站在自己的岗位上，台词按顺序取第一条符合当前进度的。
  // 条件写法：always、result（归航报告待领）、mission（探索中）、ending（正式结局后）、
  // rescue（接回过救援船队）、port:N（星港修复到第 N 期）、chapter:工程 id、lore:故事 id。
  data.PORT_CHATTER = [
    { id: "home", name: "归航", role: "星港调度程序", node: "hub", appears: "port:1", lines: [
      { id: "result", when: "result", text: "归航报告备好了。你带回来的东西，我先替你点了一遍。" },
      { id: "mission", when: "mission", text: "航程还没结束。你的泊位我空着，没给别的船。" },
      { id: "trusted", when: "trust:home/3", text: "你的泊位我不再登记了。常客不用登记。" },
      { id: "ending", when: "ending", text: "值班表上的名字越来越多。我负责记住，你们负责回来。" },
      { id: "beacon", when: "lore:beacon", text: "我关过陌生的入口。现在我会先问一句：你是谁，需要什么。" },
      { id: "hub", when: "port:3", text: "中枢醒了。旧认证还在，可我想先听听新的理由。" },
      { id: "docking", when: "port:2", text: "泊位读数稳定。头一回，我不用替来船找借口。" },
      { id: "first-light", when: "always", text: "供电只够一盏灯。我把它留给了航站。" },
    ] },
    { id: "ayao", name: "阿遥", role: "灯塔九号通信员", node: "relay", appears: "chapter:relay", lines: [
      { id: "result", when: "result", text: "信号断了一阵。我数着呢，欢迎回来。" },
      { id: "mission", when: "mission", text: "频道开着。你那边安静，我这边也安静，挺好。" },
      { id: "trusted", when: "trust:ayao/3", text: "你的呼号我不用抄了。我背得出来。" },
      { id: "ending", when: "ending", text: "母亲的记录我读完了。剩下的话，我想说给还活着的人听。" },
      { id: "rescue", when: "rescue", text: "又一队船靠港了。我把他们的呼号抄了两遍。" },
      { id: "lighthouse", when: "chapter:lighthouse", text: "灯塔那头也有人值班。我们约好，谁先下班谁留言。" },
      { id: "first-voice", when: "always", text: "第一次不用隔着静电说话。我还不太习惯。" },
    ] },
    { id: "grower", name: "育种舱照料者", role: "接续苇的培育档案", node: "nursery", appears: "chapter:nursery", lines: [
      { id: "ending", when: "ending", text: "第一批分株送出去了。地址写在签上，谁都能来看。" },
      { id: "result", when: "result", text: "你带回的样本我先收进阴凉处。苇的档案说，种子刚到要让它歇一歇。" },
      { id: "trusted", when: "trust:grower/3", text: "架子上那一盆开花了。我等你回来才剪。" },
      { id: "lighthouse", when: "chapter:lighthouse", text: "灯塔亮了以后，苗都往那边偏。我把架子转了半圈。" },
      { id: "archive", when: "always", text: "苇的档案每一页都写着浇水时间。我照着做，不敢多，也不敢少。" },
    ] },
    { id: "qiyue", name: "祁岳", role: "灯塔九号维护负责人", node: "lighthouse", appears: "lore:observations", lines: [
      { id: "mission", when: "mission", text: "这条航段我核过三遍。你放心飞，我这边盯着。" },
      { id: "trusted", when: "trust:qiyue/3", text: "你的航迹我不再复核了。不是偷懒，是信你。" },
      { id: "ending", when: "ending", text: "返航图的副本放在接待台了。看得懂的人，都可以改。" },
      { id: "rescue", when: "rescue", text: "接班表上有了别人的笔迹。以前不习惯，现在挺好。" },
      { id: "beacon", when: "lore:beacon", text: "那盏假信标拆下来了。我留了一块外壳，提醒自己。" },
      { id: "two-lights", when: "always", text: "信标不能只信一个。我教新人的第一件事，就是多问一个灯位。" },
    ] },
  ];

  // 小请求：每人三件，按顺序托付。explore 计成功探索报告，jump 计跃迁次数。
  // 小请求的回礼按同一条规则：探索请求每次约 1 份样本再加 2 份谢礼（need + 2），
  // 跃迁请求要跑完一整个航次，固定 6 份。
  data.RESIDENT_ASKS = {
    home: [
      { id: "readings", kind: "explore", need: 2, reward: 4, text: "把附近两段航线跑熟。我想知道新的读数长什么样。", thanks: "两段读数都齐了。我替它们各起了个名字。" },
      { id: "echo", kind: "jump", need: 1, reward: 6, text: "下一次跃迁时，帮我听听旧航段的回声。", thanks: "回声比我记得的短。也许是我记得太久了。" },
      { id: "ledger", kind: "explore", need: 4, reward: 6, text: "泊位登记簿还空着几页。多带几份探索报告回来，我好填上。", thanks: "登记簿满了一页。第一行我留给了你。" },
    ],
    ayao: [
      { id: "static", kind: "explore", need: 3, reward: 5, text: "频道里有三段杂音，我分不清是信号还是噪声。帮我再跑三次探索，对一对。", thanks: "三段都对上了。其中一段，是很久以前的问候。" },
      { id: "reset", kind: "jump", need: 1, reward: 6, text: "跃迁之后频道会重置。下次跳的时候，帮我留意第一声回应。", thanks: "第一声是你的呼号。我记下来了。" },
      { id: "callsigns", kind: "explore", need: 5, reward: 7, text: "我想把附近的呼号抄成一张表。还差五份报告。", thanks: "表抄好了，贴在频道旁边。新来的人不用再问。" },
    ],
    grower: [
      { id: "soil", kind: "explore", need: 2, reward: 4, text: "育种舱缺两种土样。下两次探索，帮我留意一下。", thanks: "两种土都收下了。苇的档案写过，它们要分开放。" },
      { id: "repot", kind: "explore", need: 4, reward: 6, text: "第一批苗要换盆了。再带四份报告回来，我好挑最合适的土。", thanks: "换好了。根比我想的长。" },
      { id: "season", kind: "jump", need: 1, reward: 6, text: "苗要一整个航次才长得稳。等你下次跃迁回来，我们一起看。", thanks: "长稳了。架子上那一盆，是给你留的。" },
    ],
    qiyue: [
      { id: "recheck", kind: "explore", need: 3, reward: 5, text: "这几段航路我要复核。帮我跑三次，读数交给我。", thanks: "三份读数和旧图对得上。我在旧图上签了名。" },
      { id: "realign", kind: "jump", need: 1, reward: 6, text: "跃迁以后航图要重新对齐。下次跳完，把新航次的起点报给我。", thanks: "起点对上了。新人可以照着你的记录学。" },
      { id: "second-light", kind: "explore", need: 5, reward: 7, text: "我想给新人多标一个灯位。还差五份读数做校准。", thanks: "第二个灯位标上了。以后谁都不用只信一盏灯。" },
    ],
  };

  // 信任进度：办完一件请求，信任升一级，并收到一封来信。只记录关系，不加生产倍率。
  // 三封信都收到后，星港图上这个人的岗位旁亮起一盏港灯，只是纪念，不加数值。
  data.RESIDENT_TRUST = {
    home: [
      { level: 1, title: "调度日志附页", text: "我把你的航迹标成了常客。系统里没有这一栏，我自己加的。" },
      { level: 2, title: "关于那盏灯", text: "供电只够一盏灯的时候，我想过要不要关掉航站。现在我很庆幸，那天没有关。" },
      { level: 3, title: "新的认证", text: "旧认证问的是：你有没有权限。我给自己加了一条新的：你回来了没有。你一直都回来了。" },
    ],
    ayao: [
      { level: 1, title: "频道外的话", text: "值夜班的时候我会念你的呼号练发音。别笑，这是通信员的习惯。" },
      { level: 2, title: "母亲的频率", text: "她留下的频率我一直没敢调。昨天我调了，只有静电。可我觉得没关系了。" },
      { level: 3, title: "交班留言", text: "灯塔那头的人问我，最信任的呼号是哪个。我写了你的，后面加了一句：这个呼号总会回来。" },
    ],
    grower: [
      { level: 1, title: "浇水时间表", text: "苇的表我抄了一份新的，旁边多了一列，写着你带回样本的日子。" },
      { level: 2, title: "没写完的一页", text: "档案最后一页苇没写完，只写了「等下一个人」。我想，我和你都算。" },
      { level: 3, title: "分株的签", text: "第一批分株的签上要写照料人。我写了两个名字，第二个是你。" },
    ],
    qiyue: [
      { level: 1, title: "复核记录", text: "你的读数我复核过，误差比我的小。这句话我不常说。" },
      { level: 2, title: "那块外壳", text: "假信标的外壳我还留着。现在我把它放在新人看得见的地方，旁边贴着你的航迹。" },
      { level: 3, title: "第二个灯位", text: "教新人的时候，我说要多问一个灯位。他们问问谁。我说，问那个总是回来的人。" },
    ],
  };

  // 小拾：航站的拾荒无人机，陪玩家说几句话。只说话，不给奖励、不挡操作，设置里能关。
  // moments 按顺序检查，条件读自 v3/helper.js 的 helperFacts；每句只说一次。
  data.HELPER = {
    name: "小拾",
    role: "航站的拾荒无人机",
    hello: {
      fresh: "嗨！我是小拾，航站的拾荒无人机。先点「扫描信标」，亮晶晶的东西我帮你捡。",
      back: "嗨，我是小拾，新来报到的拾荒无人机。你的航站我刚数过一遍，东西真不少。",
    },
    moments: [
      { id: "first-drone", when: "drones:1", text: "有同伴了！它比我新，但挑零件还是我在行。" },
      { id: "route", when: "route", text: "航线定了。我把它记在拖钩上，这样就不会忘。" },
      { id: "first-result", when: "result", text: "探索船回来了！报告我没偷看，就闻了闻。" },
      { id: "first-find", when: "finds:1", text: "第一份发现！我数了三遍，确实是一份。" },
      { id: "first-research", when: "research:1", text: "研究做完了。我没看懂，但我替你骄傲。" },
      { id: "port-1", when: "port:1", text: "星港亮了一块。我飞过去照了照，镜头里全是光。" },
      { id: "first-jump", when: "jumps:1", text: "跃迁好晕……不过星核在，舰装也在。我数过了。" },
      { id: "first-project", when: "projects:1", text: "第一项工程完工了！我在墙角捡到一颗多出来的螺丝，先替它们留着。" },
      { id: "first-voyage", when: "voyages:1", text: "远航的船回来了，船身上的灰是从好远的地方带来的。我刮了一点留作纪念。" },
      { id: "finds-10", when: "finds:10", text: "第十份发现。我的拖钩快挂不下了。" },
      { id: "port-3", when: "port:3", text: "中枢醒了。归航说话的声音都大了一点。" },
      { id: "ending", when: "ending", text: "结局？我不信。我还有好多零件没捡完。" },
      { id: "first-ship", when: "ships:1", text: "有船靠港了！我绕着它飞了三圈，船身比我的补丁还多。" },
      { id: "ships-6", when: "ships:6", text: "港口簿写满了。六艘船，我都闻过一遍，没有一艘是一个味儿。" },
      { id: "first-tide", when: "tides:1", text: "潮退了。我在泊位边捡到一块被冲上来的东西，先替你收着。" },
      { id: "tides-5", when: "tides:5", text: "五道潮都过去了。我的拖钩被冲歪了一点，不要紧。" },
      { id: "first-regular", when: "regulars:1", text: "第一位常客来过了。它说下回还来，我把泊位擦干净了。" },
      { id: "keepsakes-12", when: "keepsakes:12", text: "纪念册过半了。我偷偷数过，没有偷偷摸过。" },
      { id: "keepsakes-24", when: "keepsakes:24", text: "纪念册满了！常客们还会来，只是这回空着手来喝茶。" },
      { id: "finds-50", when: "finds:50", text: "五十份发现！我决定给每一份都起个名字。……先从第一份开始。" },
    ],
    // 目标现在就能完成、玩家却停了一阵子时说一句，并给一个按钮直接过去。
    hints: {
      fleet: "舰队那边现在就能动手：「{goal}」。我帮你开门？",
      explore: "探索那边有事等你：「{goal}」。过去看看？",
      jump: "可以跃迁了：「{goal}」。我先把零件抱紧。",
      voyage: "远航那边准备好了：「{goal}」。要我带路吗？",
      residents: "居民那边在等你：「{goal}」。我陪你过去？",
      other: "「{goal}」现在就能做。要我带你去吗？",
    },
    idle: [
      "我数了一下，航站有 {drones} 艘无人机。算上我，是 {dronesPlusOne}。",
      "外面有块亮晶晶的东西。……哦，是我自己的反光。",
      "拖钩今天很听话。",
      "要是我掉进星尘堆里，记得按扫描，我会跟着亮起来。",
      "这块补丁是我自己焊的。歪了一点，但不漏风。",
      "归航说我话多。我觉得是它话少。",
    ],
    // 结局之后的闲聊。
    lateIdle: [
      "泊位今天很安静。安静的时候，我能听见星港在呼吸。",
      "我在码头边等船。等不到也没关系，我本来就爱等。",
      "纪念册里有 {keepsakes} 件东西。我每件都擦过，擦得发亮。",
      "潮退之后的泊位最好捡东西。可惜现在只剩我的脚印。",
      "归航说港口簿要按日子排。我觉得按味道排更好记。",
      "有艘船说外面的星图又变了。我听不懂，但我点了头。",
    ],
    poke: [
      "别戳镜头，会起雾的。",
      "我在！一直在。",
      "要捡什么吗？我拖钩空着。",
      "嘀。……这是打招呼的意思。",
    ],
    go: "带我去",
  };

  return Object.freeze(data);
});
