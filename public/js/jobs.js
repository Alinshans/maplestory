// The same class definitions power creation, combat and the profile panel.
export const jobs = [
  { name: '战士', role: '近战 · 高生存', main: 'str', icon: 0, color: '#ff9754',
    description: '挥舞长剑突入敌群，擅长近身连击与格挡。', hp: 1.32, mp: 1, atk: 1.03, speed: 0, reach: 180, crit: 8, armor: 12 },
  { name: '射手', role: '远程 · 精准', main: 'dex', icon: 1, color: '#7ae89f',
    description: '从远处发射穿透箭矢，用箭雨覆盖整片战场。', hp: 1, mp: 1.1, atk: 1, speed: 13, reach: 495, crit: 20, armor: 4 },
  { name: '法师', role: '魔法 · 范围', main: 'int', icon: 2, color: '#9fafff',
    description: '操纵冰焰与星光，拥有充沛的魔力和大范围法术。', hp: 0.93, mp: 1.65, atk: 1.17, speed: 4, reach: 380, crit: 11, armor: 3 },
  { name: '飞侠', role: '敏捷 · 暴击', main: 'luk', icon: 3, color: '#ee9cff',
    description: '投掷飞刃，快速穿梭在敌人之间，暴击率出众。', hp: 1, mp: 1.2, atk: 1.02, speed: 40, reach: 275, crit: 27, armor: 3 },
  { name: '海盗', role: '火炮 · 爆发', main: 'dex', icon: 12, color: '#ffda71',
    description: '用火枪和甲板重炮猛攻，兼具爆发力与坚韧体魄。', hp: 1.19, mp: 1.05, atk: 1.12, speed: 15, reach: 405, crit: 14, armor: 8 },
]
export const jobOf = q => jobs[q.job] ?? jobs[0]
