/* 《一响守岁》全部可调数值。规则实现不读时间、不读界面。 */
(function (root) {
  'use strict';

  var CONFIG = {
    version: '1.1.0',
    boardSize: 5,
    cellCount: 25,
    startBeasts: 5,
    shotsPerStage: 7,
    yearsEvery: 5,
    startLamps: 3,
    maxLamps: 3,
    // 每关目标：4、8、12、16、20，然后每 5 关每关增量翻倍（28、36…76…）；没有上限。进阶 1 起再 +50%。
    goalBase: 0,
    goalPerStage: 4,
    goalBlock: 5,
    goalBlockMult: 2,
    ascensionMax: 5,
    ascensionGoalMult: 1.5,
    ascensionShotsPerStage: 6,
    ascensionLamps: 1,
    // 新来年兽数量
    stageSpawn: { earlyUntil: 6, early: 2, midUntil: 13, midOdd: 3, midEven: 2, late: 3 },
    firstNextCount: 2,
    ringStart: ['shuai', 'bee', 'shuai'],
    ringMin: 2,
    charmsPerCracker: 2,
    maxLevel: 7,
    rarityWeights: { common: 12, rare: 5, legend: 1 },
    stageOneRarities: ['common', 'rare'],
    offer: { crackers: 2, charms: 2, noLegendOnStage: 1, deleteChance: 0.5 },
    // 每过 5 关补灯；第 1 关额外奖励的追赶机制：连续两局第 5 关前结束。
    earlyFailBeforeStage: 5,
    earlyFailBonusAfter: 2,
    // 离场福气：1、4、16、64、256、1024、4096
    fortuneBase: 4,
    // 合成即得 2^(新等级-1)
    // 第 3 关起，每逢 3 的倍数响，下一批混入一只 2 级
    spawnTwoFromStage: 3,
    spawnTwoEvery: 3,
    // 高响离场 ≥3 只时的屏震门槛
    comboShakeAt: 3,
    // 预览/动画时长（秒）
    durations: { blast: 0.12, push: 0.15, merge: 0.2, exit: 0.25, combo: 0.3, stage: 0.8, year: 1.5, rewardGuardMs: 400, rewardGuardTouch: 400, toastMs: 1500 },
    // 动画速度：mult 是“放大倍数”，1 = 当前最快；越慢把动画、过关提示等拉长。
    animSpeeds: [{ id: 'slow', name: '慢', mult: 2 }, { id: 'normal', name: '标准', mult: 1.5 }, { id: 'fast', name: '快', mult: 1 }],
    // 图鉴里的年兽等级名称
    levelNames: ['', '幼兽', '小年兽', '年兽', '大年兽', '兽王', '岁魔', '混沌年'],
    // 彩蛋与成就
    eggs: ['yichuanbian', 'fudao', 'yasuiqian', 'wufu', 'shousuideng'],
    achievements: ['kaimen', 'yijiansandiao', 'mantanghong', 'hebao', 'yanghu', 'suimo', 'hundun', 'qingqingbaibai', 'qingzhuang', 'pao20', 'pao100', 'baipao', 'pao10000', 'pao100000', 'qianfu', 'shoudaotianliang', 'shoudao30', 'shoudao50', 'bolan'],
    // 累计放炮的递进里程碑（100 → 1000 → 10000 → 100000）。
    shotMilestones: [{ id: 'pao100', at: 100 }, { id: 'baipao', at: 1000 }, { id: 'pao10000', at: 10000 }, { id: 'pao100000', at: 100000 }],
    stage15: 15
  };

  root.YG = root.YG || {};
  root.YG.config = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
